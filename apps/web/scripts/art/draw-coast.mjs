// Draws the coast scene (headland, village, lighthouse, shoreline) as pen lines and stipple, and writes:
//   public/art/coast.svg                 one-colour mask, printed in the theme's ink by <Plate>
//   src/components/art/coast-data.ts     where the lamp and the lightable windows are, for the moving parts
// Run from apps/web:  node scripts/art/draw-coast.mjs
// Everything is seeded, so the drawing is the same on every run. Change SEED for a different hand.
import { writeFileSync } from "node:fs";

const W = 2400;
const H = 1500;
const SEED = 11;

/* ---------------------------------------------------------------- randomness and noise */
let s = SEED >>> 0;
const R = () => {
  s = (s + 0x6d2b79f5) >>> 0;
  let t = s;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const rr = (a, b) => a + R() * (b - a);
const gauss = () => Math.sqrt(-2 * Math.log(1 - R())) * Math.cos(2 * Math.PI * R());
const hash = (ix, iy) => {
  let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263)) ^ 0x9e3779b9;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const smooth = (t) => t * t * (3 - 2 * t);
const noise = (x, y) => {
  const ix = Math.floor(x), iy = Math.floor(y), u = smooth(x - ix), v = smooth(y - iy);
  const a = hash(ix, iy), b = hash(ix + 1, iy), c = hash(ix, iy + 1), d = hash(ix + 1, iy + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
};
const fbm = (x, y) => noise(x, y) * 0.58 + noise(x * 2.1 + 7.3, y * 2.1 + 3.1) * 0.29 + noise(x * 4.3 + 1.7, y * 4.3 + 9.2) * 0.13;
const step = (a, b, x) => smooth(Math.min(1, Math.max(0, (x - a) / (b - a))));
const f1 = (n) => (Math.round(n * 10) / 10).toString();

/* ---------------------------------------------------------------- pen */
const out = []; // mask content, in painting order
let wobbleSeed = 0;
/** A hand-drawn line through the points: small sideways drift, never ruler straight. */
function pen(pts, { wob = 0.8, width } = {}) {
  wobbleSeed += 17.3;
  let d = "";
  for (let i = 0; i < pts.length - 1; i++) {
    const [x1, y1] = pts[i], [x2, y2] = pts[i + 1];
    const len = Math.hypot(x2 - x1, y2 - y1) || 1;
    const nx = -(y2 - y1) / len, ny = (x2 - x1) / len;
    const n = Math.max(1, Math.round(len / 11));
    for (let k = i === 0 ? 0 : 1; k <= n; k++) {
      const t = k / n;
      const o = (noise(wobbleSeed + (i + t) * 1.9, wobbleSeed * 0.37) * 2 - 1) * wob * (k === 0 || k === n ? 0.35 : 1);
      d += `${d ? "L" : "M"}${f1(x1 + (x2 - x1) * t + nx * o)} ${f1(y1 + (y2 - y1) * t + ny * o)}`;
    }
  }
  out.push(`<path d="${d}"${width ? ` stroke-width="${width}"` : ""}/>`);
}
/** One edge of a box, drawn as its own stroke so corners overshoot or fall short a little, as a pen does. */
function edge(x1, y1, x2, y2, o = {}) {
  const len = Math.hypot(x2 - x1, y2 - y1) || 1, ux = (x2 - x1) / len, uy = (y2 - y1) / len;
  const a = rr(-1.5, 3), b = rr(-1.5, 3);
  pen([[x1 - ux * a, y1 - uy * a], [x2 + ux * b, y2 + uy * b]], o);
}
const poly = (pts) => "M" + pts.map(([x, y]) => `${f1(x)} ${f1(y)}`).join("L") + "Z";
const knock = (pts) => out.push(`<path d="${poly(pts)}" fill="#000" stroke="#000" stroke-width="1.5"/>`);
const fillInk = (pts) => out.push(`<path d="${poly(pts)}" fill="#fff" stroke="none"/>`);
const inside = (x, y, pts) => {
  let c = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
};
/** Stipple: collects dots, then writes them as three weights of round pen marks. */
function stippler() {
  const sizes = [[], [], []];
  return {
    dot(x, y) {
      if (x < -4 || x > W + 4 || y < -4 || y > H + 4) return;
      const k = R();
      sizes[k < 0.5 ? 0 : k < 0.86 ? 1 : 2].push(`M${f1(x)} ${f1(y)}h0`);
    },
    flush() {
      [2.2, 3, 3.9].forEach((w, i) => sizes[i].length && out.push(`<path d="${sizes[i].join("")}" stroke-width="${w}"/>`));
    },
  };
}
/** Fill a region with stipple on a jittered grid; `density(x, y)` is 0..1. */
function stippleRegion(x0, y0, x1, y1, spacing, density, st) {
  for (let y = y0; y < y1; y += spacing)
    for (let x = x0; x < x1; x += spacing) {
      const px = x + rr(-0.5, 0.5) * spacing, py = y + rr(-0.5, 0.5) * spacing;
      if (R() < density(px, py)) st.dot(px, py);
    }
}

/* ---------------------------------------------------------------- the land */
const curve = (ctrl) => (x) => {
  if (x <= ctrl[0][0]) return ctrl[0][1];
  for (let i = 0; i < ctrl.length - 1; i++) {
    const [xa, ya] = ctrl[i], [xb, yb] = ctrl[i + 1];
    if (x <= xb) return ya + (yb - ya) * smooth((x - xa) / (xb - xa));
  }
  return ctrl[ctrl.length - 1][1];
};
const ridgeBase = curve([[1330, 962], [1366, 946], [1402, 912], [1438, 920], [1484, 866], [1540, 812], [1600, 786], [1660, 736], [1730, 698], [1810, 664], [1900, 626], [1990, 590], [2075, 548], [2160, 520], [2260, 498], [2400, 470]]);
const ridge = (x) => ridgeBase(x) + (noise(x / 23, 4.2) - 0.5) * 9 * step(1340, 1420, x);
const base = curve([[1330, 962], [1450, 978], [1600, 996], [1750, 1012], [1900, 1030], [1960, 1046], [2400, 1090]]);
const X0 = 1330;

// Shading on the slopes: gullies and the foot of the cliff are dark, the top edge catches the light.
const land = stippler();
stippleRegion(X0, 440, W + 6, 1100, 4.5, (x, y) => {
  const r = ridge(x), b = base(x);
  if (y < r + 2 || y > b) return 0;
  const t = (y - r) / Math.max(1, b - r);
  const gully = fbm((x * 0.8 + y * 1.5) / 92, (y - x * 0.3) / 150);
  let d = 0.1 + 0.9 * step(0.36, 0.6, gully) * (0.62 + 0.38 * fbm(x / 110, y / 70));
  if (t < 0.1) d *= 0.4;
  if (t > 0.78) d = Math.max(d, 0.92 * step(0.38, 0.62, noise(x / 64, 5.5)) * step(0.78, 0.96, t));
  if (x < 1440) d = Math.max(d, 0.9 * step(0.08, 0.45, t));
  if (x > 1840) d *= 0.5; // behind the village: leave paper for the walls to read against
  return d;
}, land);
land.flush();

// The skyline and the waterline, drawn in broken strokes.
{
  let x = X0;
  while (x < 1800) {
    const len = rr(60, 150), pts = [];
    for (let q = x; q <= Math.min(1800, x + len); q += 12) pts.push([q, ridge(q)]);
    if (pts.length > 1) pen(pts, { wob: 0.9 });
    x += len + rr(8, 26);
  }
  x = X0 - 6;
  while (x < 1930) {
    const len = rr(40, 120), pts = [];
    for (let q = x; q <= x + len; q += 12) pts.push([q, base(q) + 1.5]);
    pen(pts, { wob: 0.7, width: 2 });
    x += len + rr(14, 60);
  }
}

// Rocks off the point.
for (const [cx, cy, rx, ry] of [[1264, 974, 36, 13], [1197, 986, 19, 7], [1300, 981, 12, 5]]) {
  const st = stippler();
  stippleRegion(cx - rx, cy - ry, cx + rx, cy + ry * 0.6, 4.2, (x, y) => {
    const e = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2;
    return e > 1 ? 0 : 0.45 + 0.5 * step(-0.6, 0.6, (y - cy) / ry);
  }, st);
  st.flush();
  const arc = [];
  for (let a = Math.PI * 1.08; a <= Math.PI * 1.92; a += 0.22) arc.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]);
  pen(arc, { wob: 0.6, width: 2 });
}

