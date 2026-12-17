"use client";

import { cn } from "@brandloop/ui";
import { useTheme } from "next-themes";
import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/** The sun or the moon, drawn in the page's sky. Pressing it turns day into night and back. */
export function ThemeFlip({ className }: { className?: string }) {
  const { resolvedTheme, setTheme } = useTheme();
  const mounted = useSyncExternalStore(subscribe, () => true, () => false);
  const night = !mounted || resolvedTheme !== "light";
  // Shows the hour it is now: moon at night, sun by day.
  return (
    <button
      type="button"
      aria-label={night ? "Switch to day" : "Switch to night"}
      onClick={() => setTheme(night ? "light" : "dark")}
      className={cn("orbit-transition group inline-flex size-11 cursor-pointer items-center justify-center rounded-pill text-accent-text hover:text-text", className)}
    >
      {/* Drawn with the same pen as the scene: the moon by night, the sun by day. Press it to change the hour. */}
      <svg aria-hidden="true" viewBox="0 0 40 40" className="art-boil size-9 transition-transform duration-500 group-hover:rotate-12" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        {night ? (
          <>
            <path d="M27.5 24.6A11 11 0 0 1 15.2 9.4a11.2 11.2 0 1 0 12.3 15.2Z" />
            <path d="M29 9.5v3M27.5 11h3M33 16.5v2M32 17.5h2" strokeWidth="1.3" />
          </>
        ) : (
          <>
            <path d="M20 12.6c4.3-.2 7.6 3.1 7.5 7.3-.1 4.1-3.4 7.5-7.6 7.4-4.100-.1-7.3-3.300-7.300-7.400 0-4 3.200-7.200 7.400-7.300Z" />
            <path d="M20 4.500v3.300M20 32.300v3.200M4.600 20h3.200M32.200 20h3.300M9 9.200l2.300 2.200M28.800 28.700l2.200 2.300M9.100 30.900l2.200-2.300M28.700 11.300l2.300-2.200" strokeWidth="1.4" />
          </>
        )}
      </svg>
    </button>
  );
}
