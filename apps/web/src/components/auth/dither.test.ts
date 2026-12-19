import { describe, expect, it } from "vitest";
import { DITHER_SPEED, INK, LAMP, LAMPS, NO_SHIP, PAPER, SHIP, cellSize, ditherColors, ditherSpeed, heave, inked, lap, layout, nextTheme, pitch, pose, printRow, readShip, sceneTone, waveSpeed, waveTone, type Scene, type Ship } from "./dither";

/**
 * A stand-in for the ship's picture, made from two rules over fractions of the picture (how much ink a point
 * carries, and whether the hull is there), at the size the ship is drawn on the sheet `s`.
 */
function shipOf(s: Scene, ink: (u: number, v: number) => number, hull: (u: number, v: number) => boolean): Ship {
  const [w, h] = [s.ship.width, s.ship.height];
  const made: Ship = { width: w, height: h, ink: new Float32Array(w * h), top: new Int16Array(w).fill(h), foot: new Int16Array(w).fill(-1) };
  for (let r = 0; r < h; r++)
    for (let c = 0; c < w; c++) {
      const [u, v] = [(c + 0.5) / w, (r + 0.5) / h];
      made.ink[r * w + c] = ink(u, v);
      if (!hull(u, v)) continue;
      if (made.top[c] === h) made.top[c] = r;
      made.foot[c] = r;
    }
  return made;
}

describe("sign-in art colours: one ink on the theme's paper", () => {
  it("light: ink blue on beige paper; the ship's lamps are gaps where the paper shows", () => {
    expect(ditherColors("light")).toEqual({ back: "#EEE7D5", ink: "#2B3FA0", lamp: null });
  });

  it("dark: lavender on violet black, with the lamps lit in amber", () => {
    expect(ditherColors("dark")).toEqual({ back: "#0C0A14", ink: "#B3A2FF", lamp: "#FFC46B" });
  });

  it("unresolved or unknown theme falls back to the dark default", () => {
    expect(ditherColors(undefined)).toEqual(ditherColors("dark"));
    expect(ditherColors("sepia")).toEqual(ditherColors("dark"));
  });
});

describe("ordered dither (4x4 Bayer)", () => {
  const block = (tone: number, ox: number, oy: number) => {
    let n = 0;
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) if (inked(tone, ox + x, oy + y)) n++;
    return n;
  };

  it("no tone leaves the paper bare and full tone inks every cell", () => {
    expect(block(0, 0, 0)).toBe(0);
    expect(block(1, 0, 0)).toBe(16);
  });

  it("half tone inks half the cells of any 4x4 block, wherever the block lies", () => {
    for (const [ox, oy] of [[0, 0], [1, 3], [6, 2], [101, 57]]) expect(block(0.5, ox, oy)).toBe(8);
  });

  it("more tone never takes ink away", () => {
    for (let y = 0; y < 4; y++)
      for (let x = 0; x < 4; x++) {
        let was = false;
        for (let tone = 0; tone <= 1.0001; tone += 1 / 32) {
          const now = inked(tone, x, y);
          expect(was && !now).toBe(false);
          was = now;
        }
      }
  });
});

describe("how big a dot is", () => {
  it("two pixels on a laptop's sheet and on a phone's band", () => {
    expect(cellSize(765, 876)).toBe(2);
    expect(cellSize(1025, 1056)).toBe(2);
    expect(cellSize(366, 176)).toBe(2);
  });

  it("larger on a very large sheet, so the picture keeps its grain and the sea its pace", () => {
    expect(cellSize(1380, 1416)).toBe(3);
    expect(cellSize(2060, 2136)).toBeGreaterThanOrEqual(4);
  });

  it("never less than two, whatever the sheet", () => {
    expect(cellSize(0, 0)).toBe(2);
    expect(cellSize(120, 60)).toBe(2);
  });
});