/* ---------------------------------------------------------------- the lighthouse */
const LH = { x: 2078, foot: ridge(2078) + 12, height: 376, half: 36, topHalf: 22 };
const lamp = { x: LH.x, y: 0 };
const windows = []; // { x, y, w, h } of openings that can be lit
function lighthouse() {
  const { x, foot, height, half, topHalf } = LH;
  const top = foot - height;
  const halfAt = (y) => topHalf + (half - topHalf) * ((y - top) / height);
  knock([[x - half - 2, foot + 4], [x - topHalf - 1, top], [x + topHalf + 1, top], [x + half + 2, foot + 4]]);
  // Two dark bands, laid in with close stipple; the lit side stays open.
  for (const [a, b] of [[0.16, 0.36], [0.6, 0.8]]) {
    const ya = top + height * a, yb = top + height * b, st = stippler();
    stippleRegion(x - half, ya, x + half, yb, 4, (px, py) => (Math.abs(px - x) < halfAt(py) - 2 ? 0.5 + 0.45 * step(-0.2, 0.9, (px - x) / halfAt(py)) : 0), st);
    st.flush();
    pen([[x - halfAt(ya), ya], [x + halfAt(ya), ya]], { wob: 0.5, width: 2 });
    pen([[x - halfAt(yb), yb], [x + halfAt(yb), yb]], { wob: 0.5, width: 2 });
  }
  // Shade down the right side.
  const shade = stippler();
  stippleRegion(x, top, x + half, foot, 5, (px, py) => (px - x < halfAt(py) - 2 ? 0.75 * step(0.35, 1, (px - x) / halfAt(py)) : 0), shade);
  shade.flush();
  pen([[x - half, foot + 2], [x - topHalf, top]], { wob: 0.8 });
  pen([[x + half, foot + 2], [x + topHalf, top]], { wob: 0.8 });
  // Gallery, railing, lantern, cap.
  const gy = top, gh = 11, gHalf = topHalf + 13;
  knock([[x - gHalf, gy - gh], [x + gHalf, gy - gh], [x + gHalf, gy], [x - gHalf, gy]]);
  edge(x - gHalf, gy, x + gHalf, gy);
  edge(x - gHalf, gy - gh, x + gHalf, gy - gh);
  for (let rx = -gHalf; rx <= gHalf; rx += 6.5) pen([[x + rx, gy - gh], [x + rx, gy - gh - 15]], { wob: 0.2, width: 1.6 });
  pen([[x - gHalf, gy - gh - 15], [x + gHalf, gy - gh - 15]], { wob: 0.4, width: 1.8 });
  const lh = 44, lHalf = 17, ly = gy - gh;
  knock([[x - lHalf, ly - lh], [x + lHalf, ly - lh], [x + lHalf, ly], [x - lHalf, ly]]);
  edge(x - lHalf, ly, x - lHalf, ly - lh);
  edge(x + lHalf, ly, x + lHalf, ly - lh);
  for (const px of [-6, 6]) pen([[x + px, ly], [x + px, ly - lh]], { wob: 0.2, width: 1.5 });
  pen([[x - lHalf, ly - lh * 0.5], [x + lHalf, ly - lh * 0.5]], { wob: 0.3, width: 1.5 });
  lamp.y = ly - lh * 0.5;
  const cap = [];
  for (let a = Math.PI; a <= Math.PI * 2 + 0.01; a += Math.PI / 9) cap.push([x + Math.cos(a) * (lHalf + 5), ly - lh + Math.sin(a) * 19]);
  knock([...cap, [x + lHalf + 5, ly - lh], [x - lHalf - 5, ly - lh]]);
  pen(cap, { wob: 0.4 });
  edge(x - lHalf - 6, ly - lh, x + lHalf + 6, ly - lh);
  pen([[x, ly - lh - 19], [x, ly - lh - 40]], { wob: 0.2, width: 1.8 });
  out.push(`<circle cx="${x}" cy="${f1(ly - lh - 24)}" r="3.2" fill="#fff" stroke="none"/>`);
  // Door and slit windows.
  const door = [[x - 9, foot + 2], [x - 9, foot - 22], [x - 4, foot - 29], [x + 4, foot - 29], [x + 9, foot - 22], [x + 9, foot + 2]];
  fillInk(door);
  for (const [t, off] of [[0.3, -5], [0.52, 6], [0.72, -4]]) {
    const wy = top + height * t, r = { x: x + off - 4, y: wy - 8, w: 8, h: 15 };
    fillInk([[r.x, r.y], [r.x + r.w, r.y], [r.x + r.w, r.y + r.h], [r.x, r.y + r.h]]);
    windows.push({ ...r, tower: true });
  }
  // The keeper's house, low beside the tower.
  const kx = x - half - 112, ky = foot + 6, kw = 92, kh = 44;
  knock([[kx, ky], [kx, ky - kh], [kx + kw / 2, ky - kh - 26], [kx + kw, ky - kh], [kx + kw, ky]]);
  edge(kx, ky, kx, ky - kh);
  edge(kx + kw, ky, kx + kw, ky - kh);
  edge(kx, ky - kh, kx + kw / 2, ky - kh - 26);
  edge(kx + kw / 2, ky - kh - 26, kx + kw, ky - kh);
  edge(kx, ky - kh, kx + kw, ky - kh, { width: 1.8 });
  for (const wx of [16, 58]) {
    const r = { x: kx + wx, y: ky - 32, w: 12, h: 14 };
    fillInk([[r.x, r.y], [r.x + r.w, r.y], [r.x + r.w, r.y + r.h], [r.x, r.y + r.h]]);
    windows.push(r);
  }
  fillInk([[kx + 36, ky], [kx + 36, ky - 26], [kx + 49, ky - 26], [kx + 49, ky]]);
}

