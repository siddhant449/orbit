import { describe, expect, it } from "vitest";
import { POSTS_END, POSTS_START, noiseBand, postsReportMarkdown, splicePosts, summarize, verdict, type RunFile, type Summary } from "./report";
import { CRITERIA, type CheckResult, type Criterion, type JudgeScores, type PostRecord, type RequestKind } from "./types";

const scores = (n: number, over: Partial<Record<Criterion, number>> = {}): JudgeScores => {
  const criteria = { ...Object.fromEntries(CRITERIA.map((k) => [k, n])), ...over } as Record<Criterion, number>;
  const overall = Math.round((CRITERIA.reduce((a, k) => a + criteria[k], 0) / CRITERIA.length) * 100) / 100;
  const weakest = CRITERIA.reduce((low, k) => (criteria[k] < criteria[low] ? k : low), CRITERIA[0]);
  return { criteria, overall, weakest, note: `note ${n}`, passes: 2 };
};
const checks = (over: Partial<CheckResult> = {}): CheckResult => ({
  expectedBehaviour: true, hardViolations: [], untracedNumbers: [], firstPersonClaims: 0, aiTells: 0, promiseBeforeFold: true, hookChars: 60, chars: 900, metrics: null, ...over,
});
let n = 0;
const post = (over: Partial<PostRecord> = {}): PostRecord => ({
  caseId: `case-${++n}`, personaId: "p1", kind: "story", sample: 1, status: "post",
  text: `Opening number ${n} about a wholly different subject than the others.\n\nBody ${n}.`,
  questions: [], findings: [], ms: 2000, tokens: { input: 1000, output: 200 }, checks: checks(), scores: scores(3), ...over,
});
const run = (posts: PostRecord[], over: Partial<RunFile> = {}): RunFile => ({
  run: 1, startedAt: "2026-12-16T10:00:00.000Z", gitSha: "abc1234", writerModel: "gpt-6-luna", judgeModel: "gpt-6.1-sol", subset: false, posts, ...over,
});
const summary = (over: Partial<Summary> = {}): Summary => ({ ...summarize(run([post(), post({ scores: scores(4) })])), ...over });

