"use client";

import { useEffect, useRef, type ReactNode, type RefObject } from "react";
import { cn } from "@brandloop/ui";

/**
 * On a phone, a row to swipe sideways in place of a long column: each child is a card that comes to rest at the left
 * edge with the next one showing beside it, and the pen line under the row fills as the row is crossed. From tablet
 * width up the row does not scroll, and `className` lays the children out as it would anywhere.
 */
export function Swipe({ as = "div", label, line = true, className, children }: { as?: "div" | "ol"; label: string; line?: boolean; className?: string; children: ReactNode }) {
  const row = useRef<HTMLElement>(null);
  const foot = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = row.current;
    if (!el) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const span = el.scrollWidth - el.clientWidth;
      const swipes = span > 1;
      // Only a row that scrolls takes a place in the tab order.
      if (swipes) el.tabIndex = 0;
      else el.removeAttribute("tabindex");
      const mark = foot.current;
      if (!mark) return;
      const shown = el.clientWidth / el.scrollWidth;
      mark.style.setProperty("--crossed", (swipes ? shown + (el.scrollLeft / span) * (1 - shown) : 1).toFixed(4));
      if (el.scrollLeft > 12) mark.dataset.moved = "true";
    };
    const queue = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    el.addEventListener("scroll", queue, { passive: true });
    const sized = new ResizeObserver(queue);
    sized.observe(el);
    return () => {
      el.removeEventListener("scroll", queue);
      sized.disconnect();
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  const Row = as as "div";
  return (
    <>
      <Row ref={row as RefObject<HTMLDivElement>} data-swipe role={as === "div" ? "group" : undefined} aria-label={label} className={cn("coast-swipe", className)}>
        {children}
      </Row>
      {line && (
        <div ref={foot} aria-hidden="true" className="coast-swipe__foot">
          <span className="coast-swipe__line" />
          <span className="coast-swipe__hint type-hand">swipe</span>
        </div>
      )}
    </>
  );
}
