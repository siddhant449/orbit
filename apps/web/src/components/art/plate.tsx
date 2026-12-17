"use client";

import type { CSSProperties } from "react";
import { useEffect, useRef, useState } from "react";
import { cn } from "@brandloop/ui";

/**
 * A drawing printed in the theme's ink. The file is a one-colour alpha mask (sources in public/art/CREDITS.md), so the
 * same plate is ultramarine on paper by day and lavender on violet-black at night. Fills its positioned parent, which
 * must have the plate's proportions. Plates below the first screen are fetched only as they come near, and painted
 * only once the picture has arrived: until then there is nothing to cut the colour to its shape. `eager` plates are
 * painted from the first render.
 */
export function Plate({ src, src2x, className, style, eager = false }: { src: string; src2x?: string; className?: string; style?: CSSProperties; eager?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(eager);
  const [on, setOn] = useState(eager);

  useEffect(() => {
    const el = ref.current;
    if (near || !el) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setNear(true);
          io.disconnect();
        }
      },
      { rootMargin: "900px 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [near]);

  useEffect(() => {
    if (!near || on) return;
    let live = true;
    const show = () => {
      if (live) setOn(true);
    };
    // The same file the mask will ask for, so it is fetched once.
    const picture = new Image();
    picture.src = src2x && window.devicePixelRatio > 1 ? src2x : src;
    picture.decode().then(show, show);
    return () => {
      live = false;
    };
  }, [near, on, src, src2x]);

  const image = near ? ({ "--plate-1x": `url("${src}")`, "--plate-set": `image-set(url("${src}") 1x, url("${src2x ?? src}") 2x)` } as CSSProperties) : undefined;
  return <div ref={ref} aria-hidden="true" data-on={on} className={cn("art-plate", className)} style={{ ...image, ...style }} />;
}
