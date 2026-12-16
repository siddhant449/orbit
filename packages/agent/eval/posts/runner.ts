/**
 * The post quality eval as a command: generate every case twice through the real writing path, check each result in
 * code, have a separate model judge it, and keep everything in a run folder outside the repo. Nothing here calls a
 * model until the caller has seen the estimate and passed --yes.
 */
import { estimateCostMicroUsd, type AiClient, type Embedder } from "@brandloop/ai";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { calibrationReport, pickForRating, ratingKey } from "./calibrate";
import { CASES } from "./cases";
import { checkPost } from "./checks";
import { ProviderStopError, caseMaterial, generateCase, watchProvider } from "./generate";
import { judgePost } from "./judge";
import { PERSONAS } from "./personas";
import { RATE_PORT, createRatingServer, listenLocal, readRatings } from "./rate";
import { noiseBand, postsReportMarkdown, splicePosts, summarize, verdict, type RunFile, type Summary } from "./report";
import { personaRowsLeft, removePersona, seedPersona, type SeededPersona } from "./seed";
import { CRITERIA, type EvalCase, type JudgeScores, type Persona, type PostRecord } from "./types";

export const DEFAULT_JUDGE = "gpt-6.1-sol";
const SAMPLES = [1, 2] as const;
const MAX_AT_ONCE = 3;

export type RunOptions = {
  /** Where run folders live (outside the repo: they hold post text). */
  dir: string;
  subset: boolean;
  judgeModel: string;
  writerModel: string;
  /** Every model the writing path is set to use, by alias. */
  models?: string;
  gitSha: string;
  /** Finish this existing run instead of starting a new one. */
  resume?: number;
  /** Cases in flight at once; at most 3. */
  concurrency?: number;
};
export type RunDeps = {
  /** The writer's client (the product's model). */
  ai: AiClient;
  /** The judge's client (a separate, stronger model). */
  judge: AiClient;
  embedder: Embedder | null;
  personas?: Persona[];
  cases?: EvalCase[];
  /** Asked before each new post: true stops the run after the posts in hand (Ctrl+C). */
  shouldStop?: () => boolean;
  /** Called after each result is on disk, with the path of posts.json. */
  onPost?: (record: PostRecord, file: string) => void | Promise<void>;
  log?: (line: string) => void;
};

const key = (p: { caseId: string; sample: number }) => `${p.caseId}:${p.sample}`;

/**
 * The commit the packages are at, with a mark of any uncommitted change to them: a run is only as comparable as the
 * code that made it is known. Looks at `packages` only, so the report this command rewrites is not a change.
 */
export function codeVersion(git: (args: string[]) => string): string {
  try {
    const head = git(["rev-parse", "--short", "HEAD"]).trim();
    const changed = git(["status", "--porcelain", "--", "packages"]);
    if (!changed.trim()) return head;
    const diff = git(["diff", "HEAD", "--", "packages"]);
    return `${head}+${createHash("sha256").update(changed).update(diff).digest("hex").slice(0, 6)}`;
  } catch {
    return "unknown";
  }
}

/** Run folders live in the main checkout's .recon, which every worktree shares and which is never committed. */
export function defaultRunDir(gitCommonDir: string | null, checkout: string): string {
  return join(gitCommonDir ? dirname(gitCommonDir) : checkout, ".recon", "eval-posts");
}

const fixtureMark = (cases: EvalCase[], personas: Persona[]) =>
  createHash("sha256").update(JSON.stringify([cases, personas.filter((p) => cases.some((c) => c.personaId === p.id))])).digest("hex").slice(0, 12);
const runDir = (dir: string, n: number) => join(dir, `run-${n}`);
const safeName = (id: string) => id.replace(/[^A-Za-z0-9._-]/g, "_");
const readJson = <T,>(file: string): T => JSON.parse(readFileSync(file, "utf8")) as T;
function writeJson(file: string, value: unknown): void {
  const tmp = `${file}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(value, null, 2)}\n`);
  renameSync(tmp, file);
}

