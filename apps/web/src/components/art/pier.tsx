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
  const r0 = 112 + (i % 2) * 10;
  const r1 = r0 + (i % 2 ? 44 : 72);
  const p = (r: number, bend = 0) => `${(LAMP.x + Math.cos(a) * r - Math.sin(a) * bend).toFixed(1)} ${(LAMP.y + Math.sin(a) * r + Math.cos(a) * bend).toFixed(1)}`;
  return `M${p(r0)}Q${p((r0 + r1) / 2, i % 3 === 0 ? 3 : -2.5)} ${p(r1)}`;
});

/** Two drawings of a gull: wings up, wings down. */
const WINGS_UP = "M-26 -13C-17 -16 -7 -9 0 0C7 -9 17 -16 26 -13";
const WINGS_DOWN = "M-25 8C-17 -2 -7 -4 0 0C7 -4 17 -2 25 8";
const GULLS = [
  { y: 520, size: 1.5, cross: "58s", start: "-12s", beat: "0.82s", rise: -150 },
  { y: 660, size: 1.1, cross: "71s", start: "-40s", beat: "0.7s", rise: -60 },
  { y: 380, size: 0.85, cross: "84s", start: "-63s", beat: "0.94s", rise: 70 },
];
const STARS: Array<[number, number, number]> = [
  [1610, 150, 1], [1890, 330, 0.8], [2180, 120, 1.1], [2420, 300, 0.7], [2620, 150, 0.9], [1480, 420, 0.7], [2050, 520, 0.8], [2700, 480, 1], [870, 180, 0.8], [640, 360, 0.7],
];

/**
 * The first screen's drawing: Edward William Cooke's pencil study of the Dieppe pier light (1854). Around it, the few
 * things that move: the lamp comes round and holds, gulls cross with two-frame wings, and at night a few stars show.
 * The light sits under the pencil lines, so the lantern's own bars and railing stay drawn across it.
 */
export function Pier({ className }: { className?: string }) {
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
      <Plate eager src="/art/pier.webp" src2x="/art/pier-2x.webp" className="pier-plate" />
      <svg className="art-layer" viewBox={`0 0 ${W} ${H}`} style={{ ["--lamp-x" as string]: `${LAMP.x}px`, ["--lamp-y" as string]: `${LAMP.y}px` }}>
        <g className="art-shine art-boil" strokeWidth="4">
          {SHINE.map((d) => (
            <path key={d} d={d} />
          ))}
        </g>
        <g className="art-night-only" stroke="var(--art-ink)" strokeWidth="3" strokeLinecap="round">
          {STARS.map(([x, y, s], i) => (
            <path key={`${x}-${y}`} className="art-twinkle" style={{ animationDelay: `${(-i * 0.83).toFixed(2)}s` }} d={`M${x - 9 * s} ${y}h${18 * s}M${x} ${y - 9 * s}v${18 * s}`} />
          ))}
        </g>
        {GULLS.map((g) => (
          <g
            key={g.y}
            className="art-gull art-boil"
            style={{ ["--cross" as string]: g.cross, ["--start" as string]: g.start, ["--beat" as string]: g.beat, ["--from-x" as string]: `${W + 120}px`, ["--from-y" as string]: `${g.y}px`, ["--to-x" as string]: "1380px", ["--to-y" as string]: `${g.y + g.rise}px` }}
          >
            <g transform={`scale(${g.size})`}>
              <path className="up" d={WINGS_UP} />
              <path className="down" d={WINGS_DOWN} />
            </g>
          </g>
        ))}
      </svg>
    </div>
  );
}
