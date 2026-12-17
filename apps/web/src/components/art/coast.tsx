import type { CSSProperties } from "react";
import { cn } from "@brandloop/ui";
import { COAST, COAST_WINDOWS } from "./coast-data";
import { Plate } from "./plate";

const { width: W, height: H, lamp } = COAST;
const GULL = "M0 0 q9 -11 18 -1 q9 -10 19 1";
// Rays leave the lamp in two fans; each is a row of pen dots. [angle in degrees, length]
const RAYS: readonly [number, number][] = [[-9, 520], [-4.5, 760], [0, 900], [4.5, 700], [9, 480]];
const FLICKER = ["art-flicker", "art-flicker art-flicker--b", "art-flicker art-flicker--c", "art-window-late"];

/**
 * The coast: a headland, a village climbing it, a lighthouse at the top, a shore running off the page and a boat.
 * Drawn in pen and stipple by scripts/art/draw-coast.mjs and printed in the theme's ink. It is meant to sit behind a
 * whole section, pinned bottom right, so the page is its paper. At night the lantern and some windows are lit.
 */
export function Coast({ className, boat = true }: { className?: string; boat?: boolean }) {
  const vars = { "--lamp-x": `${lamp.x}px`, "--lamp-y": `${lamp.y}px`, aspectRatio: `${W} / ${H}` } as CSSProperties;
  return (
    <div aria-hidden="true" className={cn("art-stage art-stage--ink", className)} style={vars}>
      <Plate src="/art/coast.svg" />
      <svg className="art-layer" viewBox={`0 0 ${W} ${H}`}>
        <g className="art-beam">
          {RAYS.flatMap(([deg, len]) =>
            [0, 180].map((flip) => {
              const a = ((deg + flip) * Math.PI) / 180;
              const reach = flip ? len * 0.7 : len;
              return (
                <line
                  key={`${deg}-${flip}`}
                  className="art-ray"
                  x1={lamp.x + Math.cos(a) * 34}
                  y1={lamp.y + Math.sin(a) * 34}
                  x2={lamp.x + Math.cos(a) * reach}
                  y2={lamp.y + Math.sin(a) * reach}
                />
              );
            }),
          )}
        </g>

        <g fill="var(--lamp)">
          <rect className="art-flicker" x={lamp.x - 15} y={lamp.y - 20} width="30" height="40" opacity="0.92" />
          <g className="art-night-only">
            {COAST_WINDOWS.map((w, i) => (
              <rect key={i} className={FLICKER[i % FLICKER.length]} x={w.x} y={w.y} width={w.w} height={w.h} />
            ))}
          </g>
        </g>

        <g fill="none" stroke="var(--art-ink)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" opacity="var(--art-ink-strength)">
          <g transform="translate(1210 520)" className="art-boil">
            <path className="art-bird" d={GULL} />
          </g>
          <g transform="translate(1210 760) scale(0.7)">
            <path className="art-bird art-bird--b" d={GULL} />
          </g>
          <g transform="translate(1210 380) scale(0.6)">
            <path className="art-bird art-bird--c" d={GULL} />
          </g>

          {boat ? (
            <g transform="translate(620 1352)">
              <g className="art-boat art-boil">
                <path d="M3 -12 L3 -150" />
                <path d="M8 -142 L64 -24 L8 -24 Z" />
                <path d="M-3 -136 L-50 -20 L-3 -26 Z" />
                <path d="M-56 -12 L60 -14 Q54 6 34 11 L-28 11 Q-48 8 -56 -12 Z" fill="var(--art-ink)" />
                <path d="M-14 -13 L-14 -22 L16 -22 L16 -13" />
              </g>
              <path className="art-lap art-boil" d="M-34 24 q10 -3 20 0 t20 0 M-6 38 q8 -3 16 0 t16 0 M-22 52 q7 -2 14 0" strokeWidth="1.8" />
            </g>
          ) : null}
        </g>
      </svg>
    </div>
  );
}
