"use client";

import type { CSSProperties } from "react";
import { useEffect, useState, useSyncExternalStore } from "react";

/** A cloud drawn in one pass of the pen: the line overlaps itself where it started. */
const CLOUD =
  "M71.6 131.6A27 27 0 0 1 33 107.5A23.1 23.1 0 0 1 25.4 74.3A40.3 40.3 0 0 1 73.6 39.6A42.6 42.6 0 0 1 136.3 25A43.6 43.6 0 0 1 203.5 32.2A34.7 34.7 0 0 1 257.1 54.6A19.1 19.1 0 0 1 274.9 81.8A22.6 22.6 0 0 1 258.5 116.1A33.3 33.3 0 0 1 205.2 140.3A51.9 51.9 0 0 1 125.8 144.8A38.3 38.3 0 0 1 64.7 129.7";

/** The pitch, as three thoughts in a row: the blank page, the trouble with AI drafts, and the wish the product answers. */
const THOUGHTS = ["I know my work. I never know what to post about it.", "and every AI draft sounds like everybody else\u2026", "what if it wrote from what I know, and sounded like me?"];

const REDUCED = "(prefers-reduced-motion: reduce)";
function watchReduced(changed: () => void) {
  const query = window.matchMedia(REDUCED);
  query.addEventListener("change", changed);
  return () => query.removeEventListener("change", changed);
}

/**
 * What the woman standing on the pier is thinking. Three small rings rise from her head to a cloud drawn in pen, and
 * her thoughts are written into it a word at a time, one after another. Goes inside the Pier drawing: its positions
 * are fractions of that drawing, so it stays over her head at every size. With reduced motion only the last thought
 * shows, and it does not change.
 */
export function Thought() {
  const [at, setAt] = useState(0);
  const [turn, setTurn] = useState(0);

  const reduced = useSyncExternalStore(
    watchReduced,
    () => window.matchMedia(REDUCED).matches,
    () => false,
  );
  const shown = reduced ? THOUGHTS.length - 1 : at;

  useEffect(() => {
    if (reduced) return;
    const id = window.setInterval(() => {
      if (document.hidden) return;
      setAt((a) => (a + 1) % THOUGHTS.length);
      setTurn((t) => t + 1);
    }, 6800);
    return () => window.clearInterval(id);
  }, [reduced]);

  return (
    <div className="thought">
      {[0, 1, 2].map((i) => (
        <span key={i} className="thought__ring" style={{ "--i": i } as CSSProperties} />
      ))}
      <div className="thought__cloud">
        <svg className="art-boil" viewBox="20 11 260 151" preserveAspectRatio="none">
          <path d={CLOUD} vectorEffect="non-scaling-stroke" />
        </svg>
        {/* Every thought takes up room, so the cloud keeps one size; only the current one shows. */}
        {THOUGHTS.map((t, n) =>
          n === shown ? (
            <p key={`${n}-${turn}`} style={{ "--t0": turn === 0 ? "2500ms" : "150ms" } as CSSProperties}>
              {t.split(" ").map((w, i) => (
                <span key={`${w}-${i}`} style={{ "--i": i } as CSSProperties}>
                  {w}{" "}
                </span>
              ))}
            </p>
          ) : (
            <p key={n} className="thought__sizer">
              {t}
            </p>
          ),
        )}
      </div>
    </div>
  );
}