describe("where things stand on the sheet", () => {
  it("a sheet that carries the headline: its top is left clear, the ship is large, and the sea goes on behind the hull", () => {
    const s = layout(382, 438, SHIP.aspect, true);
    expect(s.ship.y / s.height).toBeGreaterThanOrEqual(0.28);
    expect(s.ship.x).toBeGreaterThanOrEqual(0);
    expect(s.ship.x + s.ship.width).toBeLessThanOrEqual(s.width);
    expect(s.ship.width / s.width).toBeGreaterThanOrEqual(0.55);
    expect(s.ship.width / s.ship.height).toBeCloseTo(SHIP.aspect, 1);
    expect(s.waterline / s.height).toBeGreaterThan(0.62);
    expect(s.waterline / s.height).toBeLessThan(0.78);
    // The hull stands in the water: its keel is a few cells under the waterline.
    const foot = s.ship.y + s.ship.height;
    expect(foot).toBeGreaterThanOrEqual(s.waterline);
    expect(foot).toBeLessThanOrEqual(s.waterline + 4);
    // The far edge of the sea is above the waterline, at about the height of the deck: a ship seen from a quay has
    // water behind it. It does not stand on the horizon.
    expect(s.horizon).toBeLessThan(s.waterline);
    expect((s.waterline - s.horizon) / s.ship.height).toBeGreaterThan(0.1);
    expect((s.waterline - s.horizon) / s.ship.height).toBeLessThan(0.25);
    // And there is a good depth of water between the ship and the viewer.
    expect((s.height - s.waterline) / s.height).toBeGreaterThan(0.2);
  });

  it("a wide, short sheet with the headline still keeps its top clear", () => {
    const s = layout(457, 352, SHIP.aspect, true);
    expect(s.ship.y / s.height).toBeGreaterThanOrEqual(0.28);
    expect(s.ship.x + s.ship.width).toBeLessThanOrEqual(s.width);
  });

  it("a short band with no headline, as on a phone: the whole ship fits, with sea behind it and under it", () => {
    const s = layout(183, 88, SHIP.aspect, false);
    expect(s.ship.y).toBeGreaterThanOrEqual(0);
    expect(s.ship.x).toBeGreaterThanOrEqual(0);
    expect(s.ship.x + s.ship.width).toBeLessThanOrEqual(s.width);
    expect(s.height - s.waterline).toBeGreaterThanOrEqual(12);
    expect(s.ship.height).toBeGreaterThanOrEqual(40);
    expect(s.horizon).toBeLessThan(s.waterline);
  });

  it("the lamps are on the hull: low on the ship's picture and inside its length", () => {
    expect(LAMPS.length).toBeGreaterThanOrEqual(3);
    for (const [u, v] of LAMPS) {
      expect(u).toBeGreaterThan(0.15);
      expect(u).toBeLessThan(0.85);
      expect(v).toBeGreaterThan(0.8);
      expect(v).toBeLessThan(1);
    }
  });
});

describe("the sea: a plane of water seen from a quay", () => {
  const s = layout(382, 438, SHIP.aspect, true);
  const columns = Array.from({ length: 31 }, (_, i) => 10 + i * 12);
  const mean = (y0: number, y1: number, t: number) => {
    let sum = 0;
    let n = 0;
    for (let y = y0; y < y1; y++)
      for (const x of columns) {
        sum += waveTone(x, y, t, s);
        n++;
      }
    return sum / n;
  };
  // How often, going down a column, the water changes between inked and bare: many times where waves are small.
  const changes = (y0: number, y1: number, t: number) => {
    let n = 0;
    for (const x of columns)
      for (let y = y0 + 1; y < y1; y++) if (waveTone(x, y, t, s) > 0.28 !== waveTone(x, y - 1, t, s) > 0.28) n++;
    return n;
  };

  it("its tone stays between bare paper and full ink", () => {
    for (let y = s.horizon; y < s.height; y += 2)
      for (let x = 0; x < s.width; x += 5) {
        const v = waveTone(x, y, 3.7, s);
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThanOrEqual(1);
      }
  });

  it("far water is pale, as it mirrors the sky; near water, seen more steeply, carries more ink", () => {
    expect(mean(s.horizon, s.horizon + 8, 2)).toBeLessThan(0.05);
    expect(mean(s.height - 30, s.height, 2)).toBeGreaterThan(0.2);
    expect(mean(s.height - 30, s.height, 2)).toBeGreaterThan(mean(s.waterline, s.waterline + 30, 2) * 1.3);
  });

  it("waves shrink with distance: fine near the ship, broad near the viewer", () => {
    expect(changes(s.waterline + 2, s.waterline + 42, 1)).toBeGreaterThan(changes(s.height - 42, s.height - 2, 1) * 2);
  });

  it("nothing finer than a dot is drawn, so the far water does not shimmer: along a far row the tone changes gently", () => {
    for (let y = s.horizon; y < s.horizon + 14; y++)
      for (let x = 1; x < s.width; x++) expect(Math.abs(waveTone(x, y, 5, s) - waveTone(x - 1, y, 5, s))).toBeLessThan(0.35);
  });

  it("moves with time and holds still at one time", () => {
    const at = (t: number) => Array.from({ length: 40 }, (_, i) => waveTone(20 + i * 8, s.height - 30, t, s));
    expect(at(1)).toEqual(at(1));
    expect(at(1)).not.toEqual(at(1.6));
  });

  it("a longer wave travels faster, as waves on deep water do: four times the length, twice the speed", () => {
    expect(waveSpeed(4) / waveSpeed(1)).toBeCloseTo(2, 6);
    expect(waveSpeed(1)).toBeGreaterThan(0);
  });
});

