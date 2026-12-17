/**
 * The pen lines of the wooden bridge on the home page: a plank walk on piles that winds down the page in two bends,
 * seen from above and a little to one side, small where it is far away (top) and broad where it arrives (bottom).
 * Everything here is worked out once from a fixed seed, so the drawing is the same on the server and in the browser.
 * The lines are sketched the way a pen does it: long edges gone over twice, planks that overshoot, posts that lean.
 */

export const BRIDGE = { w: 440, h: 500 };

export type Stroke = { d: string; w: number; o: number };
type Pt = [number, number];

/** A small repeatable source of chance (mulberry32). */
function chance(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The walk's middle line: three curves joined smoothly, from the far end to the near one. */
const CURVES: Array<[Pt, Pt, Pt, Pt]> = [
  [[338, 14], [300, 58], [118, 96], [128, 186]],
  [[128, 186], [138, 272], [322, 292], [318, 378]],
  [[318, 378], [316, 424], [258, 470], [214, 516]],
];
/** How much the ground is squashed by looking along it: a plank lying away from the eye looks this much shorter. */
const FLAT = 0.56;

const f = (n: number) => n.toFixed(1);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

function bezier([p0, p1, p2, p3]: [Pt, Pt, Pt, Pt], t: number): { p: Pt; d: Pt } {
  const u = 1 - t;
  const p: Pt = [u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0], u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]];
  const d: Pt = [3 * u * u * (p1[0] - p0[0]) + 6 * u * t * (p2[0] - p1[0]) + 3 * t * t * (p3[0] - p2[0]), 3 * u * u * (p1[1] - p0[1]) + 6 * u * t * (p2[1] - p1[1]) + 3 * t * t * (p3[1] - p2[1])];
  return { p, d };
}