/* ---------------------------------------------------------------- the village */
function house(x, y, w, h) {
  const depth = rr(12, 26), ox = depth * 0.92, oy = depth * 0.56;
  const front = [[x, y - h], [x + w, y - h], [x + w, y], [x, y]];
  const roof = [[x, y - h], [x - ox, y - h - oy], [x + w - ox, y - h - oy], [x + w, y - h]];
  const side = [[x, y - h], [x - ox, y - h - oy], [x - ox, y - oy * 0.4], [x, y]];
  knock([[x - ox, y - h - oy], [x + w - ox, y - h - oy], [x + w, y - h], [x + w, y], [x, y], [x - ox, y - oy * 0.4]]);
  // The side away from the sun is laid in with stipple.
  const st = stippler();
  stippleRegion(x - ox, y - h - oy, x, y, 4.1, (px, py) => (inside(px, py, side) ? 0.72 : 0), st);
  st.flush();
  edge(x, y - h, x + w, y - h);
  edge(x + w, y - h, x + w, y);
  edge(x, y - h, x, y);
  if (R() < 0.75) edge(x, y, x + w, y, { width: 1.9 });
  edge(x, y - h, x - ox, y - h - oy);
  edge(x - ox, y - h - oy, x + w - ox, y - h - oy);
  edge(x + w - ox, y - h - oy, x + w, y - h);
  edge(x - ox, y - h - oy, x - ox, y - oy * 0.4, { width: 1.9 });
  void roof;
  void front;
  // A dome or an upper room on some roofs.
  const top = R();
  if (top < 0.24 && w > 74) {
    const cx = x + w * 0.5 - ox * 0.5, cy = y - h - oy * 0.5, r = w * 0.2, arc = [];
    for (let a = Math.PI; a <= Math.PI * 2 + 0.01; a += Math.PI / 10) arc.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.95]);
    knock([...arc]);
    pen(arc, { wob: 0.4 });
  } else if (top < 0.44 && w > 86) {
    const uw = w * rr(0.4, 0.55), uh = rr(26, 38), ux = x + rr(4, w - uw - 8), uy = y - h - oy * 0.25;
    knock([[ux, uy - uh], [ux + uw, uy - uh], [ux + uw, uy], [ux, uy]]);
    edge(ux, uy - uh, ux + uw, uy - uh);
    edge(ux, uy - uh, ux, uy);
    edge(ux + uw, uy - uh, ux + uw, uy);
    if (R() < 0.7) {
      const r = { x: ux + uw * 0.5 - 5, y: uy - uh * 0.7, w: 10, h: 12 };
      fillInk([[r.x, r.y], [r.x + r.w, r.y], [r.x + r.w, r.y + r.h], [r.x, r.y + r.h]]);
      windows.push(r);
    }
  }
  // Openings: a door, and one to three small windows.
  let used = [];
  if (R() < 0.62) {
    const dw = rr(10, 14), dh = Math.min(h - 12, rr(22, 30)), dx = x + rr(8, w - dw - 8);
    if (R() < 0.4) {
      const arc = [[dx, y - 1], [dx, y - dh + dw / 2]];
      for (let a = Math.PI; a <= Math.PI * 2 + 0.01; a += Math.PI / 6) arc.push([dx + dw / 2 + (Math.cos(a) * dw) / 2, y - dh + dw / 2 + (Math.sin(a) * dw) / 2]);
      arc.push([dx + dw, y - 1]);
      fillInk(arc);
    } else fillInk([[dx, y - 1], [dx, y - dh], [dx + dw, y - dh], [dx + dw, y - 1]]);
    used.push([dx - 6, dx + dw + 6]);
  }
  const n = w > 100 ? 1 + Math.floor(R() * 3) : Math.floor(R() * 2.4);
  for (let i = 0; i < n; i++) {
    const ww = rr(6, 9), wh = rr(9, 12), wx = x + rr(8, w - ww - 8), wy = y - h * rr(0.56, 0.74);
    if (used.some(([a, b]) => wx + ww > a && wx < b)) continue;
    used.push([wx - 7, wx + ww + 7]);
    if (R() < 0.8) {
      fillInk([[wx, wy], [wx + ww, wy], [wx + ww, wy + wh], [wx, wy + wh]]);
      windows.push({ x: wx, y: wy, w: ww, h: wh });
    } else {
      edge(wx, wy, wx + ww, wy, { width: 1.6 });
      edge(wx + ww, wy, wx + ww, wy + wh, { width: 1.6 });
      edge(wx, wy + wh, wx + ww, wy + wh, { width: 1.6 });
      edge(wx, wy, wx, wy + wh, { width: 1.6 });
    }
  }
}
function row(r) {
  const f = 0.08 + r * 0.17;
  let x = 1770 + r * 44 + rr(-14, 24);
  while (x < W + 40) {
    const w = R() < 0.2 ? rr(120, 168) : rr(54, 116), h = rr(42, 96);
    const mid = x + w / 2, b = base(mid), rg = ridge(mid);
    const y = b + (rg - b) * f + rr(-14, 14);
    const clearOfTower = r < 4 || mid < LH.x - 190 || mid > LH.x + 90;
    if (b - rg > 150 && clearOfTower && R() > 0.13) house(x, y, w, h);
    x += w + rr(-10, 30);
  }
}
row(5);
lighthouse();
for (let r = 4; r >= 0; r--) row(r);