describe("the ship in the water", () => {
  const s = layout(382, 438, SHIP.aspect, true);
  // Stand-ins for the ship's picture: solid ink everywhere inside its frame, with a hull in its lower fifth; and none.
  const low = (_u: number, v: number) => v > 0.8;
  const solid = shipOf(s, () => 1, low);
  const none = NO_SHIP;
  // And a ship with gaps in its hull where the lamps hang, as the etching has.
  const byLamp = (u: number, v: number) => LAMPS.some(([lu, lv]) => Math.abs(u - lu) < 0.012 && Math.abs(v - lv) < 0.02);
  const lamped = shipOf(s, (u, v) => (byLamp(u, v) ? 0 : 1), low);
  const midX = Math.round(s.ship.x + s.ship.width / 2);
  const times = Array.from({ length: 60 }, (_, i) => i * 0.23);

  it("in the sky only the ship carries ink", () => {
    expect(sceneTone(midX, Math.round(s.ship.y + s.ship.height / 2), 0, s, solid)).toBe(1);
    expect(sceneTone(4, 10, 0, s, solid)).toBe(0);
    expect(sceneTone(midX, 6, 0, s, solid)).toBe(0);
  });

  it("there is water behind the ship: the hull hides it, and beside the hull it is the sea", () => {
    const y = s.horizon + Math.round((s.waterline - s.horizon) / 2);
    expect(sceneTone(midX, y, 0, s, solid)).toBe(1);
    for (const x of [3, 9, s.width - 4]) expect(sceneTone(x, y, 0, s, solid)).toBe(waveTone(x, y, 0, s));
  });

  it("the water laps along the hull: its line there rises and falls by a cell, differently along the hull and in time", () => {
    const seen = new Set<number>();
    for (const t of times) for (let x = s.ship.x; x < s.ship.x + s.ship.width; x += 3) seen.add(lap(x, t));
    for (const v of seen) {
      expect(Number.isInteger(v)).toBe(true);
      expect(Math.abs(v)).toBeLessThanOrEqual(1);
    }
    expect(seen.size).toBe(3);
  });

  it("the ship rides the swell: it rises and falls about a cell and pitches less than a degree, slowly", () => {
    const heaves = times.map(heave);
    const pitches = times.map(pitch);
    expect(Math.max(...heaves.map(Math.abs))).toBeLessThanOrEqual(1.5);
    expect(Math.max(...heaves) - Math.min(...heaves)).toBeGreaterThan(1.2);
    expect(Math.max(...pitches.map(Math.abs))).toBeLessThanOrEqual((1 * Math.PI) / 180);
    expect(Math.max(...pitches) - Math.min(...pitches)).toBeGreaterThan(0.008);
    // Slowly: a fourteenth of a second moves it by a small part of a cell.
    for (const t of times) expect(Math.abs(heave(t + 1 / 14) - heave(t))).toBeLessThan(0.2);
  });

  it("the ship moves in small steps and holds each for a few frames: while its pose is the same, so is its picture in the sky", () => {
    const frames = Array.from({ length: 140 }, (_, i) => (i / 14) * DITHER_SPEED);
    const poses = frames.map(pose);
    expect(new Set(poses).size).toBeGreaterThan(8);
    let changes = 0;
    for (let i = 1; i < poses.length; i++) if (poses[i] !== poses[i - 1]) changes++;
    // Fewer than half the frames move the ship: the page then leaves the sky alone.
    expect(changes).toBeLessThan(frames.length / 2);
    const [a, b] = [new Uint8Array(s.width), new Uint8Array(s.width)];
    const rows = [s.ship.y + 20, Math.round(s.ship.y + s.ship.height * 0.5), s.horizon - 2];
    let held = 0;
    for (let i = 1; i < frames.length; i++) {
      if (poses[i] !== poses[i - 1]) continue;
      held++;
      for (const y of rows) {
        printRow(y, 0, s.width, frames[i - 1]!, s, lamped, true, a);
        printRow(y, 0, s.width, frames[i]!, s, lamped, true, b);
        expect(Array.from(b)).toEqual(Array.from(a));
      }
    }
    expect(held).toBeGreaterThan(40);
  });

  it("water mirrors what stands above it: close under the hull it shows the hull, and the masts only further down", () => {
    // Two ships: one that is only a hull, one that is only masts.
    const hull = shipOf(s, (_u, v) => (v > 0.8 ? 1 : 0), low);
    const masts = shipOf(s, (_u, v) => (v < 0.7 ? 1 : 0), low);
    const share = (ship: Ship, y0: number, y1: number) => {
      let [more, n] = [0, 0];
      for (let y = y0; y < y1; y++)
        for (let x = midX - 60; x <= midX + 60; x += 3) {
          if (sceneTone(x, y, 0, s, ship) > sceneTone(x, y, 0, s, none)) more++;
          n++;
        }
      return more / n;
    };
    expect(share(hull, s.waterline + 3, s.waterline + 9)).toBeGreaterThan(0.5);
    expect(share(masts, s.waterline + 3, s.waterline + 9)).toBe(0);
    expect(share(masts, s.waterline + 45, s.waterline + 75)).toBeGreaterThan(0.08);
  });

  // How one cell is printed: paper, ink, or (at night) the amber of a lamp.
  const marks = new Uint8Array(s.width);
  const mark = (x: number, y: number, t: number, ship: Ship, night = true) => {
    printRow(y, x, x + 1, t, s, ship, night, marks);
    return marks[x]!;
  };

  it("a row is printed from its tones: ink where the dither puts it, paper elsewhere", () => {
    for (const y of [Math.round(s.ship.y + s.ship.height * 0.4), s.horizon + 6, s.waterline + 20, s.height - 5]) {
      printRow(y, 0, s.width, 1.3, s, solid, false, marks);
      for (let x = 0; x < s.width; x++) expect(marks[x]).toBe(inked(sceneTone(x, y, 1.3, s, solid), x, y) ? INK : PAPER);
    }
  });

  it("only the asked part of a row is printed", () => {
    marks.fill(9);
    printRow(s.height - 5, 40, 60, 0, s, solid, true, marks);
    expect(marks[39]).toBe(9);
    expect(marks[60]).toBe(9);
    expect(marks[40]).not.toBe(9);
    expect(marks[59]).not.toBe(9);
  });

  it("the lamps show where they hang in the hull, and nowhere else on the ship or in the sky", () => {
    for (const [lu, lv] of LAMPS) {
      const [lx, ly] = [Math.round(s.ship.x + lu * s.ship.width), Math.round(s.ship.y + lv * s.ship.height)];
      let lit = 0;
      for (let y = ly - 3; y <= ly + 3; y++)
        for (let x = lx - 3; x <= lx + 3; x++) {
          if (mark(x, y, 0, lamped) === LAMP) lit++;
          // By day a lamp is only the gap the etcher left in the hull.
          expect(mark(x, y, 0, lamped, false)).not.toBe(LAMP);
        }
      expect(lit).toBeGreaterThan(0);
      expect(lit).toBeLessThan(40);
    }
    for (const [x, y] of [[midX, 6], [midX, Math.round(s.ship.y + s.ship.height * 0.4)], [Math.round(s.ship.x + s.ship.width * 0.3), Math.round(s.ship.y + s.ship.height * 0.9)]] as const)
      expect(mark(x, y, 0, lamped)).not.toBe(LAMP);
  });

  it("a lamp's light lies on the water under it as a broken column: some of the water there, not most, none far aside or at the foot of the sheet", () => {
    const lx = Math.round(s.ship.x + LAMPS[1]![0] * s.ship.width);
    let [under, lit, aside] = [0, 0, 0];
    for (const t of [0, 0.4, 0.8, 1.2])
      for (let y = s.waterline + 2; y < s.height; y++) {
        for (let x = lx - 12; x <= lx + 12; x++) {
          under++;
          if (mark(x, y, t, lamped) !== LAMP) continue;
          lit++;
          expect(y).toBeLessThan(s.height - 8);
          expect(mark(x, y, t, lamped, false)).not.toBe(LAMP);
        }
        for (const x of [3, s.width - 4]) if (mark(x, y, t, lamped) === LAMP) aside++;
      }
    expect(lit).toBeGreaterThan(8);
    expect(lit / under).toBeLessThan(0.2);
    expect(aside).toBe(0);
  });

  it("the reflection lies under the ship, broken into slivers by the ripples, and is gone in the near water", () => {
    const share = (y0: number, y1: number) => {
      let [more, n] = [0, 0];
      for (let y = y0; y < y1; y++)
        for (let x = midX - 60; x <= midX + 60; x += 3) {
          const [withShip, seaOnly] = [sceneTone(x, y, 0, s, solid), sceneTone(x, y, 0, s, none)];
          expect(withShip).toBeGreaterThanOrEqual(seaOnly);
          expect(withShip).toBeLessThan(1);
          if (withShip > seaOnly) more++;
          n++;
        }
      return more / n;
    };
    // Close under the hull most of the water mirrors it; further down the ripples break it up.
    expect(share(s.waterline + 3, s.waterline + 12)).toBeGreaterThan(0.5);
    const lower = share(s.waterline + 40, s.waterline + 70);
    expect(lower).toBeGreaterThan(0.08);
    expect(lower).toBeLessThan(0.85);
    expect(share(s.height - 4, s.height)).toBe(0);
  });

  it("with no ship yet (its picture still loading) the sea is drawn alone", () => {
    for (const y of [s.horizon + 4, s.waterline + 30, s.height - 5]) expect(sceneTone(midX, y, 1, s, none)).toBe(waveTone(midX, y, 1, s));
  });
});

