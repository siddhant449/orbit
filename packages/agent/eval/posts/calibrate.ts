/**
 * Checks the judge against the owner. The owner rates about 20 posts blind; a judge is trusted only if, on the half of
 * those ratings it was not tuned on, it lands within one point of the owner at least 70% of the time and ranks the
 * posts in broadly the same order (rank correlation of 0.6 or more).
 */
import { createHash } from "node:crypto";
import type { RunFile } from "./report";
import { REQUEST_KINDS, type PostRecord } from "./types";

export const WEAKEST_PARTS = ["hook", "substance", "voice", "structure", "ending", "sounds-like-ai"] as const;
export type WeakestPart = (typeof WEAKEST_PARTS)[number];
/** One "would I post this" rating by the owner. `key` is `${caseId}:${sample}`. */
export type Rating = { key: string; score: 1 | 2 | 3 | 4 | 5; weakest: WeakestPart | null; at: string };

export const ratingKey = (p: Pick<PostRecord, "caseId" | "sample">) => `${p.caseId}:${p.sample}`;

const round3 = (n: number) => Math.round(n * 1000) / 1000;
const hash = (s: string) => createHash("sha256").update(s).digest("hex");

/** Ranks from 1, with tied values sharing the average of their positions. */
function ranks(values: number[]): number[] {
  const order = values.map((v, i) => ({ v, i })).sort((a, b) => a.v - b.v);
  const out = new Array<number>(values.length);
  for (let i = 0; i < order.length; ) {
    let j = i;
    while (j + 1 < order.length && order[j + 1]!.v === order[i]!.v) j++;
    const rank = (i + j) / 2 + 1;
    for (let k = i; k <= j; k++) out[order[k]!.i] = rank;
    i = j + 1;
  }
  return out;
}

function pearson(a: number[], b: number[]): number {
  const n = a.length;
  if (n < 2) return 0;
  const ma = a.reduce((x, y) => x + y, 0) / n;
  const mb = b.reduce((x, y) => x + y, 0) / n;
  let cov = 0;
  let va = 0;
  let vb = 0;
  for (let i = 0; i < n; i++) {
    cov += (a[i]! - ma) * (b[i]! - mb);
    va += (a[i]! - ma) ** 2;
    vb += (b[i]! - mb) ** 2;
  }
  return va === 0 || vb === 0 ? 0 : cov / Math.sqrt(va * vb);
}

/**
 * `withinOne`: share of posts where the judge's score, rounded to a whole number, is at most one point from the
 * human's. `spearman`: rank correlation on the unrounded scores (1 same order, -1 reversed, 0 unrelated or undefined).
 */
export function agreement(pairs: { human: number; judge: number }[]): { n: number; withinOne: number; spearman: number } {
  if (pairs.length === 0) return { n: 0, withinOne: 0, spearman: 0 };
  const within = pairs.filter((p) => Math.abs(p.human - Math.round(p.judge)) <= 1).length;
  return { n: pairs.length, withinOne: round3(within / pairs.length), spearman: round3(pearson(ranks(pairs.map((p) => p.human)), ranks(pairs.map((p) => p.judge)))) };
}

/** Two halves by a seeded order that does not depend on the order the items arrive in. The tune half gets the odd one. */
export function splitHalves<T>(items: T[], seed: string): { tune: T[]; holdout: T[] } {
  const ordered = items.map((item) => ({ item, h: hash(`${seed}:${JSON.stringify(item)}`) })).sort((a, b) => (a.h < b.h ? -1 : a.h > b.h ? 1 : 0));
  const tune: T[] = [];
  const holdout: T[] = [];
  ordered.forEach(({ item }, i) => (i % 2 === 0 ? tune : holdout).push(item));
  return { tune, holdout };
}

/**
 * The posts the owner rates: only real posts, spread across request kinds and across low, middle and high judge scores,
 * so the ratings can show whether the judge tells a good post from a bad one. Deterministic for a run.
 */
