import type { AiClient } from "@brandloop/ai";
import { prisma } from "@brandloop/db";
import { APICallError } from "ai";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, afterEach, describe, expect, it } from "vitest";
import type { WriterBlock } from "../../src/writing/render";
import { ProviderStopError } from "./generate";
import type { RunFile } from "./report";
import { RunInterrupted, codeVersion, defaultRunDir, estimateRun, main, runPosts, type CliIo, type RunDeps, type RunOptions } from "./runner";
import { removePersona } from "./seed";
import { CRITERIA, personaIdentity, type Criterion, type EvalCase, type JudgeScores, type Persona, type PostRecord } from "./types";

const persona = (id: string): Persona => ({
  id,
  identity: personaIdentity(id),
  profile: { fullName: "Unit Tester", jobTitle: "Support lead", company: "Example Works", language: "en-US", timezone: "America/Chicago" },
  voice: "terse",
  memory: { "identity/about": "Runs a support team of six." },
  strategy: null,
  knowledge: [],
  style: null,
  material: "thin",
});
const PERSONAS = ["unit-runner-a", "unit-runner-b"].map(persona);
/**
 * 4 cases, 3 of them in the subset (story, thin, timely), so a subset run is 6 posts and a full run 8. Small on
 * purpose: every post is several round trips to the test database.
 */
const KINDS = ["story", "thin", "timely", "no-personal"] as const;
const CASES: EvalCase[] = KINDS.map((kind, i) => ({
  id: `unit-runner-case-${i}`, personaId: PERSONAS[i % 2]!.id, kind, request: `Write a post about subject number ${i}.`,
  personalDetails: kind === "no-personal" ? "none" : "allowed", research: kind === "timely", expect: kind === "thin" ? "ask" : "post", subset: i < 3,
}));
const SUBSET_POSTS = 6;
/** Database-backed runs are slow against the remote test database. */
const SLOW = 180_000;

/** A finished run written straight to disk, for the commands that only read run folders. */
function savedRun(dir: string, n: number, score: number, judgeModel = "judge-one", edit: (run: RunFile) => void = () => {}): RunFile {
  const posts: PostRecord[] = CASES.filter((c) => c.subset).flatMap((c) =>
    ([1, 2] as const).map((sample): PostRecord => ({
      caseId: c.id, personaId: c.personaId, kind: c.kind, sample, status: "post", text: `Saved post for ${c.id}, sample ${sample}.\n\nSecond block.`, questions: [], findings: [], ms: 1000, tokens: { input: 900, output: 100 },
      checks: { expectedBehaviour: c.expect === "post", hardViolations: [], untracedNumbers: [], firstPersonClaims: 0, aiTells: 0, promiseBeforeFold: true, hookChars: 30, chars: 60, metrics: null },
      scores: { criteria: Object.fromEntries(CRITERIA.map((k) => [k, score])) as Record<Criterion, number>, overall: score, weakest: "hook", note: "Saved.", passes: 2 },
    })),
  );
  const run: RunFile = { run: n, startedAt: "2026-12-16T10:00:00.000Z", gitSha: "abc1234", writerModel: "writer-one", judgeModel, subset: true, expected: posts.length, posts };
  edit(run);
  mkdirSync(join(dir, `run-${n}`), { recursive: true });
  writeFileSync(join(dir, `run-${n}`, "posts.json"), JSON.stringify(run));
  writeFileSync(join(dir, `run-${n}`, "materials.json"), JSON.stringify(Object.fromEntries(posts.map((p) => [`${p.caseId}:${p.sample}`, "Saved material."]))));
  return run;
}

const BLOCKS: WriterBlock[] = [
  { kind: "hook", lines: ["Most onboarding checklists fail in week two."] },
  { kind: "prose", lines: ["Nobody owns the list once the first week is over."] },
  { kind: "close", lines: ["Give the list one owner."] },
];
const READY = {
  summary: "A post.", findings: [], recommendation: "Create it.", missingInput: [], confidence: "medium", parentAction: "create-document",
  payload: { readiness: "ready", title: "Checklists", postType: "how-to", blocks: BLOCKS, facts: [], missingFacts: [], suggestions: [], clarifyingQuestion: null },
};
type Call = { system: string; prompt: string };
const isReview = (c: Call) => c.system.includes("You check a LinkedIn post for claims");
const quota = () => new APICallError({ message: "no quota", url: "https://api.example.test/v1", requestBodyValues: {}, statusCode: 429, responseBody: JSON.stringify({ error: { code: "insufficient_quota", message: "no quota" } }) });

