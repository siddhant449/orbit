"use client";

import type { CSSProperties, KeyboardEvent, ReactNode } from "react";
import { useId, useState } from "react";
import { cn } from "@brandloop/ui";
import { PostCard } from "./sheets";

/** A cliché, marked the way an editor would mark it. */
function Tired({ children }: { children: ReactNode }) {
  return <span className="coast-tired">{children}</span>;
}

type Version = { id: string; tab: string; who: string; name: string; sub: string; initial: string; plain?: boolean; body: ReactNode[]; notes: string[] };

/** One idea (a studio simplified its pricing page), written four ways. Every post here is an example written for this page. */
const VERSIONS: Version[] = [
  {
    id: "prompt",
    tab: "From a blank prompt",
    who: "What a chatbot gives everyone",
    name: "Anyone at all",
    sub: "Written from a blank prompt",
    initial: "?",
    plain: true,
    body: [
      <>
        I&rsquo;m <Tired>thrilled to announce</Tired> that we have updated our pricing page!
      </>,
      <>
        <Tired>In today&rsquo;s fast-paced world</Tired>, clear pricing matters more than ever. Here are three key takeaways:
      </>,
      <>
        Simplicity is key.
        <br />
        Transparency builds trust.
        <br />
        Never stop iterating.
      </>,
      <>
        What do you think? <Tired>Let me know in the comments!</Tired> #pricing #startups #growth
      </>,
    ],
    notes: ["could be anyone\u2019s", "nothing actually happened", "asks for likes"],
  },
  {
    id: "dry",
    tab: "Dry and direct",
    who: "A studio founder",
    name: "A studio founder",
    sub: "Founder of a small design studio",
    initial: "S",
    body: [
      "Last week we deleted one line from our pricing page.",
      "It was the line we were proudest of. It was also the one nobody understood.",
      "Three customers had asked what it meant. We answered each by email and left the page alone.",
      "So we cut it and wrote what it costs for each person. Fewer questions since. Nobody misses the line but us.",
    ],
    notes: ["opens with what happened", "a detail from the notes", "ends the way they talk"],
  },
  {
    id: "warm",
    tab: "Warm, with a story",
    who: "A consultant",
    name: "A consultant",
    sub: "Independent consultant",
    initial: "C",
    body: [
      "On Tuesday a customer rang me, a little embarrassed. She had read our pricing page twice and still could not tell what she would pay.",
      "She was the third person to ask. The first two had written. I had replied kindly, and changed nothing.",
      "That evening we rewrote the page out loud, as if she were in the room.",
      "If people keep asking you the same question, the question is not the problem.",
    ],
    notes: ["starts with a person", "admits the mistake", "one line to keep"],
  },
  {
    id: "exact",
    tab: "Precise and plain",
    who: "An engineer",
    name: "An engineer",
    sub: "Engineer at a software company",
    initial: "E",
    body: [
      "We removed the phrase \u201cseats, pooled\u201d from our pricing page.",
      "Why: three support threads in one month asked what it meant. Each took two replies to settle.",
      "What replaced it: one sentence giving the price for each person, and one worked example for a team of five.",
      "Result so far: no pricing questions in the two weeks since. A small sample. We will keep watching it.",
    ],
    notes: ["says exactly what changed", "numbers from the notes", "claims no more than it knows"],
  },
];

/**
 * The same idea written four ways: once the way a blank prompt writes it for everyone, and three times in three
 * people's own voices. Choosing a version rewrites the post and the pen notes beside it.
 */
export function Showcase() {
  const [at, setAt] = useState(1);
  const uid = useId();
  const v = VERSIONS[at]!;

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.key === "ArrowDown" || e.key === "ArrowRight" ? 1 : e.key === "ArrowUp" || e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = (at + step + VERSIONS.length) % VERSIONS.length;
    setAt(next);
    const tab = document.getElementById(`${uid}-tab-${next}`);
    tab?.focus({ preventScroll: true });
    tab?.scrollIntoView({ block: "nearest", inline: "nearest" });
  };

  return (
    <div className="grid grid-cols-1 gap-x-16 gap-y-10 lg:grid-cols-12">
      <div className="min-w-0 lg:col-span-4">
        <div role="tablist" aria-label="Versions of the same post" aria-orientation="vertical" onKeyDown={onKey} className="coast-tabs">
          {VERSIONS.map((x, i) => (
            <button
              key={x.id}
              id={`${uid}-tab-${i}`}
              type="button"
              role="tab"
              aria-selected={i === at}
              aria-controls={`${uid}-panel`}
              tabIndex={i === at ? 0 : -1}
              onClick={(e) => {
                setAt(i);
                // On a phone the tabs are one row: bring a half-hidden tab fully into it.
                e.currentTarget.scrollIntoView({ block: "nearest", inline: "nearest" });
              }}
              className="coast-tab"
            >
              <span className="type-card-title block">{x.tab}</span>
              <span className="mt-1 block text-[13.5px] text-text-3">{x.who}</span>
            </button>
          ))}
        </div>
      </div>

      <div id={`${uid}-panel`} role="tabpanel" aria-labelledby={`${uid}-tab-${at}`} className="lg:col-span-8">
        <div key={v.id} className="grid items-center gap-x-8 gap-y-6 md:grid-cols-[minmax(0,1fr)_minmax(0,220px)]">
          <PostCard name={v.name} sub={v.sub} initial={v.initial} tag={v.plain ? "Generic" : "Example"} className={cn("coast-swap", v.plain && "coast-post--plain")}>
            {v.body.map((p, i) => (
              <p key={i} className="coast-swap__line" style={{ "--d": `${90 + i * 90}ms` } as CSSProperties}>
                {p}
              </p>
            ))}
          </PostCard>
          <ul className="coast-notes">
            {v.notes.map((n, i) => (
              <li key={n} className="coast-note" style={{ "--d": `${420 + i * 220}ms` } as CSSProperties}>
                <span className="type-hand">{n}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
