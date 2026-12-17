"use client";

import { useEffect, useState } from "react";
import { Wordmark } from "@/components/brand/wordmark";
import { ThemeFlip } from "@/components/theme/theme-flip";
import { Ink, InkLink } from "./ink";

const LINKS = [
  { id: "difference", label: "The difference" },
  { id: "how", label: "How it works" },
  { id: "inside", label: "What is inside" },
  { id: "questions", label: "Questions" },
];

/**
 * The home page's header. It stays at the top of the window: clear over the hero's drawing, then on a strip of paper
 * once the page has moved. The link for the part of the page being read is set darker than the rest, and the whole bar steps
 * out of the way while the night footer fills the screen.
 */
export function SiteHeader({ signIn, signUp }: { signIn: string; signUp: string }) {
  const [moved, setMoved] = useState(false);
  const [away, setAway] = useState(false);
  const [here, setHere] = useState<string | null>(null);

  useEffect(() => {
    const onScroll = () => setMoved(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });

    // The part of the page that lies across the middle of the window is the one being read.
    const spy = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) setHere(e.target.id);
          else setHere((id) => (id === e.target.id ? null : id));
        }
      },
      { rootMargin: "-48% 0px -50% 0px" },
    );
    for (const l of LINKS) {
      const el = document.getElementById(l.id);
      if (el) spy.observe(el);
    }
    const footer = document.querySelector("#coast > footer");
    const end = new IntersectionObserver((entries) => setAway(entries.some((e) => e.isIntersecting)), { rootMargin: "0px 0px -72% 0px" });
    if (footer) end.observe(footer);
    return () => {
      window.removeEventListener("scroll", onScroll);
      spy.disconnect();
      end.disconnect();
    };
  }, []);

  return (
    <header className="coast-header" data-moved={moved} data-away={away}>
      <div className="coast-wrap flex h-full items-center justify-between gap-6">
        <Wordmark />
        <nav aria-label="On this page" className="coast-nav hidden items-center lg:flex">
          {LINKS.map((l) => (
            <a key={l.id} href={`#${l.id}`} aria-current={here === l.id ? "location" : undefined} className="coast-nav__link ink ink--quiet">
              <Ink />
              {l.label}
            </a>
          ))}
        </nav>
        <div className="flex items-center gap-1 sm:gap-2.5">
          <ThemeFlip />
          <InkLink href={signIn} look="quiet" size="sm">
            Sign in
          </InkLink>
          <InkLink href={signUp} size="sm" className="coast-header__start ml-1.5 hidden sm:inline-flex">
            Start writing
          </InkLink>
        </div>
      </div>
    </header>
  );
}