/** A smooth line through points (Catmull-Rom, written as cubic curves). */
function through(pts: Pt[]): string {
  let d = `M${f(pts[0][0])} ${f(pts[0][1])}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    d += `C${f(p1[0] + (p2[0] - p0[0]) / 6)} ${f(p1[1] + (p2[1] - p0[1]) / 6)} ${f(p2[0] - (p3[0] - p1[0]) / 6)} ${f(p2[1] - (p3[1] - p1[1]) / 6)} ${f(p2[0])} ${f(p2[1])}`;
  }
  return d;
}

type Station = { p: Pt; left: Pt; right: Pt; w: number; side: number; far: number };

/** Points along the walk, close together: the middle, both edges, the width there, how sideways it runs, how far off it is. */
function stations(): Station[] {
  const out: Station[] = [];
  for (const curve of CURVES) {
    for (let i = 0; i < 90; i++) {
      const { p, d } = bezier(curve, i / 90);
      const far = Math.max(0, 1 - (p[1] - 14) / 474);
      const w = 17 + 80 * Math.pow(1 - far, 1.25);
      // The plank lies square across the walk on the ground; squash the ground to get it on the page.
      const g = Math.hypot(d[0], d[1] / FLAT);
      const off: Pt = [((-d[1] / FLAT) / g) * (w / 2), (d[0] / g) * (w / 2) * FLAT];
      out.push({ p, left: [p[0] - off[0], p[1] - off[1]], right: [p[0] + off[0], p[1] + off[1]], w, side: Math.abs(d[0]) / Math.hypot(d[0], d[1]), far });
    }
  }
  return out;
}

/**
 * The drawing. `under` is what lies beneath the deck (ripples, piles); `deck` is the outline of the boards themselves,
 * to be filled so that it hides what is under it; `over` is drawn on top (edges, planks, railings).
 */
export function bridgeLines(): { under: Stroke[]; deck: string; over: Stroke[] } {
  const r = chance(1546);
  const jig = (n: number) => (r() - 0.5) * 2 * n;
  const all = stations();
  const under: Stroke[] = [];
  const over: Stroke[] = [];
  let lines = under;
  const add = (d: string, w: number, o: number) => lines.push({ d, w: +w.toFixed(2), o: +Math.min(1, o).toFixed(2) });
  /** Lines thin out and fade where the walk is far away. */
  const weight = (s: Station) => lerp(1.5, 0.75, s.far);
  const ink = (s: Station) => lerp(1, 0.5, Math.pow(s.far, 1.6));
  /** The edge nearer the eye, which is the lower one on the page. */
  const near = (s: Station) => (s.left[1] > s.right[1] ? s.left : s.right);

  // Posts stand at regular steps along the walk; the same places carry the piles underneath.
  const posts: number[] = [];
  let run = 0;
  for (let i = 1; i < all.length; i++) {
    const a = all[i - 1];
    const b = all[i];
    run += Math.hypot(b.p[0] - a.p[0], (b.p[1] - a.p[1]) / FLAT);
    if (run > b.w * 0.62) {
      posts.push(i);
      run = 0;
    }
  }

  // Piles, under the near edge where the walk runs sideways, each with a ripple or two round its foot.
  for (const i of posts) {
    const s = all[i];
    if (s.side < 0.42) continue;
    const e = near(s);
    const drop = s.w * (0.34 + r() * 0.12);
    const x = e[0] + jig(0.6);
    add(`M${f(x)} ${f(e[1] + s.w * 0.06)}L${f(x + jig(1.2))} ${f(e[1] + drop)}`, weight(s) * 1.15, ink(s));
    add(`M${f(x + s.w * 0.035)} ${f(e[1] + s.w * 0.08)}L${f(x + s.w * 0.035 + jig(0.8))} ${f(e[1] + drop * 0.94)}`, weight(s) * 0.7, ink(s) * 0.6);
    for (let k = 0; k < 2; k++) {
      const y = e[1] + drop + s.w * (0.03 + k * 0.07) + jig(0.6);
      const half = s.w * (0.2 - k * 0.07) * (0.8 + r() * 0.5);
      const cx = x + jig(s.w * 0.05);
      add(`M${f(cx - half)} ${f(y)}Q${f(cx)} ${f(y - s.w * 0.02 + jig(0.5))} ${f(cx + half)} ${f(y + jig(0.5))}`, weight(s) * 0.7, ink(s) * (0.7 - k * 0.2));
    }
  }
  // A few loose ripples on the open water, in the hollows of the two bends.
  for (const [x, y, n, span] of [
    [262, 200, 3, 30],
    [352, 262, 3, 22],
    [96, 452, 4, 38],
    [388, 456, 3, 28],
    [52, 206, 2, 20],
  ]) {
    for (let k = 0; k < n; k++) {
      const half = span * (0.45 + r() * 0.6);
      const cx = x + jig(span * 0.9);
      const cy = y + k * span * 0.2 + jig(2);
      add(`M${f(cx - half)} ${f(cy)}Q${f(cx - half * 0.2)} ${f(cy - 1.6 + jig(0.8))} ${f(cx + half)} ${f(cy + jig(0.9))}`, lerp(0.7, 1.05, cy / BRIDGE.h), lerp(0.3, 0.6, cy / BRIDGE.h));
    }
  }

  const deck = `${through(all.filter((_, i) => i % 6 === 0 || i === all.length - 1).map((s) => s.left))}L${through(
    all
      .filter((_, i) => i % 6 === 0 || i === all.length - 1)
      .map((s) => s.right)
      .reverse(),
  ).slice(1)}Z`;
  lines = over;

  // The deck's two edges, each gone over twice, in a few lengths that do not quite meet.
  const cuts = [0, 62, 131, 200, all.length - 1];
  for (const side of ["left", "right"] as const) {
    for (let c = 0; c < cuts.length - 1; c++) {
      const from = Math.max(0, cuts[c] - 3);
      const to = Math.min(all.length - 1, cuts[c + 1] + 2);
      for (let pass = 0; pass < 2; pass++) {
        const pts: Pt[] = [];
        for (let i = from; i <= to; i += 6) pts.push([all[i][side][0] + jig(pass ? 0.9 : 0.4), all[i][side][1] + jig(pass ? 0.9 : 0.4)]);
        const s = all[Math.round((from + to) / 2)];
        add(through(pts), weight(s) * (pass ? 0.75 : 1.2), ink(s) * (pass ? 0.55 : 1));
      }
    }
  }
  // The thickness of the deck, seen under its near edge where the walk runs sideways, and a little shading below it.
  for (let i = 4; i < all.length - 4; i += 5) {
    const s = all[i];
    if (s.side < 0.5) continue;
    const a = near(s);
    const b = near(all[i + 4]);
    const t = s.w * 0.075;
    add(`M${f(a[0])} ${f(a[1] + t)}L${f(b[0])} ${f(b[1] + t + jig(0.4))}`, weight(s) * 0.9, ink(s) * 0.85);
    if (r() < 0.75) {
      const x = lerp(a[0], b[0], r());
      const y = lerp(a[1], b[1], 0.5) + t + s.w * 0.02;
      add(`M${f(x)} ${f(y)}L${f(x - s.w * 0.07)} ${f(y + s.w * (0.1 + r() * 0.06))}`, weight(s) * 0.65, ink(s) * 0.5);
    }
  }

  // Planks: square across the walk, closer together far off, each a little over the edge and never quite straight.
  run = 0;
  for (let i = 1; i < all.length; i++) {
    const a = all[i - 1];
    const s = all[i];
    run += Math.hypot(s.p[0] - a.p[0], (s.p[1] - a.p[1]) / FLAT);
    if (run < s.w * 0.205) continue;
    run = 0;
    const over = (s.w / 60) * (0.6 + r() * 2.2);
    const dx = s.right[0] - s.left[0];
    const dy = s.right[1] - s.left[1];
    const len = Math.hypot(dx, dy) || 1;
    const a0: Pt = [s.left[0] - (dx / len) * over + jig(0.5), s.left[1] - (dy / len) * over + jig(0.5)];
    const b0: Pt = [s.right[0] + (dx / len) * over * (0.4 + r()) + jig(0.5), s.right[1] + (dy / len) * over * (0.4 + r()) + jig(0.5)];
    const bow = jig(len * 0.012);
    add(`M${f(a0[0])} ${f(a0[1])}Q${f((a0[0] + b0[0]) / 2 - (dy / len) * bow)} ${f((a0[1] + b0[1]) / 2 + (dx / len) * bow)} ${f(b0[0])} ${f(b0[1])}`, weight(s) * (0.6 + r() * 0.3), ink(s) * (0.4 + r() * 0.3));
  }

  // The railings, one down each side: posts up from the edge and a handrail along their tops, gone over lightly a
  // second time. The side that is farther from the eye is drawn a little lighter.
  for (const side of ["left", "right"] as const) {
    const tops: Pt[] = [];
    for (const i of posts) {
      const s = all[i];
      const e = s[side];
      const front = e === near(s) ? 1 : 0.78;
      const rise = s.w * (0.34 + jig(0.02));
      const lean = jig(s.w * 0.02);
      const top: Pt = [e[0] + lean, e[1] - rise];
      add(`M${f(e[0] + jig(0.4))} ${f(e[1] + s.w * 0.02)}L${f(top[0])} ${f(top[1] - s.w * 0.035)}`, weight(s) * 1.25 * front, ink(s) * front);
      tops.push([top[0], top[1] + jig(0.5)]);
    }
    const third = Math.ceil(tops.length / 3);
    for (let c = 0; c < 3; c++) {
      const from = Math.max(0, c * third - 1);
      const to = Math.min(tops.length, (c + 1) * third + 1);
      if (to - from < 2) continue;
      const s = all[posts[Math.min(posts.length - 1, Math.round((from + to) / 2))]];
      const front = s[side] === near(s) ? 1 : 0.78;
      add(through(tops.slice(from, to)), weight(s) * 1.3 * front, ink(s) * front);
      add(through(tops.slice(from, to).map(([x, y]) => [x + jig(0.7), y + 1.3 + jig(0.6)] as Pt)), weight(s) * 0.7, ink(s) * 0.45);
    }
  }
  return { under, deck, over };
}
