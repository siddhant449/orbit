import type { CSSProperties } from "react";
import { cn } from "@brandloop/ui";

// Fixed positions (viewBox 1000 x 1000) so the server and the browser draw the same sky.
const STARS: readonly [number, number, number][] = [
  [62, 88, 5], [148, 232, 3], [215, 61, 4], [301, 172, 3], [384, 44, 5], [455, 139, 3], [529, 72, 4], [612, 198, 3],
  [688, 52, 4], [771, 131, 5], [846, 66, 3], [925, 177, 4], [96, 361, 3], [247, 318, 4], [908, 342, 3], [42, 517, 4],
  [963, 478, 5], [176, 452, 3], [833, 262, 3], [571, 301, 3],
];
const ORBITS: readonly { rx: number; ry: number; period: number; planet: number; dash?: string; start: number }[] = [
  { rx: 250, ry: 92, period: 70, planet: 6, start: 40 },
  { rx: 390, ry: 144, period: 120, planet: 9, dash: "2 9", start: 210 },
  { rx: 540, ry: 200, period: 190, planet: 5, start: 130 },
];

/**
 * The sky over the sea: a scatter of stars and, where asked for, three faint orbit lines with a small body on each
 * (the one nod to the product's name). Drawn in the theme's ink, like an old chart. Decorative; fills its positioned parent.
 */
export function Sky({ className, orbits = true, cx = 500, cy = 420 }: { className?: string; orbits?: boolean; cx?: number; cy?: number }) {
  return (
    <svg aria-hidden="true" className={cn("art-layer", className)} viewBox="0 0 1000 1000" preserveAspectRatio="xMidYMid slice">
      <g fill="var(--art-ink)">
        {STARS.map(([x, y, s], i) => (
          <path
            key={i}
            className="art-twinkle"
            style={{ animationDelay: `${-(i * 0.83) % 4.6}s` }}
            d={`M${x} ${y - s} L${x + s * 0.24} ${y - s * 0.24} L${x + s} ${y} L${x + s * 0.24} ${y + s * 0.24} L${x} ${y + s} L${x - s * 0.24} ${y + s * 0.24} L${x - s} ${y} L${x - s * 0.24} ${y - s * 0.24} Z`}
          />
        ))}
      </g>
      <g transform={`translate(${cx} ${cy}) rotate(-16)`} stroke="var(--art-ink)" fill="none">
        {(orbits ? ORBITS : []).map((o) => {
          const squash = o.ry / o.rx;
          return (
            <g key={o.rx}>
              <ellipse rx={o.rx} ry={o.ry} strokeWidth="1" strokeDasharray={o.dash} opacity="0.42" vectorEffect="non-scaling-stroke" />
              {/* Squash a circular path into the ellipse; the inner counter-turn and stretch keep the body round. */}
              <g transform={`scale(1 ${squash}) rotate(${o.start})`}>
                <g className="art-spin" style={{ "--period": `${o.period}s` } as CSSProperties}>
                  <g transform={`translate(${o.rx} 0)`}>
                    <g className="art-unspin" style={{ "--period": `${o.period}s` } as CSSProperties}>
                      <g transform={`rotate(${-o.start}) scale(1 ${1 / squash})`}>
                        <circle r={o.planet} fill="var(--art-ink)" stroke="none" />
                      </g>
                    </g>
                  </g>
                </g>
              </g>
            </g>
          );
        })}
      </g>
    </svg>
  );
}