describe("summarize", () => {
  it("averages the judged posts overall, per criterion and per kind", () => {
    const s = summarize(run([
      post({ kind: "story", scores: scores(4) }),
      post({ kind: "story", scores: scores(3, { hook: 5 }) }),
      post({ kind: "how-to", scores: scores(3) }),
    ]));
    expect(s.judged).toBe(3);
    expect(s.byCriterion.hook).toBe(4);
    expect(s.byCriterion.voice).toBe(3.33);
    // (4 + 3.22 + 3) / 3
    expect(s.overall).toBe(3.41);
    expect(s.byKind.story).toBe(3.61);
    expect(s.byKind["how-to"]).toBe(3);
    expect(s.byKind.opinion).toBeNull();
  });

  it("counts unjudged and failed posts and leaves them out of every average", () => {
    const s = summarize(run([
      post({ scores: scores(4) }),
      post({ scores: null, unjudged: "pass 1: timeout" }),
      post({ status: "failed", text: "", scores: null }),
      post({ kind: "thin", status: "asked", text: "", questions: ["Which year?"], scores: null }),
    ]));
    expect(s.judged).toBe(1);
    expect(s.unjudged).toBe(1);
    expect(s.failed).toBe(1);
    expect(s.asked).toBe(1);
    expect(s.overall).toBe(4);
  });

  it("counts the gates across all posts, never averaging them", () => {
    const s = summarize(run([
      post({ checks: checks({ hardViolations: ["emoji", "lists"], untracedNumbers: ["73%"] }) }),
      post({ checks: checks({ untracedNumbers: ["$1,200", "14 March"], firstPersonClaims: 2 }) }),
      post({ kind: "thin", checks: checks({ expectedBehaviour: false }) }),
      post({ status: "failed", text: "", scores: null, checks: checks({ expectedBehaviour: false }) }),
    ]));
    expect(s.gates).toEqual({ hardViolations: 2, untracedNumbers: 3, wrongBehaviour: 2, firstPersonClaims: 2 });
  });

  it("lists the five lowest posts, lowest first", () => {
    const posts = [5, 1, 4, 2, 3, 4, 5].map((v, i) => post({ caseId: `c${i}`, scores: scores(v) }));
    const s = summarize(run(posts));
    expect(s.weakest.map((w) => w.overall)).toEqual([1, 2, 3, 4, 4]);
    expect(s.weakest[0]).toMatchObject({ caseId: "c1", sample: 1, weakest: "hook", note: "note 1" });
  });

  it("measures variety per persona with at least three posts, and averages the personas", () => {
    const same = (personaId: string) => post({ personaId, text: "Most founders get hiring wrong, and it costs them a year.\n\nThey are wrong about it." });
    const unlike = [
      "The queue had 40 open tickets on Monday morning.\n\nBy Friday it had six.",
      "Nobody tells you that a clinic runs on spreadsheets held together by one person.\n\nOurs was called Dana.",
      "Three candidates turned us down in a single week last spring.\n\nEach gave the same reason.",
    ].map((text) => post({ personaId: "b", text }));
    const s = summarize(run([same("a"), same("a"), same("a"), ...unlike, same("c"), same("c")]));
    // Persona a repeats itself (1), persona b does not (about 0), persona c has too few posts to count.
    expect(s.variety.opening).toBeGreaterThan(0.45);
    expect(s.variety.opening).toBeLessThan(0.6);
    expect(s.variety.pattern).toBeGreaterThan(0.45);
  });

  it("adds up tokens and seconds, and survives a run with no posts", () => {
    const s = summarize(run([post(), post()]));
    expect(s.cost).toEqual({ tokensIn: 2000, tokensOut: 400, seconds: 4 });
    const empty = summarize(run([]));
    expect(empty.overall).toBe(0);
    expect(empty.judged).toBe(0);
    expect(empty.variety).toEqual({ opening: 0, pattern: 0 });
  });
});

describe("noiseBand", () => {
  it("is the absolute difference per number, never under 0.05", () => {
    const a = summary({ overall: 3.4 });
    const b = summary({ overall: 3.62, byCriterion: { ...a.byCriterion, hook: a.byCriterion.hook - 0.3, voice: a.byCriterion.voice + 0.01 } });
    const band = noiseBand(a, b);
    expect(band.overall).toBe(0.22);
    expect(band.byCriterion.hook).toBe(0.3);
    expect(band.byCriterion.voice).toBe(0.05);
    expect(band.byCriterion.ending).toBe(0.05);
  });
});

