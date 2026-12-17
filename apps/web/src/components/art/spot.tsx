import type { CSSProperties } from "react";
import { cn } from "@brandloop/ui";
import { Plate } from "./plate";

/** The small details cut from the drawings (public/art/spot-*.webp, built by scripts/art/make-plates.py), with their sizes. */
export const SPOTS = {
  frigate: [150, 239],
  yachts: [280, 248],
  sails: [260, 195],
  cloud: [220, 61],
  quay: [340, 253],
  lantern: [260, 278],
  villa: [320, 228],
  lugger: [260, 191],
  rowers: [150, 79],
  talkers: [300, 150],
} as const;

export type SpotName = keyof typeof SPOTS;

/**
 * A little drawing set beside the text, the way a sketch sits in the margin of a notebook: a boat, a row of houses,
 * two people talking. `width` is any CSS length; the height follows the drawing. `drift` (in px) lets it slide
 * sideways as the page scrolls, on pages that run ScrollFx.
 */
export function Spot({ name, width, className, drift, strength, reveal = true, eager }: { name: SpotName; width: string; className?: string; drift?: number; strength?: number; reveal?: boolean; eager?: boolean }) {
  const [w, h] = SPOTS[name];
  const plate = <Plate eager={eager} src={`/art/spot-${name}.webp`} src2x={`/art/spot-${name}-2x.webp`} style={strength ? ({ "--plate-strength": strength } as CSSProperties) : undefined} />;
  return (
    <div aria-hidden="true" data-spot={name} data-reveal={reveal ? "" : undefined} className={cn("relative shrink-0", className)} style={{ width, aspectRatio: `${w} / ${h}` }}>
      {drift ? (
        <div data-drift className="absolute inset-0" style={{ "--dx": `${drift}px` } as CSSProperties}>
          {plate}
        </div>
      ) : (
        plate
      )}
    </div>
  );
}
