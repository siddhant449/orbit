import { preload } from "react-dom";
import { cn } from "@brandloop/ui";
import { AuthShader } from "./auth-shader";
import { SHIP } from "./dither";

/**
 * The right-hand artwork, a framed sheet: the product line set large at the top, and below it a ship at anchor on a
 * moving sea, printed in dots (dither-canvas.tsx). The ship is the three-master of Henri Guérard's Basin at Dieppe,
 * the print the home page ends on. Decorative only.
 */
export function AuthArt({ className }: { className?: string }) {
  // The ship's picture is asked for with the page, so the sea is not long without it.
  preload(SHIP.src, { as: "image" });
  return (
    <div aria-hidden="true" className={cn("relative", className)}>
      <div className="relative h-full overflow-hidden rounded-[20px] border border-line bg-ground lg:rounded-[28px]">
        <AuthShader className="absolute inset-0" />
        {/* Two lines, and no taller than the clear top of the sheet on a short screen (the ship starts under it). */}
        <p className="type-section absolute left-10 top-10 hidden max-w-[9em] text-text lg:block xl:left-12 xl:top-12" style={{ fontSize: "clamp(30px, min(4.1vw, 6.6svh), 58px)" }}>
          Write posts that sound like <em>you.</em>
        </p>
      </div>
    </div>
  );
}