/* ---------------------------------------------------------------- the shore */
// Two curves: the beach leaves the village, swings out, and runs off the bottom of the page.
const bez = (p, t) => {
  const u = 1 - t;
  return [0, 1].map((i) => u * u * u * p[0][i] + 3 * u * u * t * p[1][i] + 3 * u * t * t * p[2][i] + t * t * t * p[3][i]);
};
const dbez = (p, t) => {
  const u = 1 - t;
  return [0, 1].map((i) => 3 * u * u * (p[1][i] - p[0][i]) + 6 * u * t * (p[2][i] - p[1][i]) + 3 * t * t * (p[3][i] - p[2][i]));
};
const SHORE = [
  [[1968, 1050], [1730, 1086], [1400, 1170], [1560, 1292]],
  [[1560, 1292], [1700, 1392], [2060, 1404], [2440, 1492]],
];
{
  const st = stippler();
  SHORE.forEach((p, seg) => {
    for (let i = 0; i < 2600; i++) {
      const t = R(), [x, y] = bez(p, t), [dx, dy] = dbez(p, t), len = Math.hypot(dx, dy) || 1;
      const nx = dy / len, ny = -dx / len; // toward the land
      const along = seg + t, patch = 0.3 + 0.7 * step(0.3, 0.7, noise(along * 5.2, 8.8));
      if (R() > patch) continue;
      const far = R() < 0.14 ? Math.abs(gauss()) * 150 : Math.abs(gauss()) * 46;
      st.dot(x + nx * far + rr(-2, 2), y + ny * far + rr(-2, 2));
    }
    // The wet edge: short dark stretches right on the waterline.
    for (let k = 0; k < 5; k++) {
      const t0 = rr(0.04, 0.8), span = rr(0.07, 0.17);
      for (let i = 0; i < 380; i++) {
        const t = t0 + span * (0.5 + gauss() * 0.22), [x, y] = bez(p, t), [dx, dy] = dbez(p, t), len = Math.hypot(dx, dy) || 1;
        const far = Math.abs(gauss()) * 13;
        st.dot(x + (dy / len) * far, y + (-dx / len) * far);
      }
    }
  });
  st.flush();
}
// A few ripples on the open water.
for (const [x, y] of [[1150, 1012], [1236, 1040], [1380, 1066], [1010, 990], [1290, 1150], [1460, 1338], [1338, 1244], [1100, 1100]]) {
  const len = rr(16, 44);
  pen([[x, y], [x + len * 0.5, y + rr(-1.5, 1.5)], [x + len, y]], { wob: 0.9, width: 1.8 });
}