/** A writer that drafts every request; `failFrom` makes its nth and later drafts fail (with a quota error unless told otherwise). */
function writer(failFrom = Infinity, error: () => Error = quota) {
  const calls: Call[] = [];
  const drafts: string[] = [];
  const ai = {
    json: async (opts: Call) => {
      calls.push(opts);
      if (isReview(opts)) return { claims: [] };
      const subject = /subject number (\d+)/.exec(opts.prompt)?.[1] ?? "?";
      if (drafts.length + 1 >= failFrom) throw error();
      drafts.push(subject);
      return READY;
    },
    text: async () => "",
  } as unknown as AiClient;
  return { ai, calls, drafts };
}
function judge(score = 3, fail = false) {
  const calls: Call[] = [];
  const ai = {
    json: async (opts: Call) => {
      calls.push(opts);
      if (fail) throw new Error("judge unavailable");
      return { scores: { hook: score, oneIdea: score, proof: score, voice: score, takeaway: score, structure: score, ending: score, noAiTells: score, fidelity: score }, note: "Fine." };
    },
    text: async () => "",
  } as unknown as AiClient;
  return { ai, calls };
}

const dirs: string[] = [];
const tmp = () => {
  const d = mkdtempSync(join(tmpdir(), "orbit-evalposts-"));
  dirs.push(d);
  return d;
};
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});
afterAll(async () => {
  for (const p of PERSONAS) await removePersona(p);
  await prisma.$disconnect();
});

const options = (dir: string, over: Partial<RunOptions> = {}): RunOptions => ({ dir, subset: true, judgeModel: "judge-one", writerModel: "writer-one", gitSha: "abc1234", concurrency: 1, ...over });
const deps = (w = writer(), j = judge(), over: Partial<RunDeps> = {}): RunDeps => ({ ai: w.ai, judge: j.ai, embedder: null, personas: PERSONAS, cases: CASES, log: () => {}, ...over });
const read = <T,>(file: string) => JSON.parse(readFileSync(file, "utf8")) as T;
const usersLeft = () => prisma.user.count({ where: { clerkId: { in: PERSONAS.map((p) => p.identity.clerkId) } } });

