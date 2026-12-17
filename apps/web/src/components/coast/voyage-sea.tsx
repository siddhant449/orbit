"use client";

import type { CSSProperties } from "react";
import { useEffect, useRef } from "react";
import { Spot } from "@/components/art/spot";

const WAVE = "M0 7C25 2 50 2 75 7S125 12 150 7 200 2 225 7 275 12 300 7 350 2 375 7 425 12 450 7 500 2 525 7 575 12 600 7 650 2 675 7 725 12 750 7 800 2 825 7 875 12 900 7 950 2 975 7 1025 12 1050 7 1100 2 1125 7 1175 12 1200 7";

/**
 * The strip of sea that stays at the foot of the window through "How it works". A ship sails along it as the page is
 * scrolled, from the first step to the last, and each step's name is inked in as the ship reaches it. Place it last
 * inside an element marked `data-voyage` that holds the steps, each marked `data-station`. Where the steps are a row
 * to swipe (`data-swipe`, on a phone), the ship follows the swipe instead.
 */
export function VoyageSea({ marks }: { marks: string[] }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const sea = ref.current;
    const host = sea?.closest<HTMLElement>("[data-voyage]");
    if (!sea || !host) return;
    const stations = Array.from(host.querySelectorAll<HTMLElement>("[data-station]"));
    const labels = Array.from(sea.querySelectorAll<HTMLElement>("[data-mark]"));
    if (stations.length < 2) return;
    const row = host.querySelector<HTMLElement>("[data-swipe]");
    const last = stations.length - 1;
    // How far along a run of places `x` is: 0 at the first, 1 at the second, and so on, with fractions between.
    const along = (places: number[], x: number) => {
      if (x >= places[last]!) return last;
      if (x <= places[0]!) return 0;
      const i = places.findIndex((p, k) => k < last && x >= p && x < places[k + 1]!);
      return i < 0 ? last : i + (x - places[i]!) / (places[i + 1]! - places[i]!);
    };
    let frame = 0;
    const update = () => {
      frame = 0;
      const span = row ? row.scrollWidth - row.clientWidth : 0;
      const at =
        row && span > 1
          ? // Swiped sideways: a step for each place the row comes to rest.
            along(
              stations.map((s) => Math.min(s.offsetLeft - stations[0]!.offsetLeft, span)),
              row.scrollLeft,
            )
          : // Scrolled down the page: a step as each one's middle crosses the middle of the window.
            along(
              stations.map((s) => {
                const r = s.getBoundingClientRect();
                return r.top + r.height / 2;
              }),
              window.innerHeight * 0.5,
            );
      sea.style.setProperty("--voyage", (at / last).toFixed(4));
      labels.forEach((el, i) => {
        el.dataset.on = String(at >= i - 0.08);
      });
    };
    const queue = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", queue, { passive: true });
    window.addEventListener("resize", queue);
    row?.addEventListener("scroll", queue, { passive: true });
    return () => {
      row?.removeEventListener("scroll", queue);
      window.removeEventListener("scroll", queue);
      window.removeEventListener("resize", queue);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  const n = marks.length;
  return (
    <div ref={ref} aria-hidden="true" className="voyage-sea">
      <div className="coast-wrap">
        <div className="voyage-track">
          <svg className="voyage-line" viewBox="0 0 1200 14" preserveAspectRatio="none">
            <path d={WAVE} vectorEffect="non-scaling-stroke" />
          </svg>
          <div className="voyage-done">
            <svg viewBox="0 0 1200 14" preserveAspectRatio="none">
              <path d={WAVE} vectorEffect="non-scaling-stroke" />
            </svg>
          </div>
          {marks.map((m, i) => (
            <span key={m} data-mark data-on="false" data-edge={i === 0 ? "start" : i === n - 1 ? "end" : undefined} className="voyage-mark" style={{ left: `${(i / (n - 1)) * 100}%` } as CSSProperties}>
              {m}
            </span>
          ))}
          <div className="voyage-boat">
            <div className="voyage-bob">
              <Spot name="frigate" width="100%" reveal={false} strength={1} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
