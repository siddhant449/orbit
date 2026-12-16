/**
 * Layer C of the post quality eval: how alike one persona's posts are. A writer that produces a strong post every time
 * but the same post every time is formulaic, and no single-post score can see that.
 */
const words = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}\s']/gu, " ").split(/\s+/).filter(Boolean);

function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 && b.size === 0) return 0;
  let shared = 0;
  for (const x of a) if (b.has(x)) shared++;
  return shared / (a.size + b.size - shared);
}

/** Mean Jaccard similarity over every pair; 0 with fewer than two sets. */
function meanPairwise(sets: Set<string>[]): number {
  if (sets.length < 2) return 0;
  let total = 0;
  let pairs = 0;
  for (let i = 0; i < sets.length; i++) {
    for (let j = i + 1; j < sets.length; j++) {
      total += jaccard(sets[i]!, sets[j]!);
      pairs++;
    }
  }
  return Math.round((total / pairs) * 1000) / 1000;
}

const OPENING_CHARS = 140;

function trigrams(text: string): Set<string> {
  const w = words(text);
  const out = new Set<string>();
  for (let i = 0; i + 3 <= w.length; i++) out.add(w.slice(i, i + 3).join(" "));
  return out;
}

/** A post's opening: its first block (up to the first blank line), at most 140 characters. */
const opening = (post: string) => (post.trim().split(/\n\s*\n/)[0] ?? "").slice(0, OPENING_CHARS);

/** 0 to 1: how much the posts' openings share, as word 3-grams. 1 means the same opening every time. */
export function openingOverlap(posts: string[]): number {
  return meanPairwise(posts.map((p) => trigrams(opening(p))));
}

/** A sentence's shape: its first two words and whether it is short (under 8 words), medium (8 to 18) or long. */
function shapes(post: string): Set<string> {
  const out = new Set<string>();
  for (const sentence of post.split(/(?<=[.!?])\s+|\n+/)) {
    const w = words(sentence);
    if (w.length === 0) continue;
    const bucket = w.length < 8 ? "short" : w.length <= 18 ? "medium" : "long";
    out.add(`${w.slice(0, 2).join(" ")}|${bucket}`);
  }
  return out;
}

/** 0 to 1: how much the posts share sentence shapes. High means the same skeleton with the nouns swapped. */
export function patternOverlap(posts: string[]): number {
  return meanPairwise(posts.map(shapes));
}
