"use client";

import type { CSSProperties } from "react";
import { useEffect, useRef, useState } from "react";
import { cn } from "@brandloop/ui";

/**
 * A drawing printed in the theme's ink. The file is a one-colour alpha mask (sources in public/art/CREDITS.md), so the
 * same plate is ultramarine on paper by day and lavender on violet-black at night. Fills its positioned parent, which
 * must have the plate's proportions. Plates below the first screen load only as they come near (`eager` loads at once).
 */
export function Plate({ src, src2x, className, style, eager = false }: { src: string; src2x?: string; className?: string; style?: CSSProperties; eager?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const [on, setOn] = useState(eager);

  useEffect(() => {
    const el = ref.current;
    if (on || !el) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setOn(true);
          io.disconnect();
        }
      },
      { rootMargin: "900px 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [on]);

  const image = on ? ({ "--plate-1x": `url("${src}")`, "--plate-set": `image-set(url("${src}") 1x, url("${src2x ?? src}") 2x)` } as CSSProperties) : undefined;
  return <div ref={ref} aria-hidden="true" data-on={on} className={cn("art-plate", className)} style={{ ...image, ...style }} />;
}
