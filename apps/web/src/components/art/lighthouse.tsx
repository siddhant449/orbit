import type { CSSProperties } from "react";
import { cn } from "@brandloop/ui";
import { Plate } from "./plate";

// Plate geometry in its own pixels (1250 x 1925): where the lantern and the tower's openings sit.
const W = 1250;
const H = 1925;
const LAMP = { x: 628, y: 492 };
const WINDOWS = [
  { x: 641, y: 694, w: 24, h: 30, cls: "art-flicker art-flicker--b" },
  { x: 628, y: 798, w: 22, h: 40, cls: "art-flicker" },
  { x: 662, y: 1036, w: 30, h: 56, cls: "art-window-late" },
  { x: 631, y: 1228, w: 25, h: 72, cls: "art-flicker art-flicker--c" },
];
const GULL = "M0 0 q9 -11 18 -1 q9 -10 19 1";

/**
 * The lighthouse on its rock: an 1875 wood engraving printed in the theme's ink, with the things that move drawn over
 * and under it. The beam turns, the lamp and windows flicker, gulls cross. Decorative; sizes itself by width.
 * `clearLeft` fades the beam out a little way left of the tower, for layouts with text on that side.
 */
export function Lighthouse({ className, clearLeft = false }: { className?: string; clearLeft?: boolean }) {
  const vars = { "--lamp-x": `${LAMP.x}px`, "--lamp-y": `${LAMP.y}px`, aspectRatio: `${W} / ${H}` } as CSSProperties;
  return (
    <div aria-hidden="true" className={cn("art-scene", className)} style={vars}>
      <div className="art-wash" />

      {/* Under the line work: the beam, as a wash with a few engraved rays. */}
      <svg className="art-layer" viewBox={`0 0 ${W} ${H}`}>
        <defs>
          <linearGradient id="lh-beam-r" x1="0" x2="1" y1="0" y2="0">
            <stop offset="0" stopColor="var(--lamp)" stopOpacity="0.7" />
            <stop offset="1" stopColor="var(--lamp)" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="lh-beam-l" x1="1" x2="0" y1="0" y2="0">
            <stop offset="0" stopColor="var(--lamp)" stopOpacity="0.5" />
            <stop offset="1" stopColor="var(--lamp)" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="lh-beam-fade-x" gradientUnits="userSpaceOnUse" x1="-240" x2="160" y1="0" y2="0">
            <stop offset="0" stopColor="#000" />
            <stop offset="1" stopColor="#fff" />
          </linearGradient>
          <mask id="lh-beam-fade" maskUnits="userSpaceOnUse" x="-1400" y="-600" width="5200" height="2600">
            <rect x="-1400" y="-600" width="5200" height="2600" fill="url(#lh-beam-fade-x)" />
          </mask>
        </defs>
        <g mask={clearLeft ? "url(#lh-beam-fade)" : undefined}>
        <g className="art-beam">
          <g className="art-light">
            <polygon points={`${LAMP.x},${LAMP.y} ${LAMP.x + 1700},${LAMP.y - 190} ${LAMP.x + 1700},${LAMP.y + 150}`} fill="url(#lh-beam-r)" />
            <polygon points={`${LAMP.x},${LAMP.y} ${LAMP.x - 820},${LAMP.y - 70} ${LAMP.x - 820},${LAMP.y + 95}`} fill="url(#lh-beam-l)" />
          </g>
          <g stroke="var(--art-ink)" strokeWidth="1.6" opacity="0.28" fill="none">
            {[-150, -80, -10, 60, 120].map((dy) => (
              <line key={dy} x1={LAMP.x + 90} y1={LAMP.y + dy * 0.055} x2={LAMP.x + 1500} y2={LAMP.y + dy} />
            ))}
            {[-50, 10, 70].map((dy) => (
              <line key={dy} x1={LAMP.x - 90} y1={LAMP.y + dy * 0.11} x2={LAMP.x - 700} y2={LAMP.y + dy} />
            ))}
          </g>
        </g>
        </g>
      </svg>

      <Plate src="/art/eddystone-1000.webp" src2x="/art/eddystone.webp" />

      {/* Over the line work: light in the lantern and the windows, and the gulls. */}
      <svg className="art-layer" viewBox={`0 0 ${W} ${H}`}>
        <defs>
          <radialGradient id="lh-glow">
            <stop offset="0" stopColor="var(--lamp)" stopOpacity="0.95" />
            <stop offset="0.35" stopColor="var(--lamp)" stopOpacity="0.45" />
            <stop offset="1" stopColor="var(--lamp)" stopOpacity="0" />
          </radialGradient>
        </defs>
        <g className="art-light">
          <g className="art-flicker">
            <g className="art-lamp-pulse" style={{ transformBox: "fill-box", transformOrigin: "center" }}>
              <circle cx={LAMP.x} cy={LAMP.y} r="230" fill="url(#lh-glow)" />
            </g>
            <rect x="566" y="442" width="126" height="104" rx="6" fill="var(--lamp)" opacity="0.75" />
          </g>
        </g>
        <g className="art-light" fill="var(--lamp)">
          {WINDOWS.map((w) => (
            <rect key={w.y} className={w.cls} x={w.x} y={w.y} width={w.w} height={w.h} rx="2" />
          ))}
        </g>
        <g fill="none" stroke="var(--art-ink)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
          <g transform="translate(0 330)">
            <path className="art-bird" d={GULL} />
          </g>
          <g transform="translate(0 610) scale(0.7)">
            <path className="art-bird art-bird--b" d={GULL} />
          </g>
          <g transform="translate(0 200) scale(0.55)">
            <path className="art-bird art-bird--c" d={GULL} />
          </g>
        </g>
      </svg>
    </div>
  );
}
