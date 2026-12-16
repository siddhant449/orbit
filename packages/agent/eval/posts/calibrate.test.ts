import { describe, expect, it } from "vitest";
import { agreement, calibrationReport, pickForRating, ratingKey, splitHalves, type Rating } from "./calibrate";
import type { RunFile } from "./report";
import { CRITERIA, REQUEST_KINDS, type Criterion, type PostRecord, type RequestKind } from "./types";

const record = (i: number, kind: RequestKind, overall: number | null, status: PostRecord["status"] = "post"): PostRecord => ({
  caseId: `case-${i}`, personaId: `p${i % 6}`, kind, sample: ((i % 2) + 1) as 1 | 2, status, text: status === "post" ? `Post ${i}.` : "", questions: [], findings: [], ms: 1, tokens: { input: 1, output: 1 },
  checks: { expectedBehaviour: true, hardViolations: [], untracedNumbers: [], firstPersonClaims: 0, aiTells: 0, promiseBeforeFold: true, hookChars: 1, chars: 1, metrics: null },
  scores: overall === null ? null : { criteria: Object.fromEntries(CRITERIA.map((k) => [k, overall])) as Record<Criterion, number>, overall, weakest: "hook", note: "", passes: 2 },
});
const run = (posts: PostRecord[]): RunFile => ({ run: 3, startedAt: "2026-12-16T10:00:00.000Z", gitSha: "abc", writerModel: "w", judgeModel: "j", subset: false, posts });
const rating = (key: string, score: number): Rating => ({ key, score: score as Rating["score"], weakest: null, at: "2026-12-16T10:00:00.000Z" });

describe("agreement", () => {
  it("is perfect when the judge matches the human", () => {
    expect(agreement([1, 2, 3, 4, 5].map((n) => ({ human: n, judge: n })))).toEqual({ n: 5, withinOne: 1, spearman: 1 });
  });

  it("is -1 when the judge ranks the posts in reverse", () => {
    const res = agreement([1, 2, 3, 4, 5].map((n) => ({ human: n, judge: 6 - n })));
    expect(res.spearman).toBe(-1);
    // Only the middle post (3 against 3) is within a point.
    expect(res.withinOne).toBe(0.2);
  });

  it("rounds the judge to a whole number for 'within one point', and ranks on the unrounded score", () => {
    // 2.4 rounds to 2 (two away from 4); 2.6 rounds to 3 (one away).
    expect(agreement([{ human: 4, judge: 2.4 }, { human: 4, judge: 2.6 }]).withinOne).toBe(0.5);
    expect(agreement([{ human: 1, judge: 3.1 }, { human: 2, judge: 3.2 }, { human: 3, judge: 3.3 }]).spearman).toBe(1);
  });

  it("gives tied scores their average rank", () => {
    // human ranks 1.5, 1.5, 3, 4; judge ranks 1, 2, 3, 4
    const res = agreement([{ human: 2, judge: 1 }, { human: 2, judge: 2 }, { human: 3, judge: 3 }, { human: 5, judge: 4 }]);
    expect(res.spearman).toBeCloseTo(0.949, 3);
  });

  it("is 0, not NaN, when there is nothing to rank", () => {
    expect(agreement([])).toEqual({ n: 0, withinOne: 0, spearman: 0 });
    expect(agreement([{ human: 3, judge: 3 }, { human: 3, judge: 4 }]).spearman).toBe(0);
  });
});

describe("splitHalves", () => {
  it("is stable for a seed, covers every item once, and its halves differ in size by at most one", () => {
    const items = Array.from({ length: 21 }, (_, i) => `k${i}`);
    const a = splitHalves(items, "seed");
    expect(splitHalves(items, "seed")).toEqual(a);
    expect([...a.tune, ...a.holdout].sort()).toEqual([...items].sort());
    expect(Math.abs(a.tune.length - a.holdout.length)).toBeLessThanOrEqual(1);
    expect(splitHalves(items, "other").tune).not.toEqual(a.tune);
  });

  it("does not depend on the order the items arrive in", () => {
    const items = Array.from({ length: 12 }, (_, i) => `k${i}`);
    expect(splitHalves([...items].reverse(), "s").tune.sort()).toEqual(splitHalves(items, "s").tune.sort());
  });
});

describe("pickForRating", () => {
  const posts = Array.from({ length: 60 }, (_, i) => record(i, REQUEST_KINDS[i % 6]!, 1 + (i % 9) * 0.5));
  const extras = [record(100, "thin", null, "asked"), record(101, "story", null, "failed")];

  it("returns 20 of 60 with every kind present and never a result that is not a post", () => {
    const picked = pickForRating(run([...posts, ...extras]));
    expect(picked).toHaveLength(20);
    expect(new Set(picked.map((p) => p.kind)).size).toBe(6);
    expect(picked.every((p) => p.status === "post")).toBe(true);
    expect(new Set(picked.map(ratingKey)).size).toBe(20);
  });

  it("spreads over low, middle and high judge scores", () => {
    const picked = pickForRating(run(posts)).map((p) => p.scores!.overall);
    expect(picked.filter((s) => s <= 2).length).toBeGreaterThanOrEqual(4);
    expect(picked.filter((s) => s >= 4).length).toBeGreaterThanOrEqual(4);
  });

  it("is deterministic, and returns what there is when there are fewer posts than asked for", () => {
    expect(pickForRating(run(posts)).map(ratingKey)).toEqual(pickForRating(run([...posts].reverse())).map(ratingKey));
    expect(pickForRating(run(posts.slice(0, 7)))).toHaveLength(7);
    expect(pickForRating(run(extras))).toEqual([]);
  });
});

describe("calibrationReport", () => {
  const keys = Array.from({ length: 24 }, (_, i) => `case-${i}:1`);
  const human = (i: number) => 1 + (i % 5);
  const ratings = keys.map((k, i) => rating(k, human(i)));
  const good = Object.fromEntries(keys.map((k, i) => [k, human(i) + 0.2]));
  const bad = Object.fromEntries(keys.map((k, i) => [k, 6 - human(i)]));

  it("refuses below 10 ratings", () => {
    expect(calibrationReport(ratings.slice(0, 8), [{ judge: "a", scores: good }])).toMatch(/at least 10 ratings.*8/i);
  });

  it("reports each judge on the tune half and the held-out half, and whether the target is met", () => {
    const out = calibrationReport(ratings, [{ judge: "judge-good", scores: good }, { judge: "judge-bad", scores: bad }]);
    const section = (name: string) => out.slice(out.indexOf(name), out.indexOf("\n\n", out.indexOf(name)) < 0 ? undefined : out.indexOf("\n\n", out.indexOf(name)));
    expect(section("judge-good")).toMatch(/held-out/i);
    expect(section("judge-good")).toMatch(/target met/i);
    expect(section("judge-bad")).toMatch(/target not met/i);
    expect(out).toMatch(/12 ratings/);
    expect(out).toMatch(/70%/);
  });

  it("uses only the ratings a judge scored, and says how many it could not match", () => {
    const partial = Object.fromEntries(Object.entries(good).slice(0, 20));
    expect(calibrationReport(ratings, [{ judge: "a", scores: partial }])).toMatch(/4 rated posts have no score/i);
  });

  it("says so when there are no judge scores", () => {
    expect(calibrationReport(ratings, [])).toMatch(/no judge scores/i);
  });
});
