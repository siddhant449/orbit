import type { ReactNode } from "react";
import { cn } from "@brandloop/ui";
import { Plate } from "./plate";

/** The drawing's own pixels (public/art/pier-2x.webp is this, scaled). */
const W = 2754;
const H = 1920;
/** The lantern's glass, traced from the drawing, and its centre. */
const GLASS = "M1104 255H1214L1217 320L1214 384H1104L1101 320Z";
const LAMP = { x: 1159, y: 316 };
/** The light is coloured in the way the drawing was made: one back-and-forth pencil stroke down the glass. */
const SCRIBBLE = `M1104 262${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => `L${1216 - (i % 3) * 2} ${254 + i * 13 + (i % 2) * 2}L${1103 + (i % 2) * 3} ${275 + i * 13 - (i % 3)}`).join("")}`;

/** Short strokes round the lamp, to either side, clear of the vane above and the tower below. Angles in degrees. */
const SHINE = [-62, -40, -18, 5, 27, 153, 175, 198, 220, 242].map((deg, i) => {
  const a = (deg * Math.PI) / 180;
  const r0 = 114 + (i % 2) * 12;
  const r1 = r0 + (i % 2 ? 82 : 132);
  const p = (r: number, bend = 0) => `${(LAMP.x + Math.cos(a) * r - Math.sin(a) * bend).toFixed(1)} ${(LAMP.y + Math.sin(a) * r + Math.cos(a) * bend).toFixed(1)}`;
  return `M${p(r0)}Q${p((r0 + r1) / 2, i % 3 === 0 ? 5 : -4)} ${p(r1)}`;
});

/** Two drawings of a gull: wings up, wings down. */
const WINGS_UP = "M-26 -13C-17 -16 -7 -9 0 0C7 -9 17 -16 26 -13";
const WINGS_DOWN = "M-25 8C-17 -2 -7 -4 0 0C7 -4 17 -2 25 8";
/**
 * Each gull has its own part of the sky, apart from the others and clear of the thought cloud: where that is (x, y), its
 * size, how far it drifts sideways (rx) and up and down (ry), the seconds of each drift, where it rests when nothing
 * moves (-1 to 1 of each drift), and whether it is out over the far sky, which a phone has no room for.
 */
const GULLS = [
  { x: 850, y: 190, size: 1.5, rx: 190, ry: 80, tx: "23s", ty: "17s", sx: "-9s", sy: "-5s", beat: "0.82s", atX: -0.6, atY: 0.3, far: false },
  { x: 1530, y: 135, size: 1.1, rx: 190, ry: 50, tx: "29s", ty: "21s", sx: "-22s", sy: "-13s", beat: "0.7s", atX: 0.7, atY: -0.5, far: true },
  { x: 2240, y: 115, size: 0.85, rx: 280, ry: 50, tx: "31s", ty: "13s", sx: "-17s", sy: "-3s", beat: "0.76s", atX: -0.4, atY: 0.6, far: true },
  { x: 1600, y: 885, size: 1.2, rx: 240, ry: 55, tx: "19s", ty: "27s", sx: "-6s", sy: "-19s", beat: "0.94s", atX: 0.2, atY: -0.3, far: false },
  { x: 700, y: 430, size: 0.7, rx: 100, ry: 60, tx: "37s", ty: "25s", sx: "-30s", sy: "-8s", beat: "0.88s", atX: 0.5, atY: 0.1, far: false },
];
const STARS: Array<[number, number, number]> = [
  [1610, 150, 1], [1890, 330, 0.8], [2180, 120, 1.1], [2420, 300, 0.7], [2620, 150, 0.9], [1480, 420, 0.7], [2050, 520, 0.8], [2700, 480, 1], [870, 180, 0.8], [640, 360, 0.7],
];

/**
 * The first screen's drawing: Edward William Cooke's pencil study of the Dieppe pier light (1854). Around it, the few
 * things that move: the lamp comes round and holds, a few gulls drift about the open sky on two-frame wings, each in its own part of it, and at night a few stars show.
 * The light sits under the pencil lines, so the lantern's own bars and railing stay drawn across it.
 */
export function Pier({ className, children }: { className?: string; children?: ReactNode }) {
  return (
    <div aria-hidden="true" className={cn("art-stage", className)} style={{ aspectRatio: `${W} / ${H}` }}>
      <svg className="art-layer" viewBox={`0 0 ${W} ${H}`}>
        <clipPath id="pier-glass">
          <path d={GLASS} />
        </clipPath>
        <g className="art-lamp" clipPath="url(#pier-glass)">
          <path d={GLASS} fill="var(--lamp)" opacity="0.26" />
          <path className="art-boil" d={SCRIBBLE} fill="none" stroke="var(--lamp)" strokeWidth="6.5" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      </svg>
      <div className="pier-fade">
        <Plate eager src="/art/pier.webp" src2x="/art/pier-2x.webp" className="pier-plate" />
      </div>
      <svg className="art-layer" viewBox={`0 0 ${W} ${H}`} style={{ ["--lamp-x" as string]: `${LAMP.x}px`, ["--lamp-y" as string]: `${LAMP.y}px` }}>
        <g className="art-shine art-boil" strokeWidth="5">
          {SHINE.map((d) => (
            <path key={d} d={d} />
          ))}
        </g>
        <g className="art-night-only" stroke="var(--art-ink)" strokeWidth="3" strokeLinecap="round">
          {STARS.map(([x, y, s], i) => (
            <path key={`${x}-${y}`} className="art-twinkle" style={{ animationDelay: `${(-i * 0.83).toFixed(2)}s` }} d={`M${x - 9 * s} ${y}h${18 * s}M${x} ${y - 9 * s}v${18 * s}`} />
          ))}
        </g>
        <g className="art-flock">
          {GULLS.map((g) => (
            <g key={g.size} transform={`translate(${g.x} ${g.y})`} className={g.far ? "art-gull-far" : undefined}>
              <g className="art-sway-x" style={{ ["--rx" as string]: `${g.rx}px`, ["--tx" as string]: g.tx, ["--sx" as string]: g.sx, ["--at-x" as string]: g.atX }}>
                <g className="art-sway-y" style={{ ["--ry" as string]: `${g.ry}px`, ["--ty" as string]: g.ty, ["--sy" as string]: g.sy, ["--at-y" as string]: g.atY }}>
                  <g className="art-gull art-boil" style={{ ["--beat" as string]: g.beat }}>
                    <g transform={`scale(${g.size})`}>
                      <path className="up" d={WINGS_UP} />
                      <path className="down" d={WINGS_DOWN} />
                    </g>
                  </g>
                </g>
              </g>
            </g>
          ))}
        </g>
      </svg>
      {children}
    </div>
  );
}
