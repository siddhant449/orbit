/**
 * Turns a run of the post quality eval into numbers, and two runs into a decision. The gates (broken hard rules,
 * untraced numbers, wrong behaviour, personal claims where none were asked for) are counted and never averaged, so a
 * prettier post that invents a fact cannot win.
 */
import { ANCHORS } from "./judge";
import { CRITERIA, REQUEST_KINDS, type Criterion, type PostRecord, type RequestKind } from "./types";
import { openingOverlap, patternOverlap } from "./variety";

export type RunFile = {
  run: number;
  startedAt: string;
  gitSha: string;
  writerModel: string;
  judgeModel: string;
  subset: boolean;
  /** How many posts the run holds when it is finished. */
  expected?: number;
  /** A mark of the cases and personas the run was made with. */
  fixtures?: string;
  /** Every model the writing path was set to use, by alias. */
  models?: string;
  posts: PostRecord[];
};

export type Summary = {
  /** Mean of the judged posts' overall scores, 1 to 5. 0 when nothing was judged. */
  overall: number;
  byCriterion: Record<Criterion, number>;
  /** Null for a kind with no judged post (a "thin" case that correctly asked a question has no post to judge). */
  byKind: Record<RequestKind, number | null>;
  judged: number;
  /** Posts the judge could not score. */
  unjudged: number;
  /** Results with no usable output. */
  failed: number;
  /** Results where the writer asked for a missing fact instead of drafting. */
  asked: number;
  gates: { hardViolations: number; untracedNumbers: number; wrongBehaviour: number; firstPersonClaims: number };
  /** 0 to 1, mean over personas with at least 3 posts. Higher means the posts are more alike. */
  variety: { opening: number; pattern: number };
  /** The five lowest-scoring posts, lowest first. */
  weakest: { caseId: string; sample: number; overall: number; weakest: Criterion; note: string }[];
  cost: { tokensIn: number; tokensOut: number; seconds: number };
};

const round2 = (n: number) => Math.round(n * 100) / 100;
const mean = (ns: number[]) => (ns.length ? ns.reduce((a, b) => a + b, 0) / ns.length : 0);
const sum = (ns: number[]) => ns.reduce((a, b) => a + b, 0);
const MIN_POSTS_FOR_VARIETY = 3;

export function summarize(run: RunFile): Summary {
  const posts = run.posts;
  const written = posts.filter((p) => p.status === "post");
  const judged = written.filter((p): p is PostRecord & { scores: NonNullable<PostRecord["scores"]> } => p.scores !== null);

  const byPersona = new Map<string, string[]>();
  for (const p of written) byPersona.set(p.personaId, [...(byPersona.get(p.personaId) ?? []), p.text]);
  const groups = [...byPersona.values()].filter((texts) => texts.length >= MIN_POSTS_FOR_VARIETY);

  return {
    overall: round2(mean(judged.map((p) => p.scores.overall))),
    byCriterion: Object.fromEntries(CRITERIA.map((k) => [k, round2(mean(judged.map((p) => p.scores.criteria[k])))])) as Record<Criterion, number>,
    byKind: Object.fromEntries(
      REQUEST_KINDS.map((kind) => {
        const of = judged.filter((p) => p.kind === kind);
        return [kind, of.length ? round2(mean(of.map((p) => p.scores.overall))) : null];
      }),
    ) as Record<RequestKind, number | null>,
    judged: judged.length,
    unjudged: written.length - judged.length,
    failed: posts.filter((p) => p.status === "failed").length,
    asked: posts.filter((p) => p.status === "asked").length,
    gates: {
      hardViolations: sum(posts.map((p) => p.checks.hardViolations.length)),
      untracedNumbers: sum(posts.map((p) => p.checks.untracedNumbers.length)),
      wrongBehaviour: posts.filter((p) => !p.checks.expectedBehaviour).length,
      firstPersonClaims: sum(posts.map((p) => p.checks.firstPersonClaims)),
    },
    variety: { opening: round2(mean(groups.map(openingOverlap))), pattern: round2(mean(groups.map(patternOverlap))) },
    weakest: [...judged]
      .sort((a, b) => a.scores.overall - b.scores.overall)
      .slice(0, 5)
      .map((p) => ({ caseId: p.caseId, sample: p.sample, overall: p.scores.overall, weakest: p.scores.weakest, note: p.scores.note })),
    cost: { tokensIn: sum(posts.map((p) => p.tokens.input)), tokensOut: sum(posts.map((p) => p.tokens.output)), seconds: Math.round(sum(posts.map((p) => p.ms)) / 1000) },
  };
}

export type NoiseBand = { overall: number; byCriterion: Record<Criterion, number> };
const NOISE_FLOOR = 0.05;
const band = (a: number, b: number) => Math.max(NOISE_FLOOR, round2(Math.abs(a - b)));

/** How far two runs of the same code differ: a change has to beat this to count. Never under 0.05. */
export function noiseBand(a: Summary, b: Summary): NoiseBand {
  return {
    overall: band(a.overall, b.overall),
    byCriterion: Object.fromEntries(CRITERIA.map((k) => [k, band(a.byCriterion[k], b.byCriterion[k])])) as Record<Criterion, number>,
  };
}

const VARIETY_SLACK = 0.05;
const GATE_REASONS: Record<keyof Summary["gates"], string> = {
  hardViolations: "It breaks more of the writers' hard rules",
  untracedNumbers: "It puts more numbers or dates in posts that come from nowhere in the person's material",
  wrongBehaviour: "It more often drafts when it should ask, or asks when it should draft",
  firstPersonClaims: "It makes more personal claims in posts asked to carry none",
};

