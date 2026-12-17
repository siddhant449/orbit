import Link from "next/link";
import { Spot } from "@/components/art/spot";
import { Wordmark } from "@/components/brand/wordmark";
import { BRAND } from "@/lib/brand";
import { ThemeFlip } from "@/components/theme/theme-flip";

/**
 * Privacy and Terms. Real routes, so the footer has no dead links. The wording itself is the owner's to write and must
 * be in place before launch; until then the page says so plainly.
 */
export function LegalPage({ title, subject }: { title: string; subject: string }) {
  return (
    <div className="coast-paper flex min-h-svh flex-col">
      <header className="coast-wrap flex h-20 items-center justify-between gap-6">
        <Wordmark />
        <ThemeFlip />
      </header>
      <main className="coast-wrap flex-1 pb-16 pt-[9vh]">
        <p className="coast-eyebrow">{BRAND}</p>
        <h1 className="type-section mt-5 text-text">{title}</h1>
        <p className="type-lead mt-7 max-w-[46ch] text-text-2" data-placeholder="legal-copy">
          This page is still being written. {BRAND}&apos;s {subject} will be published here before launch.
        </p>
        <p className="mt-9">
          <Link href="/" className="orbit-transition text-[15px] font-medium text-text underline decoration-[var(--line-control)] underline-offset-[6px] hover:decoration-[var(--text)]">
            Back to {BRAND}
          </Link>
        </p>
      </main>
      <div className="coast-wrap flex items-end justify-end gap-[9%] pb-10">
        <Spot name="sails" width="clamp(120px, 13vw, 190px)" eager reveal={false} />
        <Spot name="frigate" width="clamp(58px, 6vw, 96px)" eager reveal={false} />
      </div>
    </div>
  );
}