/* ---------------------------------------------------------------- write */
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
<defs><mask id="m" maskUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="#000"/>
<g fill="none" stroke="#fff" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
${out.join("\n")}
</g></mask></defs>
<rect width="${W}" height="${H}" fill="#000" mask="url(#m)"/>
</svg>
`;
writeFileSync(new URL("../../public/art/coast.svg", import.meta.url), svg);

// Light a share of the windows; the rest stay dark so the village is not a grid of lamps.
const lit = windows.filter((w, i) => w.tower || hash(i, 3) < 0.46).map((w) => `  { x: ${f1(w.x)}, y: ${f1(w.y)}, w: ${f1(w.w)}, h: ${f1(w.h)} },`);
writeFileSync(
  new URL("../../src/components/art/coast-data.ts", import.meta.url),
  `// Written by scripts/art/draw-coast.mjs. Do not edit by hand; run the script again.
export const COAST = { width: ${W}, height: ${H}, lamp: { x: ${f1(lamp.x)}, y: ${f1(lamp.y)} } } as const;

/** Openings that light up at night, in the drawing's own pixels. */
export const COAST_WINDOWS: readonly { x: number; y: number; w: number; h: number }[] = [
${lit.join("\n")}
];
`,
);
console.log(`coast.svg ${(svg.length / 1024).toFixed(0)} KB, ${windows.length} windows, ${lit.length} lit, lamp ${f1(lamp.x)},${f1(lamp.y)}`);