export function listRuns(dir: string): number[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .map((n) => /^run-(\d+)$/.exec(n)?.[1])
    .filter((n): n is string => Boolean(n))
    .map(Number)
    .filter((n) => existsSync(join(runDir(dir, n), "posts.json")))
    .sort((a, b) => a - b);
}

export function loadRun(dir: string, n: number): RunFile {
  const file = join(runDir(dir, n), "posts.json");
  if (!existsSync(file)) throw new Error(`Run ${n} was not found in ${dir}.`);
  return readJson<RunFile>(file);
}

/** Every post with its checks and the judge's notes, for reading. Holds post text, so it stays in the run folder. */
function postsMarkdown(run: RunFile): string {
  const out: string[] = [`# Post quality run ${run.run}`, "", `${run.startedAt} · code ${run.gitSha} · writer ${run.writerModel} · judge ${run.judgeModel} · ${run.subset ? "subset" : "full set"}`, ""];
  for (const p of run.posts) {
    out.push(`## ${p.caseId} (sample ${p.sample}) · ${p.kind} · ${p.status}`, "");
    if (p.scores) out.push(`Judge: ${p.scores.overall.toFixed(2)} overall; ${CRITERIA.map((k) => `${k} ${p.scores!.criteria[k]}`).join(", ")}. Weakest: ${p.scores.weakest}. ${p.scores.note}`, "");
    else if (p.unjudged) out.push(`Judge: no score (${p.unjudged}).`, "");
    const c = p.checks;
    const flags = [
      c.expectedBehaviour ? "" : "wrong behaviour for this case",
      c.hardViolations.length ? `hard rules broken: ${c.hardViolations.join(", ")}` : "",
      c.untracedNumbers.length ? `untraced numbers or dates: ${c.untracedNumbers.join(", ")}` : "",
      c.firstPersonClaims ? `${c.firstPersonClaims} personal claims in a post asked to carry none` : "",
      c.aiTells ? `${c.aiTells} AI tells` : "",
    ].filter(Boolean);
    out.push(`Checks: ${flags.length ? flags.join("; ") : "clean"}. ${c.chars} characters, hook ${c.hookChars}.`, "");
    if (p.status === "post") out.push("```text", p.text, "```", "");
    if (p.questions.length) out.push("Asked:", ...p.questions.map((q) => `- ${q}`), "");
    if (p.findings.length) out.push("Writer notes:", ...p.findings.map((f) => `- ${f}`), "");
  }
  return out.join("\n");
}

function writeRunFolder(dir: string, run: RunFile): Summary {
  const folder = runDir(dir, run.run);
  const summary = summarize(run);
  writeJson(join(folder, "posts.json"), run);
  writeJson(join(folder, "summary.json"), summary);
  writeFileSync(join(folder, "posts.md"), postsMarkdown(run));
  const scores: Record<string, JudgeScores> = {};
  for (const p of run.posts) if (p.scores) scores[key(p)] = p.scores;
  writeJson(join(folder, `scores-${safeName(run.judgeModel)}.json`), scores);
  return summary;
}

/** The run was asked to stop before it finished. What it finished is saved. */
export class RunInterrupted extends Error {
  constructor(public readonly left: number) {
    super(`Stopped on request with ${left} posts still to do.`);
    this.name = "RunInterrupted";
  }
}

/**
 * Runs `worker` over `items`, at most `limit` at once. Stops handing out work after the first failure (rethrown) or
 * when `stop` says so (then `RunInterrupted`, unless everything was already handed out).
 */
async function pool<T>(items: T[], limit: number, worker: (item: T) => Promise<void>, stop: () => boolean = () => false): Promise<void> {
  let next = 0;
  let failure: unknown = null;
  const lane = async () => {
    while (failure === null && !stop() && next < items.length) {
      const item = items[next++]!;
      try {
        await worker(item);
      } catch (err) {
        failure ??= err;
      }
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, lane));
  if (failure !== null) throw failure;
  if (next < items.length) throw new RunInterrupted(items.length - next);
}

/**
 * One run. Personas are seeded once and always removed; finished posts are on disk after each one, so a stopped run
 * loses nothing and can be resumed. Throws `ProviderStopError` when the provider will refuse every further call.
 */
