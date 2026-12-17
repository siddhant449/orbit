import type { ReactNode } from "react";
import Link from "next/link";
import { preload } from "react-dom";
import { cn } from "@brandloop/ui";

/**
 * The ink behind the words of a button or link: a piece of etched sea. Put it first inside an element with the class
 * `ink` and one of `ink--full`, `ink--line`, `ink--quiet` (app/coast.css says what each looks like).
 */
export function Ink() {
  // The ink is two pictures (public/art/sea-*.webp); they are fetched early so no button waits for its ink.
  preload("/art/sea-ink.webp", { as: "image", fetchPriority: "high" });
  preload("/art/sea-water.webp", { as: "image" });
  return <span aria-hidden="true" className="ink__paint" />;
}

/**
 * A link inked as a button. `full` is a block of full colour, for the one main action. `line` (button-sized) and
 * `quiet` (link-sized) are bare words; under the pointer open water is drawn in behind them, from the left. The space
 * at a button's sides is set in app/coast.css (`--ink-pad`), as the ink is placed by it.
 */
export function InkLink({ href, look = "full", size = "lg", className, children }: { href: string; look?: "full" | "line" | "quiet"; size?: "lg" | "sm"; className?: string; children: ReactNode }) {
  const cls = cn("ink inline-flex items-center justify-center", `ink--${look}`, size === "lg" ? "h-[56px] text-[20px]" : "ink--sm h-[42px] text-[17.5px]", look === "full" ? "text-on-accent" : "text-text", className);
  const inside = (
    <>
      <Ink />
      {children}
    </>
  );
  // A place on this page is a plain anchor; anywhere else goes through the router.
  return href.startsWith("#") ? (
    <a href={href} className={cls}>
      {inside}
    </a>
  ) : (
    <Link href={href} className={cls}>
      {inside}
    </Link>
  );
}