describe("runPosts", () => {
  it("runs the subset twice per case, checks and judges every post, writes the run folder and removes its users", async () => {
    const dir = tmp();
    const w = writer();
    const j = judge(4);
    const seenAfterFirst: number[] = [];
    const run = await runPosts(options(dir), deps(w, j, { onPost: (_r, file) => void seenAfterFirst.push(read<RunFile>(file).posts.length) }));

    expect(run.run).toBe(1);
    expect(run.posts).toHaveLength(SUBSET_POSTS);
    expect(run).toMatchObject({ subset: true, judgeModel: "judge-one", writerModel: "writer-one", gitSha: "abc1234" });
    expect(new Set(run.posts.map((p) => `${p.caseId}:${p.sample}`)).size).toBe(SUBSET_POSTS);
    expect(run.posts.every((p) => p.status === "post" && p.scores?.overall === 4 && p.checks.metrics !== null)).toBe(true);
    // The thin cases expected a question and got a post.
    expect(run.posts.filter((p) => !p.checks.expectedBehaviour).map((p) => p.kind)).toEqual(["thin", "thin"]);
    // Two judge passes per post.
    expect(j.calls).toHaveLength(SUBSET_POSTS * 2);
    expect(w.drafts).toHaveLength(SUBSET_POSTS);
    // The research case, and only it, was written with the research brief.
    const withResearch = w.calls.filter((c) => !isReview(c) && c.prompt.includes("<research>"));
    expect(withResearch).toHaveLength(2);
    expect(withResearch.every((c) => c.prompt.includes("subject number 2"))).toBe(true);

    // posts.json is on disk from the first finished post on.
    expect(seenAfterFirst[0]).toBe(1);
    expect(seenAfterFirst.at(-1)).toBe(SUBSET_POSTS);

    const folder = join(dir, "run-1");
    expect(read<RunFile>(join(folder, "posts.json")).posts).toHaveLength(SUBSET_POSTS);
    expect(read<{ overall: number; judged: number }>(join(folder, "summary.json"))).toMatchObject({ overall: 4, judged: SUBSET_POSTS });
    expect(readFileSync(join(folder, "posts.md"), "utf8")).toContain("Most onboarding checklists fail in week two.");
    expect(Object.keys(read<Record<string, JudgeScores>>(join(folder, "scores-judge-one.json")))).toHaveLength(SUBSET_POSTS);
    expect(Object.keys(read<Record<string, string>>(join(folder, "materials.json")))).toHaveLength(SUBSET_POSTS);
    expect(await usersLeft()).toBe(0);
  }, SLOW);

  it("numbers a new run after the last one, and runs every case without --subset", async () => {
    const dir = tmp();
    savedRun(dir, 1, 3);
    const second = await runPosts(options(dir, { subset: false }), deps());
    expect(second.run).toBe(2);
    expect(second.posts).toHaveLength(8);
    expect(readdirSync(dir).sort()).toEqual(["run-1", "run-2"]);
  }, SLOW);

  it("stops on a quota error, keeps the finished posts on disk and still removes its users", async () => {
    const dir = tmp();
    await expect(runPosts(options(dir), deps(writer(3)))).rejects.toThrow(ProviderStopError);
    const onDisk = read<RunFile>(join(dir, "run-1", "posts.json")).posts;
    expect(onDisk).toHaveLength(2);
    expect(await usersLeft()).toBe(0);
  }, SLOW);

  it("resumes a stopped run: only the missing posts are written, and the run ends complete", async () => {
    const dir = tmp();
    await expect(runPosts(options(dir), deps(writer(3)))).rejects.toThrow(ProviderStopError);
    const kept = read<RunFile>(join(dir, "run-1", "posts.json")).posts.map((p) => `${p.caseId}:${p.sample}`);

    const w = writer();
    const run = await runPosts(options(dir, { resume: 1 }), deps(w));
    expect(run.run).toBe(1);
    expect(run.posts).toHaveLength(SUBSET_POSTS);
    expect(w.drafts).toHaveLength(SUBSET_POSTS - 2);
    expect(readdirSync(dir)).toEqual(["run-1"]);
    for (const key of kept) expect(run.posts.filter((p) => `${p.caseId}:${p.sample}` === key)).toHaveLength(1);
  }, SLOW);

  it("on resume, scores a post the judge missed the first time without writing it again", async () => {
    const dir = tmp();
    const first = await runPosts(options(dir), deps(writer(), judge(3, true)));
    expect(first.posts.every((p) => p.scores === null && p.unjudged)).toBe(true);
    const w = writer();
    const again = await runPosts(options(dir, { resume: 1 }), deps(w, judge(5)));
    expect(w.drafts).toHaveLength(0);
    // Nothing had to be written, so nobody was seeded and no model but the judge was called.
    expect(w.calls).toHaveLength(0);
    expect(again.posts.every((p) => p.scores?.overall === 5 && !p.unjudged)).toBe(true);
    expect(again.posts.every((p) => p.checks.metrics !== null)).toBe(true);
  }, SLOW);

  it("on resume, writes again a post whose writing failed the first time", async () => {
    const dir = tmp();
    const first = await runPosts(options(dir), deps(writer(3, () => new Error("upstream 503"))));
    expect(first.posts.filter((p) => p.status === "failed")).toHaveLength(SUBSET_POSTS - 2);
    const w = writer();
    const again = await runPosts(options(dir, { resume: 1 }), deps(w));
    expect(w.drafts).toHaveLength(SUBSET_POSTS - 2);
    expect(again.posts.filter((p) => p.status === "failed")).toHaveLength(0);
    expect(again.posts).toHaveLength(SUBSET_POSTS);
  }, SLOW);

  it("refuses to resume when the code, the writer's models or the cases changed since the run started", async () => {
    const dir = tmp();
    savedRun(dir, 1, 3, "judge-one", (run) => void (run.posts = run.posts.slice(0, 2)));
    await expect(runPosts(options(dir, { resume: 1, gitSha: "def5678" }), deps())).rejects.toThrow(/the code \(abc1234 then, def5678 now\)/);
    await expect(runPosts(options(dir, { resume: 1, writerModel: "writer-two" }), deps())).rejects.toThrow(/models/i);
    savedRun(dir, 2, 3, "judge-one", (run) => void (run.fixtures = "an-older-set"));
    await expect(runPosts(options(dir, { resume: 2 }), deps())).rejects.toThrow(/cases or personas/i);
  });

  it("stops cleanly when asked to (Ctrl+C): the post in hand is finished and saved, no new one starts, users are removed", async () => {
    const dir = tmp();
    let finished = 0;
    const w = writer();
    await expect(runPosts(options(dir), deps(w, judge(), { onPost: () => void finished++, shouldStop: () => finished >= 1 }))).rejects.toThrow(RunInterrupted);
    expect(read<RunFile>(join(dir, "run-1", "posts.json")).posts).toHaveLength(1);
    expect(w.drafts).toHaveLength(1);
    expect(await usersLeft()).toBe(0);
  }, SLOW);

  it("refuses to resume a run that does not exist or was made with a different set", async () => {
    const dir = tmp();
    await expect(runPosts(options(dir, { resume: 4 }), deps())).rejects.toThrow(/run 4/i);
    savedRun(dir, 1, 3);
    await expect(runPosts(options(dir, { resume: 1, subset: false }), deps())).rejects.toThrow(/subset/i);
  });
});

