import type { CSSProperties } from "react";
import { cn } from "@brandloop/ui";

/**
 * An engraving printed in the theme's ink. The file is a one-colour alpha mask (see public/art/CREDITS.md for sources),
 * so the same plate is ultramarine on paper by day and lavender on black at night. Fills its positioned parent.
 */
export function Plate({ src, src2x, className }: { src: string; src2x?: string; className?: string }) {
  const style = {
    "--plate-1x": `url("${src}")`,
    "--plate-set": `image-set(url("${src}") 1x, url("${src2x ?? src}") 2x)`,
  } as CSSProperties;
  return <div aria-hidden="true" className={cn("art-plate", className)} style={style} />;
}
