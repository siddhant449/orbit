/**
 * Pure rules for the sign-in / sign-up artwork (ruling A19): a ship at anchor on a moving sea, printed in dots. The
 * picture is two tones only, ink or paper; every shade is made by how many cells of a 4x4 block carry ink (ordered
 * dither), the register the earlier dithered planet was drawn in. Kept free of React and the canvas so the rules
 * unit-test in node; dither-canvas.tsx paints them.
 *
 * The sea is not a pattern of stripes. It is a flat plane of water seen from a quay, a little above it:
 *  - Perspective. A row `p` cells under the far edge of the sea is water at a distance of `focal / p`, so a wave
 *    of one length covers `length * p * p / focal` rows: fine dashes far away, broad shapes near the viewer.
 *  - Waves. The surface is the sum of several trains of waves of different lengths, each from its own direction
 *    and each at the speed its length gives it on deep water (a wave four times as long travels twice as fast).
 *    A train whose waves would be finer than a dot is left out of that row, so far water does not shimmer.
 *  - Light. Water at a grazing angle mirrors the sky, which is the paper: far water is pale. Ink goes where the
 *    face of a wave is tilted toward the viewer, who then looks into the water and not at the sky in it; near
 *    water, seen more steeply, carries more ink.
 *  - The ship. The far edge of the sea is above the ship's waterline, at about the height of its deck, so there is
 *    water behind the hull, which hides it. The water laps along the hull by a cell, and the ship rides the swell,
 *    rising, falling and pitching a little. Under it each facet of the water mirrors the ship at a height set by
 *    its own slope, and a facet turned away mirrors the sky: the reflection is longer than the ship and broken
 *    into slivers, more so toward the viewer, where water seen steeply mirrors little.
 */

/** Scene seconds per second. The sea is shown at half its natural pace: calm water. 0 stops the picture. */
export const DITHER_SPEED = 0.5;

/**
 * How many CSS pixels square one dot of the picture is on a sheet of `width` x `height` CSS pixels: two, and more on
 * a very large sheet, so the picture keeps its grain and the sea costs about the same to draw on any screen.
 */
export function cellSize(width: number, height: number): number {
  return Math.max(2, Math.round(Math.sqrt((width * height) / 190_000)));
}

/**
 * The ship's picture (public/art/auth-ship.webp, made by scripts/art/make-plates.py from Henri Guérard's The Basin at
 * Dieppe): its alpha is how much ink each point carries. `aspect` is its width over its height.
 */
export const SHIP = { src: "/art/auth-ship.webp", aspect: 960 / 681 } as const;

/** The ship's lamps, as fractions of its picture: gaps in the hull's ink, lit in amber at night. */
export const LAMPS: readonly (readonly [number, number])[] = [
  [0.449, 0.882],
  [0.536, 0.884],
  [0.615, 0.842],
  [0.712, 0.885],
];

/**
 * The ship as the scene reads it: its picture at some size, as a table of how much ink each point carries (rows of
 * `width`), and for each column the rows its hull runs between (`top` is under `foot` where there is none). The
 * hull hides the water behind it even where it carries no ink (a lamp).
 */
export type Ship = { width: number; height: number; ink: Float32Array; top: Int16Array; foot: Int16Array };

/** No ship: what the scene is drawn with while the picture is still loading. */
export const NO_SHIP: Ship = { width: 1, height: 1, ink: new Float32Array(1), top: new Int16Array([1]), foot: new Int16Array([-1]) };

/** Where the deck is on the ship's picture, as a fraction of its height: the far edge of the sea passes behind it. */
const DECK = 0.815;

/**
 * Reads the ship from its picture drawn `width` x `height` (`rgba` as a canvas gives it): the ink is the picture's
 * alpha, and the hull is, in each column, from the first to the last heavily inked cell under the deck. A lamp is
 * a gap in the hull's ink and still part of it; a column with only a grain or two there has no hull.
 */
export function readShip(rgba: Uint8ClampedArray, width: number, height: number): Ship {
  const ink = new Float32Array(width * height);
  for (let i = 0; i < ink.length; i++) ink[i] = rgba[i * 4 + 3]! / 255;
  const top = new Int16Array(width).fill(height);
  const foot = new Int16Array(width).fill(-1);
  for (let column = 0; column < width; column++) {
    let n = 0;
    for (let row = Math.floor(height * (DECK - 0.045)); row < height; row++)
      if (ink[row * width + column]! > 0.5) {
        if (n++ === 0) top[column] = row;
        foot[column] = row;
      }
    if (n < 3) [top[column], foot[column]] = [height, -1];
  }
  return { width, height, ink, top, foot };
}

