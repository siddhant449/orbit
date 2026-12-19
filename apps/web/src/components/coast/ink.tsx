import type { ReactNode } from "react";
import Link from "next/link";
import { cn } from "@brandloop/ui";

/**
 * What stands behind the words of a button or link: a pen's oval round them, and for some the bubble inside it. Put
 * it first inside an element with the class `ink` and one of `ink--full`, `ink--flood`, `ink--line`, `ink--quiet`
 * (app/coast.css says what each looks like).
 */
export function Ink() {
  return <span aria-hidden="true" className="ink__paint" />;
}

/**
 * A link inked as a button. `full`, for the one main action, has the oval round its words from the start, and under
 * the pointer the oval fills with the theme's ink. `flood` is bare words that get the oval and the filling under the
 * pointer. `line` (button-sized) and `quiet` (link-sized) are bare words that get the oval alone. The space at a
 * button's sides is set in app/coast.css (`--ink-pad`).
 */
export function InkLink({ href, look = "full", size = "lg", className, children }: { href: string; look?: "full" | "flood" | "line" | "quiet"; size?: "lg" | "sm"; className?: string; children: ReactNode }) {
  const cls = cn("ink inline-flex items-center justify-center", `ink--${look}`, size === "lg" ? "h-[56px] text-[20px]" : "ink--sm h-[42px] text-[17.5px]", "text-text", className);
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