export async function runPosts(opts: RunOptions, deps: RunDeps): Promise<RunFile> {
  const log = deps.log ?? (() => {});
  const personas = deps.personas ?? PERSONAS;
  const allCases = deps.cases ?? CASES;
  const cases = opts.subset ? allCases.filter((c) => c.subset) : allCases;
  const order = new Map(cases.flatMap((c, i) => SAMPLES.map((s) => [key({ caseId: c.id, sample: s }), i * 2 + s] as const)));
  const fixtures = fixtureMark(cases, personas);

  let run: RunFile;
  if (opts.resume !== undefined) {
    run = loadRun(opts.dir, opts.resume);
    if (run.subset !== opts.subset) throw new Error(`Run ${run.run} was made with ${run.subset ? "the subset" : "the full set"}; resume it with${run.subset ? "" : "out"} --subset.`);
    // A resumed run is one run: the same code, models and cases from its first post to its last.
    const changed = [
      run.gitSha !== opts.gitSha ? `the code (${run.gitSha} then, ${opts.gitSha} now)` : "",
      run.writerModel !== opts.writerModel || (run.models !== undefined && opts.models !== undefined && run.models !== opts.models) ? "the writer's models" : "",
      run.fixtures !== undefined && run.fixtures !== fixtures ? "the cases or personas" : "",
    ].filter(Boolean);
    if (changed.length) throw new Error(`Run ${run.run} cannot be resumed: ${changed.join(" and ")} changed since it started, and a resumed run would mix two versions under one number. Start a new run instead.`);
    run.posts = run.posts.filter((p) => order.has(key(p)));
  } else {
    mkdirSync(opts.dir, { recursive: true });
    const taken = readdirSync(opts.dir).map((n) => Number(/^run-(\d+)$/.exec(n)?.[1])).filter(Number.isFinite);
    run = { run: taken.length ? Math.max(...taken) + 1 : 1, startedAt: new Date().toISOString(), gitSha: opts.gitSha, writerModel: opts.writerModel, judgeModel: opts.judgeModel, subset: opts.subset, expected: cases.length * SAMPLES.length, fixtures, models: opts.models, posts: [] };
  }
  const folder = runDir(opts.dir, run.run);
  mkdirSync(folder, { recursive: true });
  const postsFile = join(folder, "posts.json");
  const materialsFile = join(folder, "materials.json");
  const materials: Record<string, string> = existsSync(materialsFile) ? readJson(materialsFile) : {};
  const sorted = () => run.posts.sort((a, b) => (order.get(key(a)) ?? 0) - (order.get(key(b)) ?? 0));
  const save = () => (writeJson(postsFile, { ...run, posts: sorted() }), writeJson(materialsFile, materials));

  const have = new Map(run.posts.map((p) => [key(p), p]));
  type Job = { c: EvalCase; sample: 1 | 2; existing: PostRecord | null };
  const jobs: Job[] = cases.flatMap((c) =>
    SAMPLES.map((sample): Job => ({ c, sample, existing: have.get(key({ caseId: c.id, sample })) ?? null })).filter(
      // Missing, failed (a rate limit, an outage or a timeout: worth one more try), or written but never scored.
      (j) => !j.existing || j.existing.status === "failed" || (j.existing.status === "post" && !j.existing.scores),
    ),
  );
  if (jobs.length === 0) {
    log(`Run ${run.run} is already complete.`);
    writeRunFolder(opts.dir, run);
    return run;
  }

  const state: { stop: "quota" | "auth" | null } = { stop: null };
  const judge = watchProvider(deps.judge, state);
  // A post that is already written, with its material saved, only needs the judge: nobody is seeded for it.
  const judgeOnly = (j: Job) => Boolean(j.existing && j.existing.status === "post" && typeof materials[key(j.existing)] === "string");
  const needed = personas.filter((p) => jobs.some((j) => j.c.personaId === p.id && !judgeOnly(j)));
  const missing = [...new Set(jobs.map((j) => j.c.personaId))].filter((id) => !personas.some((p) => p.id === id));
  if (missing.length) throw new Error(`No persona for: ${missing.join(", ")}.`);
  const seeded = new Map<string, SeededPersona>();
  let stopped: unknown = null;
  try {
    for (const p of needed) {
      seeded.set(p.id, await seedPersona(p, { embedder: deps.embedder, ai: watchProvider(deps.ai, state) }).catch((err) => {
        if (state.stop) throw new ProviderStopError(state.stop);
        throw err;
      }));
    }
    log(`Run ${run.run}: ${jobs.length} posts to do, ${needed.length} personas seeded.`);
    let done = 0;
    await pool(jobs, Math.min(MAX_AT_ONCE, opts.concurrency ?? MAX_AT_ONCE), async (job) => {
      const { c, sample, existing } = job;
      const persona = personas.find((p) => p.id === c.personaId)!;
      let record: PostRecord;
      let material: string;
      if (existing && judgeOnly(job)) {
        record = { ...existing, scores: null };
        material = materials[key(existing)]!;
      } else {
        const s = seeded.get(persona.id)!;
        const generated = existing && existing.status !== "failed" ? existing : await generateCase({ ai: deps.ai, embedder: deps.embedder }, s, persona, c, sample, run.run);
        const built = await caseMaterial(s, c, deps.embedder);
        material = built.material;
        record = { ...generated, checks: checkPost({ record: generated, persona, c, rules: built.rules, material }), scores: null };
      }
      delete record.unjudged;
      if (record.status === "post") {
        const samples = persona.style?.kind === "own" ? persona.style.samplePosts : [];
        const scores = await judgePost(judge, { persona, c, material, samples, post: record.text }, key(record));
        if (state.stop) throw new ProviderStopError(state.stop);
        if ("unjudged" in scores) record.unjudged = scores.unjudged;
        else record.scores = scores;
      }
      run.posts = [...run.posts.filter((p) => key(p) !== key(record)), record];
      materials[key(record)] = material;
      save();
      log(`  ${++done}/${jobs.length} ${key(record)}: ${record.status}${record.scores ? ` ${record.scores.overall.toFixed(2)}` : record.unjudged ? " (not scored)" : ""}`);
      await deps.onPost?.(record, postsFile);
    }, deps.shouldStop);
  } catch (err) {
    stopped = err;
  } finally {
    const left: string[] = [];
    for (const p of needed) {
      await removePersona(p);
      const s = seeded.get(p.id);
      if (!s) continue;
      const rows = await personaRowsLeft(p, s.profileId);
      if (Object.values(rows).some((n) => n !== 0)) left.push(`${p.id} ${JSON.stringify(rows)}`);
    }
    if (left.length && !stopped) stopped = new Error(`Eval rows were left in the database: ${left.join("; ")}`);
  }
  if (stopped) throw stopped;
  run.posts = sorted();
  writeRunFolder(opts.dir, run);
  return run;
}