export type DitherColors = { back: string; ink: string; lamp: string | null };

/** One ink on the theme's paper, as everywhere in the product (tokens: --ground, --accent, --lamp). Unknown → dark. */
export function ditherColors(resolvedTheme: string | undefined): DitherColors {
  return resolvedTheme === "light" ? { back: "#EEE7D5", ink: "#2B3FA0", lamp: null } : { back: "#0C0A14", ink: "#B3A2FF", lamp: "#FFC46B" };
}

/** Speed 0 stops the animation loop entirely; used under reduced motion and while the tab is hidden. */
export function ditherSpeed({ reducedMotion, hidden }: { reducedMotion: boolean; hidden: boolean }): number {
  return reducedMotion || hidden ? 0 : DITHER_SPEED;
}

/** The theme the toggle switches to; before hydration the page paints dark, so the toggle offers light. */
export function nextTheme(resolvedTheme: string | undefined): "light" | "dark" {
  return resolvedTheme === "light" ? "dark" : "light";
}

const BAYER_4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

/** Whether the cell at (x, y) carries ink for a tone between 0 (paper) and 1 (ink). */
export function inked(tone: number, x: number, y: number): boolean {
  return tone > (BAYER_4[(y & 3) * 4 + (x & 3)]! + 0.5) / 16;
}

export type Scene = {
  /** The sheet, in cells. */
  width: number;
  height: number;
  /** The first row of water: the far edge of the sea. */
  horizon: number;
  /** The row where the hull meets the water. It is below the horizon: there is water behind the ship. */
  waterline: number;
  /** The frame the ship's picture is drawn in. Its foot is a few cells under the waterline: the hull sits in the water. */
  ship: { x: number; y: number; width: number; height: number };
};

/**
 * Where things stand on a sheet of `width` x `height` cells. A sheet that carries the headline (beside the form on
 * a wide screen) keeps its top clear for it; a band without one (above the form on a phone) gives the ship its
 * whole height.
 */
export function layout(width: number, height: number, shipAspect: number, headline: boolean): Scene {
  const waterline = Math.round(height * (headline ? 0.705 : 0.76));
  const top = height * (headline ? 0.29 : 0.05);
  const shipHeight = Math.max(1, Math.round(Math.min(waterline + 3 - top, (width * (headline ? 0.7 : 0.6)) / shipAspect)));
  const shipWidth = Math.max(1, Math.round(shipHeight * shipAspect));
  const y = waterline + 3 - shipHeight;
  return {
    width,
    height,
    horizon: Math.min(waterline - 1, y + Math.round(shipHeight * DECK)),
    waterline,
    ship: { x: Math.round(width * (headline ? 0.52 : 0.5) - shipWidth / 2), y, width: shipWidth, height: shipHeight },
  };
}

// A table of sines: the sea asks for several per cell, per frame.
const STEPS = 4096;
const MASK = STEPS - 1;
const SINES = new Float32Array(STEPS);
for (let i = 0; i < STEPS; i++) SINES[i] = Math.sin((i / STEPS) * Math.PI * 2);
const PER_RADIAN = STEPS / (Math.PI * 2);
/** A whole turn as a 32-bit count, and how far to shift such a count down to a place in the table of sines. */
const WHOLE_TURN = 2 ** 32;
const TURN_BITS = 32 - Math.log2(STEPS);
const sin = (a: number) => SINES[Math.floor(a * PER_RADIAN) & MASK]!;

const smooth = (a: number, b: number, value: number) => {
  const t = value <= a ? 0 : value >= b ? 1 : (value - a) / (b - a);
  return t * t * (3 - 2 * t);
};

/**
 * Lengths are in eye heights: the viewer's eye is about four metres above the water, as on a quay. Gravity in the
 * same measure, per second squared.
 */
const GRAVITY = 2.45;

/** How fast a wave of a given length travels on deep water, in eye heights a second. */
export function waveSpeed(length: number): number {
  return Math.sqrt((GRAVITY * length) / (Math.PI * 2));
}

/**
 * The trains of waves, longest first: length, the direction each comes from (degrees; 90 is straight toward the
 * viewer), the steepest slope it reaches, and where in its cycle it starts.
 */