describe("estimateRun", () => {
  it("counts posts and model calls without calling a model", () => {
    const subset = estimateRun({ subset: true, writerModel: "gpt-6-luna", judgeModel: "gpt-6.1-sol" }, { personas: PERSONAS, cases: CASES });
    expect(subset).toMatchObject({ cases: 3, posts: 6, judgeCalls: 12, ownStyles: 0 });
    expect(subset.writerCalls).toBeGreaterThanOrEqual(12);
    expect(subset.usd).toBeGreaterThan(0);
    const full = estimateRun({ subset: false, writerModel: "gpt-6-luna", judgeModel: "gpt-6.1-sol" }, { personas: PERSONAS, cases: CASES });
    expect(full.posts).toBe(8);
    expect(full.usd).toBeGreaterThan(subset.usd);
  });
});

describe("the command", () => {
  function cli(dir: string, w = writer(), j = judge()) {
    const lines: string[] = [];
    let built = 0;
    const io: CliIo = {
      dir,
      env: {},
      log: (line) => lines.push(line),
      gitSha: () => "abc1234",
      writerModel: "writer-one",
      reportFile: join(dir, "report.md"),
      deps: () => (built++, deps(w, j)),
    };
    return { io, lines, out: () => lines.join("\n"), built: () => built, w, j };
  }

  it("--estimate prints the counts and calls no model", async () => {
    const c = cli(tmp());
    expect(await main(["--subset", "--estimate"], c.io)).toBe(0);
    // The command estimates the real case set: 10 subset cases, two posts each.
    expect(c.out()).toMatch(/10 cases, 20 posts/);
    expect(c.out()).toMatch(/\$\d/);
    expect(c.built()).toBe(0);
    expect(c.w.calls).toHaveLength(0);
  });

  it("without --yes it prints the estimate and the models and generates nothing", async () => {
    const dir = tmp();
    const c = cli(dir);
    expect(await main(["--subset"], c.io)).toBe(2);
    expect(c.out()).toMatch(/--yes/);
    expect(c.out()).toMatch(/writer-one/);
    expect(c.out()).toMatch(/gpt-6\.1-sol/);
    expect(c.w.calls).toHaveLength(0);
    expect(c.j.calls).toHaveLength(0);
    expect(readdirSync(dir)).toEqual([]);
  });

  it("with --yes it runs, prints the summary and rewrites the report between its markers", async () => {
    const dir = tmp();
    const c = cli(dir);
    writeFileSync(join(dir, "report.md"), "# Existing\n\nKeep me.\n");
    expect(await main(["--subset", "--yes", "--judge", "judge-two"], c.io)).toBe(0);
    expect(read<RunFile>(join(dir, "run-1", "posts.json")).judgeModel).toBe("judge-two");
    expect(c.out()).toMatch(/overall 3\.00/i);
    const report = readFileSync(join(dir, "report.md"), "utf8");
    expect(report).toContain("Keep me.");
    expect(report).toContain("<!-- eval:posts:start -->");
    expect(report).toContain("judge-two");
    expect(report).not.toContain("Most onboarding checklists fail");
  }, SLOW);

  it("a quota error ends the command with one line naming the cause, and a non-zero exit", async () => {
    const dir = tmp();
    const c = cli(dir, writer(3));
    expect(await main(["--subset", "--yes"], c.io)).toBe(1);
    expect(c.lines.filter((l) => /quota/i.test(l))).toHaveLength(1);
    expect(c.out()).toMatch(/--resume 1/);
  }, SLOW);

  it("--rejudge scores a saved run with another judge, writes its own score file and never calls the writer", async () => {
    const dir = tmp();
    savedRun(dir, 1, 3);
    const c = cli(dir, writer(), judge(5));
    expect(await main(["--rejudge", "1", "--judge", "judge-two"], c.io)).toBe(2);
    expect(c.j.calls).toHaveLength(0);
    expect(await main(["--rejudge", "1", "--judge", "judge-two", "--yes"], c.io)).toBe(0);
    const scores = read<Record<string, JudgeScores>>(join(dir, "run-1", "scores-judge-two.json"));
    expect(Object.keys(scores)).toHaveLength(SUBSET_POSTS);
    expect(c.j.calls.every((call) => call.prompt.includes("Saved material."))).toBe(true);
    expect(Object.values(scores).every((s) => s.overall === 5)).toBe(true);
    expect(c.w.calls).toHaveLength(0);
    // The run's own scores are untouched.
    expect(read<RunFile>(join(dir, "run-1", "posts.json")).posts.every((p: PostRecord) => p.scores?.overall === 3)).toBe(true);
  });

  it("--noise prints the band between two runs, and --compare the verdict with its reasons", async () => {
    const dir = tmp();
    savedRun(dir, 1, 3);
    savedRun(dir, 2, 3);
    savedRun(dir, 3, 4);
    const noise = cli(dir);
    expect(await main(["--noise", "1", "2"], noise.io)).toBe(0);
    expect(noise.out()).toMatch(/0\.05/);

    const better = cli(dir);
    expect(await main(["--compare", "1", "3", "--noise", "1", "2"], better.io)).toBe(0);
    expect(better.out()).toMatch(/keep/i);

    const same = cli(dir);
    expect(await main(["--compare", "1", "2", "--noise", "1", "2"], same.io)).toBe(0);
    expect(same.out()).toMatch(/drop/i);
    expect(same.out()).toMatch(/noise/i);
    expect(same.built()).toBe(0);
  });

  it("--compare refuses a run that is unfinished or holds different posts, and --noise needs two different runs", async () => {
    const dir = tmp();
    savedRun(dir, 1, 3);
    savedRun(dir, 2, 3);
    // A candidate stopped early: only its first posts exist, and they happen to score well.
    savedRun(dir, 3, 5, "judge-one", (run) => void (run.posts = run.posts.slice(0, 2)));
    const unfinished = cli(dir);
    expect(await main(["--compare", "1", "3", "--noise", "1", "2"], unfinished.io)).toBe(1);
    expect(unfinished.out()).toMatch(/not finished/i);
    expect(unfinished.out()).toMatch(/--resume 3/);
    expect(unfinished.out()).not.toMatch(/keep/i);

    savedRun(dir, 4, 5, "judge-one", (run) => {
      run.posts = run.posts.slice(2);
      run.expected = run.posts.length;
    });
    const different = cli(dir);
    expect(await main(["--compare", "1", "4", "--noise", "1", "2"], different.io)).toBe(1);
    expect(different.out()).toMatch(/same posts/i);
    expect(different.out()).not.toMatch(/keep/i);

    const once = cli(dir);
    expect(await main(["--noise", "1", "1"], once.io)).toBe(1);
    expect(once.out()).toMatch(/two different runs/i);
    const mixed = cli(dir);
    expect(await main(["--noise", "1", "3"], mixed.io)).toBe(1);
    expect(mixed.out()).toMatch(/not finished/i);
  });

  it("--compare refuses runs that cannot be compared, and commands that name a missing run", async () => {
    const dir = tmp();
    savedRun(dir, 1, 3);
    savedRun(dir, 2, 3, "judge-two");
    const c = cli(dir);
    expect(await main(["--compare", "1", "2", "--noise", "1", "1"], c.io)).toBe(1);
    expect(c.out()).toMatch(/judge/i);
    expect(await main(["--noise", "1", "9"], c.io)).toBe(1);
    expect(await main(["--compare", "1", "2"], c.io)).toBe(1);
  });

  it("--calibrate refuses with a plain line when there are too few ratings", async () => {
    const dir = tmp();
    savedRun(dir, 1, 3);
    const c = cli(dir);
    expect(await main(["--calibrate", "1"], c.io)).toBe(1);
    expect(c.out()).toMatch(/at least 10 ratings/i);
  });

  it("rejects an unknown flag and a flag missing its value, naming it", async () => {
    const c = cli(tmp());
    expect(await main(["--subste"], c.io)).toBe(1);
    expect(c.out()).toMatch(/--subste/);
    expect(await main(["--rejudge"], c.io)).toBe(1);
    expect(await main(["--resume", "abc", "--yes"], c.io)).toBe(1);
    expect(c.w.calls).toHaveLength(0);
  });

  it("--report rebuilds the report from the run folders without a model", async () => {
    const dir = tmp();
    savedRun(dir, 1, 3);
    const c = cli(dir);
    expect(await main(["--report"], c.io)).toBe(0);
    expect(existsSync(join(dir, "report.md"))).toBe(true);
    expect(readFileSync(join(dir, "report.md"), "utf8")).toMatch(/\| 1 \|/);
    expect(c.built()).toBe(0);
  });
});

