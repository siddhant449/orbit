// Written by scripts/art/draw-coast.mjs. Do not edit by hand; run the script again.
export const COAST = { width: 2400, height: 1500, lamp: { x: 2078, y: 149.4 } } as const;

/** Openings that light up at night, in the drawing's own pixels. */
export const COAST_WINDOWS: readonly { x: number; y: number; w: number; h: number }[] = [
  { x: 2233.3, y: 491.7, w: 8.2, h: 10.5 },
  { x: 2069, y: 287.2, w: 8, h: 15 },
  { x: 2080, y: 369.9, w: 8, h: 15 },
  { x: 2070, y: 445.1, w: 8, h: 15 },
  { x: 1946, y: 532.4, w: 12, h: 14 },
  { x: 2198.4, y: 588.4, w: 6.4, h: 11.9 },
  { x: 2468.2, y: 571.5, w: 9, h: 11.5 },
  { x: 1959.8, y: 761.2, w: 10, h: 12 },
  { x: 2288.6, y: 787.6, w: 8.9, h: 9.7 },
  { x: 2045.6, y: 900.3, w: 7.1, h: 11.7 },
  { x: 2191.8, y: 875.8, w: 6.3, h: 9.7 },
  { x: 2352, y: 874.5, w: 8.1, h: 10.9 },
  { x: 1822, y: 889.1, w: 10, h: 12 },
  { x: 1979.6, y: 950.5, w: 7, h: 9.7 },
  { x: 2089.5, y: 966.6, w: 6.6, h: 11.1 },
  { x: 2475.2, y: 1015.3, w: 8.9, h: 11 },
];