const WAVES: readonly (readonly [number, number, number, number])[] = [
  [3.0, 90, 0.05, 0.0],
  [2.0, 71, 0.06, 1.7],
  [1.3, 111, 0.08, 4.1],
  [0.85, 79, 0.09, 2.6],
  [0.55, 121, 0.09, 5.3],
  [0.36, 60, 0.08, 0.9],
  [0.23, 103, 0.075, 3.4],
  [0.15, 131, 0.065, 4.8],
  [0.095, 82, 0.055, 2.0],
];
const N = WAVES.length;
/** How fast each train's cycle turns, in radians a second. */
const TURN = WAVES.map(([length]) => (Math.PI * 2 * waveSpeed(length)) / length);

/**
 * The sea of one scene. A picture is asked for cell by cell, row after row, a few times a second, so everything
 * that is the same along a row, or for a whole frame, is worked out once and kept here.
 */
type Sea = {
  scene: Scene;
  /**
   * Fixed for the scene, by row of water and by train: how far through its cycle the row's distance puts the
   * train, how fast the cycle turns from cell to cell along the row, and how much the train tilts the water toward
   * the viewer and sideways there (nothing, once its waves are finer than a dot; `count` trains are left).
   */
  count: Uint8Array;
  depth: Float64Array;
  along: Float64Array;
  toward: Float32Array;
  across: Float32Array;
  /**
   * Fixed for the scene, by row of water: the tilt its nearness counts as, how much ink it can carry, how well it
   * mirrors, and how far up or down the ship a slope throws the eye.
   */
  lift: Float32Array;
  gain: Float32Array;
  well: Float32Array;
  bend: Float32Array;
  /** How near a lamp a point of the ship's picture must be to show it, and to show its light on the water. */
  lamp: { coreU: number; coreV: number; reachU: number; reachV: number; nearU: number; nearV: number; foot: number };
  /** The moment last asked about: how the ship rides, and where the water stands along the hull. */
  time: number;
  heave: number;
  pitch: number;
  laps: Int8Array;
  /** The row last asked about, and when: the water's slope at each of its cells, toward the viewer and sideways. */
  row: number;
  rowTime: number;
  rowToward: Float32Array;
  rowAcross: Float32Array;
};
let sea: Sea | null = null;

function seaOf(scene: Scene): Sea {
  if (sea && sea.scene === scene) return sea;
  const { width, height, horizon, waterline, ship } = scene;
  const rows = Math.max(1, height - horizon);
  // The focal length goes with the depth of water on the sheet: the nearest water drawn is always about three eye
  // heights away, so a small sheet shows the same sea, smaller, and loses only the waves too fine for its dots.
  const focal = 3.26 * rows;
  const shipAt = waterline - horizon;
  const cell = 0.6;
  const reach = Math.max(cell, ship.width * 0.0085);
  const made: Sea = {
    scene,
    count: new Uint8Array(rows),
    depth: new Float64Array(rows * N),
    along: new Float64Array(rows * N),
    toward: new Float32Array(rows * N),
    across: new Float32Array(rows * N),
    lift: new Float32Array(rows),
    gain: new Float32Array(rows),
    well: new Float32Array(rows),
    bend: new Float32Array(rows),
    lamp: {
      coreU: cell / ship.width,
      coreV: cell / ship.height,
      reachU: reach / ship.width,
      reachV: reach / ship.height,
      nearU: Math.max(1, ship.width * 0.0065) / ship.width,
      nearV: Math.max(1.2, ship.height * 0.017) / ship.height,
      foot: waterline + Math.round((height - waterline) * 0.75),
    },
    time: NaN,
    heave: 0,
    pitch: 0,
    laps: new Int8Array(width),
    row: -1,
    rowTime: NaN,
    rowToward: new Float32Array(width),
    rowAcross: new Float32Array(width),
  };
  for (let r = 0; r < rows; r++) {
    const p = r + 0.5;
    const near = p / rows;
    // Near water is seen more steeply, which counts as a tilt of its own, and carries more ink.
    made.lift[r] = 0.061 * near;
    made.gain[r] = 0.56 + 0.16 * near;
    // Water seen steeply mirrors little: the reflection is gone before the foot of the sheet.
    made.well[r] = 0.95 - (p - shipAt) / Math.max(1, rows - shipAt);
    // The further the water is from the ship, the further up or down it a slope of the same steepness throws the eye.
    made.bend[r] = ship.height * (0.038 + 0.81 * (1 - shipAt / p));
    for (let i = 0; i < N; i++) {
      const [length, degrees, slope] = WAVES[i]!;
      const seen = smooth(1.2, 3.6, (length * p * p) / focal);
      if (seen <= 0) break;
      const k = (Math.PI * 2) / length;
      const from = (degrees * Math.PI) / 180;
      made.depth[r * N + i] = (k * Math.sin(from) * focal) / p;
      made.along[r * N + i] = (k * Math.cos(from)) / p;
      made.toward[r * N + i] = slope * Math.sin(from) * seen;
      made.across[r * N + i] = slope * Math.cos(from) * seen;
      made.count[r] = i + 1;
    }
  }
  sea = made;
  return made;
}