describe("reading the ship's picture", () => {
  // Twenty cells square: a mast, a hull across the lower fifth with a gap where a lamp hangs, and a stray grain.
  const [w, h] = [20, 20];
  const rgba = new Uint8ClampedArray(w * h * 4);
  const set = (c: number, r: number, alpha: number) => {
    rgba[(r * w + c) * 4 + 3] = alpha;
  };
  for (let r = 2; r < 15; r++) set(10, r, 255);
  for (let r = 16; r < 20; r++) for (let c = 3; c < 17; c++) set(c, r, 255);
  set(8, 17, 0);
  set(1, 18, 255);
  set(12, 6, 128);
  const ship = readShip(rgba, w, h);

  it("its ink is the picture's alpha, at the picture's size", () => {
    expect([ship.width, ship.height]).toEqual([w, h]);
    expect(ship.ink[5 * w + 10]).toBe(1);
    expect(ship.ink[0]).toBe(0);
    expect(ship.ink[6 * w + 12]).toBeCloseTo(0.5, 1);
    expect(ship.ink[17 * w + 8]).toBe(0);
  });

  it("the hull runs, in each column, from its first to its last heavily inked cell under the deck: a lamp's gap is part of it", () => {
    for (const c of [3, 8, 10, 16]) expect([ship.top[c], ship.foot[c]]).toEqual([16, 19]);
  });

  it("there is no hull where the picture has only a grain, or nothing, under the deck", () => {
    for (const c of [0, 1, 2, 17, 19]) expect(ship.top[c]!).toBeGreaterThan(ship.foot[c]!);
  });

  it("no ship at all is a ship too: no ink and no hull", () => {
    expect(Array.from(NO_SHIP.ink).every((v) => v === 0)).toBe(true);
    for (let c = 0; c < NO_SHIP.width; c++) expect(NO_SHIP.top[c]!).toBeGreaterThan(NO_SHIP.foot[c]!);
  });
});

describe("motion gating (ruling A19)", () => {
  it("runs when motion is allowed and the tab is visible", () => {
    expect(DITHER_SPEED).toBeGreaterThan(0);
    expect(ditherSpeed({ reducedMotion: false, hidden: false })).toBe(DITHER_SPEED);
  });

  it("stops under prefers-reduced-motion", () => {
    expect(ditherSpeed({ reducedMotion: true, hidden: false })).toBe(0);
  });

  it("stops while the tab is hidden", () => {
    expect(ditherSpeed({ reducedMotion: false, hidden: true })).toBe(0);
  });
});

describe("theme toggle", () => {
  it("flips the resolved theme; before hydration it offers light (dark is the default)", () => {
    expect(nextTheme("dark")).toBe("light");
    expect(nextTheme("light")).toBe("dark");
    expect(nextTheme(undefined)).toBe("light");
  });
});
