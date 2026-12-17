"use client";

import { useEffect } from "react";

/**
 * The page's two scroll behaviours, in one place. Elements marked `data-reveal` rise into view once; elements marked
 * `data-drift` get `--drift` (-1 entering, 0 centred, 1 leaving) so art can slide against the page. Until this runs
 * nothing is hidden, so the page reads the same without script. Render once, inside the element with id `root`.
 */
export function ScrollFx({ root }: { root: string }) {
  useEffect(() => {
    const host = document.getElementById(root);
    if (!host) return;
    const vh = () => window.innerHeight;

    const reveals = Array.from(host.querySelectorAll<HTMLElement>("[data-reveal]"));
    for (const el of reveals) if (el.getBoundingClientRect().top < vh() * 0.92) el.classList.add("is-in");
    host.classList.add("fx-ready");
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          e.target.classList.add("is-in");
          io.unobserve(e.target);
        }
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.05 },
    );
    for (const el of reveals) if (!el.classList.contains("is-in")) io.observe(el);
    // Anything drawn into the page later is watched too, so a part that is rendered again never waits unseen.
    const grown = new MutationObserver((records) => {
      for (const record of records) {
        for (const node of record.addedNodes) {
          if (!(node instanceof HTMLElement)) continue;
          if (node.matches("[data-reveal]") && !node.classList.contains("is-in")) io.observe(node);
          for (const el of node.querySelectorAll<HTMLElement>("[data-reveal]:not(.is-in)")) io.observe(el);
        }
      }
    });
    grown.observe(host, { childList: true, subtree: true });
    const unwatch = () => {
      io.disconnect();
      grown.disconnect();
    };

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return unwatch;

    const drifts = Array.from(host.querySelectorAll<HTMLElement>("[data-drift]"));
    let frame = 0;
    const update = () => {
      frame = 0;
      const h = vh();
      for (const el of drifts) {
        // Measured on the parent, which does not move, so the drift never feeds back into itself.
        const r = (el.parentElement ?? el).getBoundingClientRect();
        if (r.bottom < -300 || r.top > h + 300) continue;
        const p = (r.top + r.height / 2 - h / 2) / (h / 2 + r.height / 2);
        el.style.setProperty("--drift", Math.max(-1, Math.min(1, p)).toFixed(3));
      }
    };
    const queue = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", queue, { passive: true });
    window.addEventListener("resize", queue);
    return () => {
      unwatch();
      window.removeEventListener("scroll", queue);
      window.removeEventListener("resize", queue);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [root]);
  return null;
}