/** The sea of `scene` at time `t`: the ship's pose and the water's line along the hull are worked out once a frame. */
function seaAt(t: number, scene: Scene): Sea {
  const s = seaOf(scene);
  if (s.time === t) return s;
  s.time = t;
  s.heave = Math.round(heave(t) * HEAVE_STEPS) / HEAVE_STEPS;
  s.pitch = Math.round(pitch(t) * PITCH_STEPS) / PITCH_STEPS;
  for (let x = 0; x < scene.width; x++) s.laps[x] = lap(x, t);
  return s;
}

/** Works out the slope of the water along the whole of row `y`, once for the row. */
function slopes(y: number, s: Sea): void {
  if (s.row === y && s.rowTime === s.time) return;
  s.row = y;
  s.rowTime = s.time;
  const { rowToward, rowAcross } = s;
  const width = s.scene.width;
  rowToward.fill(0);
  rowAcross.fill(0);
  const r = y - s.scene.horizon;
  for (let i = 0, n = s.count[r] ?? 0; i < n; i++) {
    const at = r * N + i;
    const toward = s.toward[at]!;
    const across = s.across[at]!;
    // The train's cycle at the row's first cell and its turn from cell to cell, as fractions of a whole turn held in
    // 32 bits, so that going round is the integer's own overflow (a quarter turn on: a cosine).
    const first = (s.depth[at]! + TURN[i]! * s.time + WAVES[i]![3] - (s.along[at]! * width) / 2) / (Math.PI * 2) + 0.25;
    const step = (s.along[at]! / (Math.PI * 2)) * WHOLE_TURN;
    let turn = ((first - Math.floor(first)) * WHOLE_TURN) | 0;
    const each = (step - Math.floor(step / WHOLE_TURN) * WHOLE_TURN) | 0;
    for (let x = 0; x < width; x++) {
      const c = SINES[turn >>> TURN_BITS]!;
      rowToward[x]! += toward * c;
      rowAcross[x]! += across * c;
      turn = (turn + each) | 0;
    }
  }
}

/**
 * The sea alone at a water cell, at time `t` in seconds: `x` a column of the sheet, `y` a row at or under the
 * horizon. Ink goes where the face of the water is tilted toward the viewer.
 */
export function waveTone(x: number, y: number, t: number, scene: Scene): number {
  const s = seaAt(t, scene);
  slopes(y, s);
  const r = y - scene.horizon;
  return smooth(0.045, 0.16, s.lift[r]! + s.rowToward[x]!) * s.gain[r]!;
}

/** How far the ship is lifted by the swell, in cells (up is negative on the sheet, so this is added to a row). */
export function heave(t: number): number {
  return 1.1 * sin((t * Math.PI * 2) / 3.1);
}

/** How far the ship pitches, in radians: bow down, then stern down. */
export function pitch(t: number): number {
  return 0.011 * sin((t * Math.PI * 2) / 3.7 + 1.2);
}

/** How far, in whole cells, the water stands above or below the waterline at column `x` of the hull. */
export function lap(x: number, t: number): number {
  return Math.round(0.8 * sin(x * 0.19 + 2.1 * t) + 0.55 * sin(x * 0.071 - 1.3 * t));
}

/**
 * The ship moves in small steps (a quarter of a cell up or down, a ninth of a degree of pitch) and holds each for a
 * few frames: a printed picture has no finer movement to show, and a ship that has not moved need not be redrawn.
 */
const HEAVE_STEPS = 4;
const PITCH_STEPS = 500;

/** A number for how the ship stands at time `t`: while it is the same, so is the ship's picture above the sea. */
export function pose(t: number): number {
  return Math.round(heave(t) * HEAVE_STEPS) * 1000 + Math.round(pitch(t) * PITCH_STEPS);
}

// The point of the ship's picture last asked about: its column and row in the ship's table. (Whole numbers only are
// kept between calls: a fraction kept here would be set aside in memory anew for every cell.)
let column = 0;
let row = 0;