/** Re-scores a saved run's posts with another judge into `scores-<id>.json`. No writing, no database. */
export async function rejudge(dir: string, n: number, judgeModel: string, judgeAi: AiClient, lookup: { personas?: Persona[]; cases?: EvalCase[]; log?: (line: string) => void } = {}): Promise<Record<string, JudgeScores>> {
  const run = loadRun(dir, n);
  const personas = lookup.personas ?? PERSONAS;
  const cases = lookup.cases ?? CASES;
  const materialsFile = join(runDir(dir, n), "materials.json");
  const materials: Record<string, string> = existsSync(materialsFile) ? readJson(materialsFile) : {};
  const state: { stop: "quota" | "auth" | null } = { stop: null };
  const judge = watchProvider(judgeAi, state);
  const file = join(runDir(dir, n), `scores-${safeName(judgeModel)}.json`);
  const scores: Record<string, JudgeScores> = existsSync(file) ? readJson(file) : {};
  const todo = run.posts.filter((p) => p.status === "post" && !scores[key(p)]);
  await pool(todo, MAX_AT_ONCE, async (p) => {
    const persona = personas.find((x) => x.id === p.personaId);
    const c = cases.find((x) => x.id === p.caseId);
    if (!persona || !c) return void lookup.log?.(`  ${key(p)}: not scored (its case or persona is no longer in the fixtures)`);
    const samples = persona.style?.kind === "own" ? persona.style.samplePosts : [];
    const res = await judgePost(judge, { persona, c, material: materials[key(p)] ?? "", samples, post: p.text }, key(p));
    if (state.stop) throw new ProviderStopError(state.stop);
    if ("unjudged" in res) lookup.log?.(`  ${key(p)}: not scored (${res.unjudged})`);
    else {
      scores[key(p)] = res;
      writeJson(file, scores);
    }
  });
  writeJson(file, scores);
  return scores;
}

