import type { CSSProperties } from "react";
import Link from "next/link";
import { Plate } from "@/components/art/plate";
import { ThemeFlip } from "@/components/theme/theme-flip";

/**
 * Privacy and Terms. Real routes, so the footer has no dead links. The wording itself is the owner's to write and must
 * be in place before launch; until then the page says so plainly.
 */
export function LegalPage({ title, subject }: { title: string; subject: string }) {
  return (
    <div className="coast-paper flex min-h-svh flex-col">
      <header className="coast-wrap flex h-20 items-center justify-between gap-6">
        <Link href="/" className="type-wordmark text-text" aria-label="Orbit home">
          Orbit
        </Link>
        <ThemeFlip />
      </header>
      <main className="coast-wrap flex-1 pb-16 pt-[9vh]">
        <p className="coast-eyebrow">Orbit</p>
        <h1 className="type-section mt-5 text-text">{title}</h1>
        <p className="type-lead mt-7 max-w-[46ch] text-text-2" data-placeholder="legal-copy">
          This page is still being written. Orbit&apos;s {subject} will be published here before launch.
        </p>
        <p className="mt-9">
          <Link href="/" className="orbit-transition text-[15px] font-medium text-text underline decoration-[var(--line-control)] underline-offset-[6px] hover:decoration-[var(--text)]">
            Back to Orbit
          </Link>
        </p>
      </main>
      <div aria-hidden="true" className="relative mx-auto w-full max-w-[1100px] overflow-hidden" style={{ aspectRatio: "1400 / 501" }}>
        <Plate eager src="/art/fleet.webp" src2x="/art/fleet-2x.webp" style={{ "--plate-fade": "linear-gradient(90deg, transparent, #000 14%, #000 86%, transparent)" } as CSSProperties} />
      </div>
      <p className="coast-wrap pb-8 pt-2 text-right font-display text-[13px] italic text-text-3">James McNeill Whistler, The Turret Ship, 1887</p>
    </div>
  );
}
