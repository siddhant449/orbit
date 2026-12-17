import type { ReactNode } from "react";
import { cn } from "@brandloop/ui";

/** A sheet on the desk: a plain picture of one part of Orbit. The words on these are examples, not real users' data. */
function Sheet({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn("coast-sheet p-6 sm:p-8", className)}>
      <p className="coast-eyebrow !text-[11px] !text-text-3">{label}</p>
      {children}
    </div>
  );
}

function Row({ kind, children }: { kind: string; children: ReactNode }) {
  return (
    <li className="flex items-baseline gap-4 border-t border-line-3 py-3.5 first:border-t-0">
      <span className="w-[76px] shrink-0 text-[12px] font-medium uppercase tracking-[0.12em] text-text-3">{kind}</span>
      <span className="text-[15px] leading-snug text-text">{children}</span>
    </li>
  );
}

export function VoiceSheet() {
  const rules = ["Plain words over jargon", "Short paragraphs", "Opens with a moment, not a claim", "No hashtags", "Never ends on a question for likes"];
  return (
    <Sheet label="Writing style">
      <p className="type-panel-title mt-5 max-w-[22ch] italic text-text">Direct, a little dry, and always with an example.</p>
      <p className="mt-6 text-[13px] font-medium text-text-3">Your rules</p>
      <ul className="mt-3 flex flex-wrap gap-2">
        {rules.map((r) => (
          <li key={r} className="rounded-pill border border-line-control px-3.5 py-1.5 text-[13.5px] text-text-soft">
            {r}
          </li>
        ))}
      </ul>
    </Sheet>
  );
}

export function MaterialSheet() {
  return (
    <Sheet label="Knowledge and memories">
      <ul className="mt-4">
        <Row kind="Note">What we learned when we changed our pricing</Row>
        <Row kind="Web page">The post that announced our launch</Row>
        <Row kind="Note">Talk outline: hiring your first designer</Row>
        <Row kind="Memory">Runs a small design studio for health startups</Row>
        <Row kind="Memory">Writes for founders who are not designers</Row>
      </ul>
    </Sheet>
  );
}

export function DraftSheet() {
  return (
    <Sheet label="Draft">
      <div className="mt-5 space-y-4 text-[16px] leading-[1.6] text-text">
        <p>
          <del className="text-text-3 decoration-[var(--accent-text)]">We are thrilled to announce a new pricing page.</del>{" "}
          <ins className="rounded-[3px] bg-accent-wash px-1 no-underline">Last week we deleted one line from our pricing page.</ins>
        </p>
        <p>It was the line we were proudest of. It was also the one nobody understood.</p>
        <p className="text-text-2">Here is what we wrote instead, and why it worked.</p>
      </div>
      <div className="mt-7 space-y-2.5 border-t border-line-3 pt-5 text-[14px]">
        <p className="ml-auto w-fit max-w-[85%] rounded-[14px] rounded-br-[4px] bg-accent px-4 py-2.5 text-on-accent">Make the opening less like an announcement.</p>
        <p className="w-fit max-w-[85%] rounded-[14px] rounded-bl-[4px] border border-line-3 px-4 py-2.5 text-text-soft">Done. It now opens with what you did, not with the news.</p>
      </div>
    </Sheet>
  );
}

export function IdeasSheet() {
  const ideas: Array<[string, string]> = [
    ["The hire you put off for too long", "From your note on hiring"],
    ["What a pricing change taught you about your customers", "From your launch post"],
    ["A mistake you would warn another founder about", "From your memories"],
  ];
  return (
    <Sheet label="Ideas for you">
      <ul className="mt-4">
        {ideas.map(([title, from]) => (
          <li key={title} className="border-t border-line-3 py-4 first:border-t-0">
            <p className="type-card-title text-text">{title}</p>
            <p className="mt-1.5 text-[13px] text-text-3">{from}</p>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}