/** Rough tokens per unit of work, used only to show a cost before a run. A finished run's real counts replace the writer's. */
const ROUGH = {
  writerPerPost: { calls: 3, input: 14_000, output: 1_800 },
  judgePerPost: { calls: 2, input: 7_000, output: 500 },
  stylePerOwnPersona: { calls: 1, input: 8_000, output: 1_500 },
} as const;

export type Estimate = { cases: number; posts: number; ownStyles: number; writerCalls: number; judgeCalls: number; tokens: { writerIn: number; writerOut: number; judgeIn: number; judgeOut: number }; usd: number };

/** What a run would cost, without calling anything. `measured` is a finished run's writer tokens per post, when there is one. */
export function estimateRun(
  opts: { subset: boolean; writerModel: string; judgeModel: string; posts?: number; judgeOnly?: boolean },
  lookup: { personas?: Persona[]; cases?: EvalCase[]; measured?: { input: number; output: number } | null } = {},
): Estimate {
  const personas = lookup.personas ?? PERSONAS;
  const all = lookup.cases ?? CASES;
  const cases = opts.subset ? all.filter((c) => c.subset) : all;
  const posts = opts.posts ?? cases.length * SAMPLES.length;
  const ownStyles = opts.judgeOnly ? 0 : personas.filter((p) => p.style?.kind === "own" && cases.some((c) => c.personaId === p.id)).length;
  const perPost = lookup.measured ?? ROUGH.writerPerPost;
  const writerPosts = opts.judgeOnly ? 0 : posts;
  const tokens = {
    writerIn: writerPosts * perPost.input + ownStyles * ROUGH.stylePerOwnPersona.input,
    writerOut: writerPosts * perPost.output + ownStyles * ROUGH.stylePerOwnPersona.output,
    judgeIn: posts * ROUGH.judgePerPost.input,
    judgeOut: posts * ROUGH.judgePerPost.output,
  };
  const micro =
    estimateCostMicroUsd(opts.writerModel, { inputTokens: tokens.writerIn, outputTokens: tokens.writerOut }) +
    estimateCostMicroUsd(opts.judgeModel, { inputTokens: tokens.judgeIn, outputTokens: tokens.judgeOut });
  return {
    cases: cases.length,
    posts,
    ownStyles,
    writerCalls: writerPosts * ROUGH.writerPerPost.calls + ownStyles * ROUGH.stylePerOwnPersona.calls,
    judgeCalls: posts * ROUGH.judgePerPost.calls,
    tokens,
    usd: Math.round(micro / 10_000) / 100,
  };
}

function estimateLines(e: Estimate, writerModel: string, judgeModel: string): string[] {
  const n = (x: number) => x.toLocaleString("en-US");
  return [
    `${e.cases} cases, ${e.posts} posts.`,
    `Writer ${writerModel}: about ${n(e.writerCalls)} calls, ${n(e.tokens.writerIn)} tokens in, ${n(e.tokens.writerOut)} out${e.ownStyles ? ` (includes compiling ${e.ownStyles} own writing styles)` : ""}.`,
    `Judge ${judgeModel}: ${n(e.judgeCalls)} calls, about ${n(e.tokens.judgeIn)} tokens in, ${n(e.tokens.judgeOut)} out.`,
    `Estimated cost: about $${e.usd.toFixed(2)} (rough; from the price table in packages/ai, not a bill).`,
  ];
}