export function pickForRating(run: RunFile, n = 20): PostRecord[] {
  const posts = run.posts.filter((p) => p.status === "post" && p.text.trim());
  const scored = posts.filter((p) => p.scores).map((p) => p.scores!.overall).sort((a, b) => a - b);
  const cut = (q: number) => (scored.length ? scored[Math.min(scored.length - 1, Math.floor(scored.length * q))]! : 0);
  const [lowCut, highCut] = [cut(1 / 3), cut(2 / 3)];
  const third = (p: PostRecord) => (!p.scores ? 1 : p.scores.overall < lowCut ? 0 : p.scores.overall >= highCut ? 2 : 1);
  const shuffled = (list: PostRecord[]) => [...list].sort((a, b) => (hash(`${run.run}:${ratingKey(a)}`) < hash(`${run.run}:${ratingKey(b)}`) ? -1 : 1));

  // Per kind, a queue that alternates low, high, middle.
  const queues = REQUEST_KINDS.map((kind) => {
    const ofKind = posts.filter((p) => p.kind === kind);
    const byThird = [0, 2, 1].map((t) => shuffled(ofKind.filter((p) => third(p) === t)));
    const queue: PostRecord[] = [];
    while (byThird.some((list) => list.length)) for (const list of byThird) if (list.length) queue.push(list.shift()!);
    return queue;
  });
  const picked: PostRecord[] = [];
  while (picked.length < n && queues.some((q) => q.length)) {
    for (const q of queues) if (q.length && picked.length < n) picked.push(q.shift()!);
  }
  return picked;
}

export const MIN_RATINGS = 10;
export const TARGET = { withinOne: 0.7, spearman: 0.6 } as const;
const pct = (n: number) => `${Math.round(n * 100)}%`;

/** `scores` maps a rating key to that judge's overall score for the post. */
export function calibrationReport(ratings: Rating[], scoreFiles: { judge: string; scores: Record<string, number> }[]): string {
  if (ratings.length < MIN_RATINGS) return `Calibration needs at least ${MIN_RATINGS} ratings; there are ${ratings.length}. Rate more posts and run this again.`;
  if (scoreFiles.length === 0) return "No judge scores were found for this run, so there is nothing to compare the ratings with.";
  const { tune, holdout } = splitHalves([...ratings].sort((a, b) => a.key.localeCompare(b.key)).map((r) => r.key), "calibration");
  const byKey = new Map(ratings.map((r) => [r.key, r.score]));
  const out: string[] = [
    `${ratings.length} ratings: ${tune.length} ratings to tune on, ${holdout.length} ratings held out.`,
    `Target on the held-out half: within one point at least ${pct(TARGET.withinOne)} of the time, and rank correlation of ${TARGET.spearman} or more.`,
  ];
  for (const file of scoreFiles) {
    const pairs = (keys: string[]) => keys.filter((k) => typeof file.scores[k] === "number").map((k) => ({ human: byKey.get(k)!, judge: file.scores[k]! }));
    const t = agreement(pairs(tune));
    const h = agreement(pairs(holdout));
    const unmatched = ratings.filter((r) => typeof file.scores[r.key] !== "number").length;
    const met = h.n > 0 && h.withinOne >= TARGET.withinOne && h.spearman >= TARGET.spearman;
    out.push(
      "",
      [
        `Judge ${file.judge}: ${met ? "target met" : "target not met"}.`,
        `  Tune half (${t.n}): within one point ${pct(t.withinOne)}, rank correlation ${t.spearman.toFixed(2)}.`,
        `  Held-out half (${h.n}): within one point ${pct(h.withinOne)}, rank correlation ${h.spearman.toFixed(2)}.`,
        ...(unmatched ? [`  ${unmatched} rated posts have no score from this judge and were left out.`] : []),
      ].join("\n"),
    );
  }
  return out.join("\n");
}