/**
 * Which point of the ship's picture stands at (x, y) of the sheet, as the ship rides the swell: its place in the
 * ship's table of ink, or -1 when the point is outside the picture.
 */
function aboard(x: number, y: number, s: Sea, ship: Ship): number {
  const f = s.scene.ship;
  const u = (x + (y - s.scene.waterline) * s.pitch - f.x) / f.width;
  const v = (y - (x - (f.x + f.width / 2)) * s.pitch - s.heave - f.y) / f.height;
  if (u < 0 || u >= 1 || v < 0 || v >= 1) return -1;
  column = (u * ship.width) | 0;
  row = (v * ship.height) | 0;
  return row * ship.width + column;
}

// Whether the cell last asked about shows one of the ship's lamps: the lamp itself, where it hangs in the hull, or
// its light on the water.
let lit = false;

/** Whether the point of the ship's picture last asked about is within `du` and `dv` (fractions of it) of a lamp. */
function byLamp(du: number, dv: number, ship: Ship): boolean {
  const u = (column + 0.5) / ship.width;
  const v = (row + 0.5) / ship.height;
  for (let i = 0; i < LAMPS.length; i++) if (Math.abs(u - LAMPS[i]![0]) <= du && Math.abs(v - LAMPS[i]![1]) <= dv) return true;
  return false;
}

/**
 * The tone of the whole picture at cell (x, y) of the sheet and time `t`. Above the far edge of the sea there is
 * only the ship. Between that edge and the line where the water meets the hull there is the sea, with the hull
 * hiding what is behind it. Under that line, the sea and the ship mirrored in it.
 */
export function sceneTone(x: number, y: number, t: number, scene: Scene, ship: Ship): number {
  const s = seaAt(t, scene);
  lit = false;
  if (y < scene.horizon) {
    const at = aboard(x, y, s, ship);
    return at < 0 ? 0 : ship.ink[at]!;
  }
  slopes(y, s);
  const r = y - scene.horizon;
  const toward = s.rowToward[x]!;
  const water = smooth(0.045, 0.16, s.lift[r]! + toward) * s.gain[r]!;
  const level = scene.waterline + s.laps[x]!;
  if (y <= level) {
    const at = aboard(x, y, s, ship);
    if (at < 0) return water;
    const ink = ship.ink[at]!;
    if (row < ship.top[column]! || row > ship.foot[column]!) return ink > water ? ink : water;
    // The hull hides the water behind it; where the two meet, a line of bare paper.
    if (y === level) return 0;
    // A lamp is a gap the etcher left in the hull's ink; on a small ship, where the gap is lost, its own cell.
    lit = row > ship.height * 0.8 && (byLamp(s.lamp.coreU, s.lamp.coreV, ship) || (ink < 0.3 && byLamp(s.lamp.reachU, s.lamp.reachV, ship)));
    return ink;
  }
  // Each facet of the water mirrors the ship at a height set by its own slope; one turned away mirrors the sky.
  const well = s.well[r]! * smooth(-0.11, 0, toward);
  if (well <= 0) return water;
  const bend = s.bend[r]!;
  const seenY = level - (y - level) * 0.92 - bend * toward;
  if (seenY >= level) return water;
  const at = aboard(x + bend * s.rowAcross[x]! * 1.6, seenY, s, ship);
  if (at < 0) return water;
  // Every facet that mirrors a lamp shows its light, which the ripples make a long broken column under the lamp.
  lit = row > ship.height * 0.8 && y < s.lamp.foot && byLamp(s.lamp.nearU, s.lamp.nearV, ship);
  const reflection = ship.ink[at]! * well;
  return reflection > water ? reflection : water;
}

/** How a cell is printed: bare paper, ink, or the amber of a lamp. */
export const PAPER = 0;
export const INK = 1;
export const LAMP = 2;

/**
 * Prints row `y` of the picture at time `t`, from column `from` up to (not including) `to`: one mark for each cell,
 * written into `out` at its column. At night the lamps, and their light on the water, are amber; by day a lamp is
 * only the gap the etcher left in the hull's ink. The page draws the picture with this, a row at a time.
 */
export function printRow(y: number, from: number, to: number, t: number, scene: Scene, ship: Ship, night: boolean, out: Uint8Array): void {
  for (let x = from; x < to; x++) {
    const tone = sceneTone(x, y, t, scene, ship);
    out[x] = night && lit ? LAMP : inked(tone, x, y) ? INK : PAPER;
  }
}