export type CliIo = {
  dir: string;
  env: Record<string, string | undefined>;
  log: (line: string) => void;
  gitSha: () => string;
  writerModel: string;
  /** The committed report to rewrite between its markers; null to skip. */
  reportFile: string | null;
  /** Builds the real clients for a judge model. Called only after --yes. */
  deps: (judgeModel: string) => RunDeps;
  /** True once the user has pressed Ctrl+C. */
  shouldStop?: () => boolean;
  /** Every model the writing path is set to use, by alias. */
  models?: string;
};

const keysOf = (run: RunFile) => run.posts.map(key).sort().join("|");
const unfinished = (run: RunFile) =>
  run.expected !== undefined && run.posts.length < run.expected ? `Run ${run.run} is not finished (${run.posts.length} of ${run.expected} posts). Finish it with --resume ${run.run} --yes before comparing.` : null;

/** Why two runs cannot be set side by side, or null. An unfinished run holds an easier or harder mix of requests, so its average means something else. */
function notComparable(base: RunFile, other: RunFile, label: string): string | null {
  const open = unfinished(base) ?? unfinished(other);
  if (open) return open;
  if (other.judgeModel !== base.judgeModel) return `Run ${base.run} was judged by ${base.judgeModel} and the ${label} (run ${other.run}) by ${other.judgeModel}: scores from different judges cannot be compared.`;
  const otherSet = base.fixtures !== undefined && other.fixtures !== undefined && base.fixtures !== other.fixtures;
  if (other.subset !== base.subset || otherSet || keysOf(other) !== keysOf(base)) return `Run ${base.run} and the ${label} (run ${other.run}) do not hold the same posts for the same cases, so their scores cannot be compared.`;
  return null;
}

export const REPORT_HEADER = "## Post quality\n\nScores from `pnpm --filter @brandloop/agent eval:posts` (packages/agent/eval/posts). The block between the markers is rewritten by the command; post text never leaves the local run folders.";

function writeReport(io: CliIo): void {
  if (!io.reportFile) return;
  const runs = listRuns(io.dir).map((n) => loadRun(io.dir, n)).map((run) => ({ run, summary: summarize(run) }));
  const existing = existsSync(io.reportFile) ? readFileSync(io.reportFile, "utf8") : null;
  writeFileSync(io.reportFile, splicePosts(existing, postsReportMarkdown(runs), REPORT_HEADER));
}

const VALUE_FLAGS: Record<string, number> = { "--judge": 1, "--rejudge": 1, "--resume": 1, "--noise": 2, "--compare": 2, "--rate": 1, "--calibrate": 1 };
const BARE_FLAGS = ["--subset", "--estimate", "--report", "--yes"];

function parseArgs(argv: string[]): { flags: Set<string>; values: Map<string, string[]> } | { error: string } {
  const flags = new Set<string>();
  const values = new Map<string, string[]>();
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    if (BARE_FLAGS.includes(arg)) flags.add(arg);
    else if (arg in VALUE_FLAGS) {
      const need = VALUE_FLAGS[arg]!;
      const got = argv.slice(i + 1, i + 1 + need);
      if (got.length < need || got.some((v) => v.startsWith("--"))) return { error: `${arg} needs ${need === 1 ? "a value" : `${need} values`}.` };
      values.set(arg, got);
      i += need;
    } else return { error: `Unknown option ${arg}.` };
  }
  return { flags, values };
}