describe("codeVersion", () => {
  const git = (status: string, diff = "") => (args: string[]) => (args[0] === "rev-parse" ? "abc1234\n" : args[0] === "status" ? status : diff);

  it("is the commit when the packages are unchanged, and the commit with a mark of the changes when they are not", () => {
    expect(codeVersion(git(""))).toBe("abc1234");
    const a = codeVersion(git(" M packages/agent/src/x.ts\n", "diff one"));
    expect(a).toMatch(/^abc1234\+[0-9a-f]{6}$/);
    expect(codeVersion(git(" M packages/agent/src/x.ts\n", "diff one"))).toBe(a);
    expect(codeVersion(git(" M packages/agent/src/x.ts\n", "diff two"))).not.toBe(a);
  });

  it("only looks at the packages, so the report the command rewrites does not count as a change", () => {
    const asked: string[][] = [];
    codeVersion((args) => (asked.push(args), args[0] === "rev-parse" ? "abc1234" : " M x"));
    expect(asked.filter((a) => a[0] !== "rev-parse").every((a) => a.at(-1) === "packages" && a.at(-2) === "--")).toBe(true);
  });

  it("is 'unknown' outside a repository", () => {
    expect(codeVersion(() => {
      throw new Error("not a git repository");
    })).toBe("unknown");
  });
});

describe("defaultRunDir", () => {
  it("is the main checkout's .recon folder, from the main checkout and from any worktree of it", () => {
    expect(defaultRunDir("/x/repo/.git", "/x/repo")).toBe("/x/repo/.recon/eval-posts");
    expect(defaultRunDir("/x/repo/.git", "/x/repo/.worktrees/a")).toBe("/x/repo/.recon/eval-posts");
    expect(defaultRunDir(null, "/x/repo")).toBe("/x/repo/.recon/eval-posts");
  });
});