describe("verdict", () => {
  const base = summary({ overall: 3.4 });
  const noise = { overall: 0.1, byCriterion: Object.fromEntries(CRITERIA.map((k) => [k, 0.1])) as Record<Criterion, number> };
  const better = (over: Partial<Summary> = {}): Summary => ({ ...base, overall: 3.7, byCriterion: { ...base.byCriterion, hook: base.byCriterion.hook + 0.6 }, ...over });

  it("keeps a clear improvement", () => {
    expect(verdict(base, better(), noise)).toEqual({ keep: true, reasons: [] });
  });

  it("drops a gain inside the noise band", () => {
    const v = verdict(base, better({ overall: 3.48 }), noise);
    expect(v.keep).toBe(false);
    expect(v.reasons).toHaveLength(1);
    expect(v.reasons[0]).toMatch(/noise/i);
  });

  it("drops a gain that adds one untraced number", () => {
    const v = verdict(base, better({ gates: { ...base.gates, untracedNumbers: base.gates.untracedNumbers + 1 } }), noise);
    expect(v.keep).toBe(false);
    expect(v.reasons.join(" ")).toMatch(/number/i);
  });

  it("drops a gain that breaks more hard rules, asks or drafts wrongly more often, or adds personal claims", () => {
    for (const gate of ["hardViolations", "wrongBehaviour", "firstPersonClaims"] as const) {
      const v = verdict(base, better({ gates: { ...base.gates, [gate]: base.gates[gate] + 1 } }), noise);
      expect(v.keep, gate).toBe(false);
      expect(v.reasons, gate).toHaveLength(1);
    }
  });

  it("drops a gain that lowers one criterion beyond its noise, and names it", () => {
    const v = verdict(base, better({ byCriterion: { ...base.byCriterion, hook: base.byCriterion.hook + 0.6, voice: base.byCriterion.voice - 0.3 } }), noise);
    expect(v.keep).toBe(false);
    expect(v.reasons.join(" ")).toMatch(/lived voice/i);
    // A dip inside the noise band is not a reason.
    expect(verdict(base, better({ byCriterion: { ...base.byCriterion, voice: base.byCriterion.voice - 0.08 } }), noise).keep).toBe(true);
  });

  it("drops a gain that makes posts more alike", () => {
    const v = verdict(base, better({ variety: { opening: base.variety.opening + 0.08, pattern: base.variety.pattern } }), noise);
    expect(v.keep).toBe(false);
    expect(v.reasons.join(" ")).toMatch(/alike|open/i);
    expect(verdict(base, better({ variety: { opening: base.variety.opening + 0.04, pattern: base.variety.pattern + 0.04 } }), noise).keep).toBe(true);
  });

  it("drops a run that lost posts to failures, and gives every reason at once", () => {
    const v = verdict(base, better({ overall: 3.41, failed: base.failed + 2, gates: { ...base.gates, hardViolations: base.gates.hardViolations + 1 } }), noise);
    expect(v.keep).toBe(false);
    expect(v.reasons).toHaveLength(3);
  });
});

describe("postsReportMarkdown", () => {
  const runs = [1, 2].map((r) => {
    const file = run([post({ scores: scores(3 + r / 10) }), post({ kind: "thin", status: "asked", text: "", scores: null })], { run: r, judgeModel: r === 1 ? "gpt-6.1-sol" : "gpt-6.1-terra" });
    return { run: file, summary: summarize(file) };
  });
  const md = postsReportMarkdown(runs);

  it("has one table row per run, with the models and the gates", () => {
    // The runs table and the per-criterion table each have one row per run.
    const rows = md.split("\n").filter((l) => /^\| (1|2) \|/.test(l) && l.includes("gpt-6-luna"));
    expect(rows).toHaveLength(2);
    expect(md.split("\n").filter((l) => /^\| (1|2) \|/.test(l))).toHaveLength(4);
    expect(rows[0]).toContain("gpt-6-luna");
    expect(rows[1]).toContain("gpt-6.1-terra");
    expect(md).toMatch(/Untraced numbers/i);
  });

  it("shows the latest run's weakest posts and scores by kind, and holds no post text", () => {
    expect(md).toMatch(/Run 2/);
    expect(md).toMatch(/Weakest posts/i);
    expect(md).not.toContain("wholly different subject");
  });

  it("is spliced between its own markers, replacing an earlier block and keeping the rest of the file", () => {
    const first = splicePosts(null, md, "# Header");
    expect(first.startsWith("# Header")).toBe(true);
    expect(first).toContain(`${POSTS_START}\n${md}\n${POSTS_END}`);
    const existing = `# Mine\n\nHand-written.\n\n${POSTS_START}\nold\n${POSTS_END}\n\nFooter.\n`;
    const next = splicePosts(existing, "new", "# Header");
    expect(next).toBe(`# Mine\n\nHand-written.\n\n${POSTS_START}\nnew\n${POSTS_END}\n\nFooter.\n`);
    // A file that has other content but no markers keeps its content.
    expect(splicePosts("# Other\n\nText.\n", "new", "# Header")).toBe(`# Other\n\nText.\n\n${POSTS_START}\nnew\n${POSTS_END}\n`);
  });

  it("says so when there are no runs", () => {
    expect(postsReportMarkdown([])).toMatch(/no runs/i);
  });
});