/** The command. Returns the exit code: 0 done, 1 failed, 2 stopped before any model call because --yes was not given. */
export async function main(argv: string[], io: CliIo): Promise<number> {
  const parsed = parseArgs(argv);
  if ("error" in parsed) return io.log(parsed.error), 1;
  const { flags, values } = parsed;
  const runNumbers = (flag: string): number[] | null => {
    const nums = (values.get(flag) ?? []).map(Number);
    return nums.every((n) => Number.isInteger(n) && n > 0) ? nums : null;
  };
  for (const flag of ["--rejudge", "--resume", "--noise", "--compare", "--rate", "--calibrate"]) {
    if (values.has(flag) && !runNumbers(flag)) return io.log(`${flag} takes run numbers, for example ${flag} 1.`), 1;
  }
  const judgeModel = values.get("--judge")?.[0] ?? io.env.EVAL_JUDGE_MODEL ?? DEFAULT_JUDGE;
  const subset = flags.has("--subset");

  try {
    if (values.has("--compare")) {
      const [baseN, candN] = runNumbers("--compare")!;
      const noiseRuns = runNumbers("--noise");
      if (!noiseRuns || noiseRuns.length !== 2) return io.log("--compare needs --noise <a> <b>: the two baseline runs that show how much two identical runs differ."), 1;
      const [base, cand, na, nb] = [baseN!, candN!, noiseRuns[0]!, noiseRuns[1]!].map((n) => loadRun(io.dir, n));
      for (const [label, other] of [["candidate", cand!], ["first noise run", na!], ["second noise run", nb!]] as const) {
        const why = notComparable(base!, other, label);
        if (why) return io.log(why), 1;
      }
      if (na!.run === nb!.run) return io.log("--noise needs two different runs of the same code: one run cannot show how much two runs differ."), 1;
      const noise = noiseBand(summarize(na!), summarize(nb!));
      const [b, c] = [summarize(base!), summarize(cand!)];
      const v = verdict(b, c, noise);
      io.log(`Run ${base!.run}: overall ${b.overall.toFixed(2)}. Run ${cand!.run}: overall ${c.overall.toFixed(2)}. Noise ${noise.overall.toFixed(2)}.`);
      io.log(v.keep ? "Verdict: keep the change." : "Verdict: drop the change.");
      for (const r of v.reasons) io.log(`- ${r}`);
      return 0;
    }
    if (values.has("--noise")) {
      const [ra, rb] = runNumbers("--noise")!.map((n) => loadRun(io.dir, n));
      if (ra!.run === rb!.run) return io.log("--noise needs two different runs of the same code: one run cannot show how much two runs differ."), 1;
      const why = notComparable(ra!, rb!, "second run");
      if (why) return io.log(why), 1;
      const noise = noiseBand(summarize(ra!), summarize(rb!));
      io.log(`Noise between the two runs: overall ${noise.overall.toFixed(2)}.`);
      io.log(CRITERIA.map((k) => `${k} ${noise.byCriterion[k].toFixed(2)}`).join(", "));
      return 0;
    }
    if (flags.has("--report")) {
      writeReport(io);
      io.log(io.reportFile ? `Report rewritten: ${io.reportFile}` : "No report file configured.");
      return 0;
    }
    if (values.has("--calibrate")) {
      const n = runNumbers("--calibrate")![0]!;
      loadRun(io.dir, n);
      const folder = runDir(io.dir, n);
      const scoreFiles = readdirSync(folder)
        .map((name) => /^scores-(.+)\.json$/.exec(name))
        .filter((m): m is RegExpExecArray => Boolean(m))
        .map((m) => ({ judge: m[1]!, scores: Object.fromEntries(Object.entries(readJson<Record<string, JudgeScores>>(join(folder, m[0]))).map(([k, s]) => [k, s.overall])) }));
      const ratings = readRatings(folder);
      const text = calibrationReport(ratings, scoreFiles);
      io.log(text);
      return ratings.length >= 10 && scoreFiles.length > 0 ? 0 : 1;
    }
    if (values.has("--rate")) {
      const n = runNumbers("--rate")![0]!;
      const run = loadRun(io.dir, n);
      const picked = pickForRating(run);
      if (picked.length === 0) return io.log(`Run ${n} has no posts to rate.`), 1;
      const server = createRatingServer(runDir(io.dir, n), run, { personas: PERSONAS, cases: CASES });
      const port = await listenLocal(server, Number(io.env.EVAL_RATE_PORT) || RATE_PORT);
      io.log(`Rating page for run ${n}: http://127.0.0.1:${port}  (${picked.length} posts; ${picked.map(ratingKey).length - readRatings(runDir(io.dir, n)).length} left to rate)`);
      io.log("Ratings are saved as you go. Press Ctrl+C here when you are done.");
      return 0;
    }

    if (values.has("--rejudge")) {
      const n = runNumbers("--rejudge")![0]!;
      const run = loadRun(io.dir, n);
      const posts = run.posts.filter((p) => p.status === "post").length;
      for (const line of estimateLines(estimateRun({ subset: run.subset, writerModel: run.writerModel, judgeModel, posts, judgeOnly: true }), run.writerModel, judgeModel).filter((l) => !l.startsWith("Writer"))) io.log(line);
      if (flags.has("--estimate")) return 0;
      if (!flags.has("--yes")) return io.log("Nothing was sent. Add --yes to re-score this run."), 2;
      const d = io.deps(judgeModel);
      const scores = await rejudge(io.dir, n, judgeModel, d.judge, { personas: d.personas, cases: d.cases, log: io.log });
      io.log(`Run ${n} re-scored by ${judgeModel}: ${Object.keys(scores).length} of ${posts} posts.`);
      return 0;
    }

    const resume = runNumbers("--resume")?.[0];
    const last = listRuns(io.dir).at(-1);
    const lastRun = last ? loadRun(io.dir, last) : null;
    const lastPosts = lastRun?.posts.filter((p) => p.tokens.input > 0) ?? [];
    const measured = lastPosts.length ? { input: Math.round(lastPosts.reduce((a, p) => a + p.tokens.input, 0) / lastPosts.length), output: Math.round(lastPosts.reduce((a, p) => a + p.tokens.output, 0) / lastPosts.length) } : null;
    const resumed = resume !== undefined ? loadRun(io.dir, resume) : null;
    const set = resumed ? resumed.subset : subset;
    const full = estimateRun({ subset: set, writerModel: io.writerModel, judgeModel: resumed?.judgeModel ?? judgeModel }, { measured });
    const remaining = resumed ? Math.max(0, full.posts - resumed.posts.filter((p) => p.status === "asked" || (p.status === "post" && p.scores)).length) : full.posts;
    const estimate = resumed ? estimateRun({ subset: set, writerModel: io.writerModel, judgeModel: resumed.judgeModel, posts: remaining }, { measured }) : full;
    io.log(resumed ? `Resuming run ${resumed.run}: ${remaining} posts left.` : `New ${set ? "subset" : "full"} run.`);
    for (const line of estimateLines(estimate, io.writerModel, resumed?.judgeModel ?? judgeModel)) io.log(line);
    if (flags.has("--estimate")) return 0;
    if (!flags.has("--yes")) return io.log("Nothing was sent. Add --yes to start."), 2;

    const run = await runPosts({ dir: io.dir, subset: set, judgeModel: resumed?.judgeModel ?? judgeModel, writerModel: io.writerModel, models: io.models, gitSha: io.gitSha(), resume }, { ...io.deps(resumed?.judgeModel ?? judgeModel), log: io.log, shouldStop: io.shouldStop });
    const s = summarize(run);
    io.log(`Run ${run.run} done: overall ${s.overall.toFixed(2)} over ${s.judged} scored posts; ${s.asked} asked a question, ${s.failed} failed, ${s.unjudged} not scored.`);
    io.log(`Gates: ${s.gates.hardViolations} hard rules broken, ${s.gates.untracedNumbers} untraced numbers, ${s.gates.wrongBehaviour} wrong behaviour, ${s.gates.firstPersonClaims} personal claims.`);
    io.log(`Folder: ${runDir(io.dir, run.run)}`);
    writeReport(io);
    return 0;
  } catch (err) {
    if (err instanceof RunInterrupted) {
      const n = listRuns(io.dir).at(-1);
      io.log(`${err.message} Finished posts are saved${n ? `; continue with --resume ${n} --yes` : ""}.`);
      return 1;
    }
    if (err instanceof ProviderStopError) {
      const n = listRuns(io.dir).at(-1);
      io.log(`Stopped: ${err.message} Finished posts are saved${n ? `; continue with --resume ${n} --yes once that is fixed` : ""}.`);
      return 1;
    }
    io.log(err instanceof Error ? err.message : String(err));
    return 1;
  }
}