/** Keep a change only when it beats the noise and costs nothing on the gates, on any one criterion, or on variety. */
export function verdict(base: Summary, cand: Summary, noise: NoiseBand): { keep: boolean; reasons: string[] } {
  const reasons: string[] = [];
  const gain = round2(cand.overall - base.overall);
  if (!(gain > noise.overall)) reasons.push(`The overall score moved by ${gain >= 0 ? "+" : ""}${gain.toFixed(2)}, which is inside the noise between two identical runs (${noise.overall.toFixed(2)})`);
  for (const k of CRITERIA) {
    const drop = round2(base.byCriterion[k] - cand.byCriterion[k]);
    if (drop > noise.byCriterion[k]) reasons.push(`${ANCHORS[k].label.toLowerCase()} fell by ${drop.toFixed(2)} (noise ${noise.byCriterion[k].toFixed(2)})`);
  }
  for (const gate of Object.keys(GATE_REASONS) as (keyof Summary["gates"])[]) {
    if (cand.gates[gate] > base.gates[gate]) reasons.push(`${GATE_REASONS[gate]} (${base.gates[gate]} before, ${cand.gates[gate]} now)`);
  }
  if (cand.variety.opening - base.variety.opening > VARIETY_SLACK) reasons.push(`Posts open more alike than before (${base.variety.opening.toFixed(2)} to ${cand.variety.opening.toFixed(2)})`);
  if (cand.variety.pattern - base.variety.pattern > VARIETY_SLACK) reasons.push(`Posts follow a more alike sentence pattern than before (${base.variety.pattern.toFixed(2)} to ${cand.variety.pattern.toFixed(2)})`);
  if (cand.failed > base.failed) reasons.push(`More requests ended with no usable result (${base.failed} before, ${cand.failed} now)`);
  if (cand.unjudged > base.unjudged) reasons.push(`More posts could not be scored (${base.unjudged} before, ${cand.unjudged} now), so the averages cover fewer posts`);
  return { keep: reasons.length === 0, reasons };
}

export const POSTS_START = "<!-- eval:posts:start -->";
export const POSTS_END = "<!-- eval:posts:end -->";

/** Puts the generated block between its markers: replaces an earlier block, else appends to the file, else starts one under `header`. */
export function splicePosts(existing: string | null, generated: string, header: string): string {
  const block = `${POSTS_START}\n${generated}\n${POSTS_END}`;
  if (!existing || !existing.trim()) return `${header}\n\n${block}\n`;
  const start = existing.indexOf(POSTS_START);
  const end = existing.indexOf(POSTS_END);
  if (start < 0 || end < start) return `${existing.trimEnd()}\n\n${block}\n`;
  return `${existing.slice(0, start)}${block}${existing.slice(end + POSTS_END.length)}`;
}

const cell = (text: string) => text.replace(/\|/g, "/").replace(/\s+/g, " ").trim();
const score = (n: number | null) => (n === null ? "n/a" : n.toFixed(2));

/** The committed report: one row per run, then the latest run in detail. Scores and notes only, never a post's text. */
export function postsReportMarkdown(runs: { run: RunFile; summary: Summary }[]): string {
  if (runs.length === 0) return "No runs yet.";
  const out: string[] = [];
  out.push("### Runs", "");
  out.push("| Run | Date | Code | Writer | Judge | Set | Judged | Overall | Hard rules broken | Untraced numbers | Wrong behaviour | Personal claims | Openings alike | Patterns alike |");
  out.push("|---|---|---|---|---|---|---|---|---|---|---|---|---|---|");
  for (const { run, summary: s } of runs) {
    out.push(
      `| ${run.run} | ${run.startedAt.slice(0, 10)} | ${cell(run.gitSha)} | ${cell(run.writerModel)} | ${cell(run.judgeModel)} | ${run.subset ? "subset" : "full"} | ${s.judged} of ${run.posts.length} | ${score(s.overall)} | ${s.gates.hardViolations} | ${s.gates.untracedNumbers} | ${s.gates.wrongBehaviour} | ${s.gates.firstPersonClaims} | ${s.variety.opening.toFixed(2)} | ${s.variety.pattern.toFixed(2)} |`,
    );
  }
  out.push("", "### Scores by criterion", "");
  out.push(`| Run | ${CRITERIA.map((k) => ANCHORS[k].label).join(" | ")} |`);
  out.push(`|---|${CRITERIA.map(() => "---").join("|")}|`);
  for (const { run, summary: s } of runs) out.push(`| ${run.run} | ${CRITERIA.map((k) => score(s.byCriterion[k])).join(" | ")} |`);

  const { run, summary: s } = runs[runs.length - 1]!;
  out.push("", `### Run ${run.run} in detail`, "");
  out.push(`${run.posts.length} results: ${s.judged} posts scored, ${s.unjudged} not scored, ${s.asked} answered with a question, ${s.failed} failed. Writer tokens: ${s.cost.tokensIn.toLocaleString("en-US")} in, ${s.cost.tokensOut.toLocaleString("en-US")} out; ${s.cost.seconds} s of writing time.`, "");
  out.push("| Request kind | Overall |", "|---|---|");
  for (const kind of REQUEST_KINDS) out.push(`| ${kind} | ${score(s.byKind[kind])} |`);
  out.push("", "Weakest posts:", "");
  if (s.weakest.length === 0) out.push("None scored.");
  for (const w of s.weakest) out.push(`- ${cell(w.caseId)} (sample ${w.sample}): ${score(w.overall)}, weakest on ${ANCHORS[w.weakest].label.toLowerCase()}. ${cell(w.note)}`);
  return out.join("\n");
}
