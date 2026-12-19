import type { CSSProperties, ReactNode } from "react";
import { cn } from "@brandloop/ui";
import { Check, ChevronRight, Copy, Globe, Image as ImageIcon, MessageSquareText, Newspaper, Plus, Repeat2, Send, SquarePlay, ThumbsUp, TriangleAlert, X } from "lucide-react";
import { Spot } from "@/components/art/spot";
import { Swipe } from "./swipe";

/*
 * The pictures on the home page. Two kinds: things as they look on LinkedIn (a feed post, the box a post is started
 * in, a profile, a document carousel) and things as they look in the product (style, knowledge, ideas, the chat).
 * None of it carries LinkedIn's name or mark, and every word in them is an example written for the page.
 */

/** A sheet on the desk: a plain picture of one part of the product. */
function Sheet({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn("coast-sheet p-6 sm:p-7", className)}>
      <p className="coast-eyebrow !text-[11px] !text-text-3">{label}</p>
      {children}
    </div>
  );
}

function Row({ kind, children, className }: { kind: string; children: ReactNode; className?: string }) {
  return (
    <li className={cn("flex items-baseline gap-4 border-t border-line-3 py-3 first:border-t-0 max-sm:gap-3", className)}>
      <span className="w-[76px] shrink-0 text-[11.5px] font-medium uppercase tracking-[0.12em] text-text-3 max-sm:w-[64px] max-sm:text-[10.5px]">{kind}</span>
      <span className="text-[14.5px] leading-snug text-text">{children}</span>
    </li>
  );
}

/** The row under a feed post: the four things a reader can do with it. */
function Actions({ compact }: { compact?: boolean }) {
  const items = [
    [ThumbsUp, "Like"],
    [MessageSquareText, "Comment"],
    [Repeat2, "Repost"],
    [Send, "Send"],
  ] as const;
  return (
    <div aria-hidden="true" className={cn("flex justify-between border-t border-line-3 font-medium text-text-3", compact ? "mt-2.5 pt-2 text-[10.5px]" : "mt-5 pt-3 text-[12.5px] max-sm:text-[11.5px]")}>
      {items.map(([Icon, label]) => (
        <span key={label} className={cn("inline-flex items-center gap-1.5", !compact && "max-sm:gap-1")}>
          <Icon className={compact ? "size-3" : "size-4 max-sm:size-3.5"} strokeWidth={1.6} />
          {label}
        </span>
      ))}
    </div>
  );
}

/** Who wrote a feed post: a round picture (a wash of ink with an initial, not a photograph of anyone), the name, how you know them, a line about them. */
function Author({ name, sub, initial, degree = "1st", compact }: { name: string; sub: string; initial: string; degree?: string; compact?: boolean }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <span aria-hidden="true" className={cn("coast-avatar", compact && "coast-avatar--small")}>
        {initial}
      </span>
      <div className="min-w-0">
        <p className={cn("truncate font-semibold leading-tight text-text", compact ? "text-[12px]" : "text-[14.5px]")}>
          {name}
          <span className="font-normal text-text-3"> &middot; {degree}</span>
        </p>
        <p className={cn("truncate text-text-3", compact ? "text-[10.5px]" : "mt-0.5 text-[12.5px]")}>{sub}</p>
        {!compact && (
          <p className="mt-0.5 flex items-center gap-1 text-[12px] text-text-3">
            Just now
            <span aria-hidden="true">&middot;</span>
            <Globe aria-hidden="true" className="size-3" strokeWidth={1.6} />
          </p>
        )}
      </div>
    </div>
  );
}

/**
 * A post as it looks in a LinkedIn feed: who wrote it, the words, and the row of things a reader can do with it. Every
 * one of these on the site is an example written for the page, and says so in its corner. `foot`: something of the
 * product's own under the post, inside the card.
 */
export function PostCard({ name, sub, initial, degree, tag = "Example", children, foot, className }: { name: string; sub: string; initial: string; degree?: string; tag?: string; children: ReactNode; foot?: ReactNode; className?: string }) {
  return (
    <article className={cn("coast-sheet coast-post p-5 sm:p-6", className)}>
      <div className="flex items-center justify-between gap-3">
        <p className="coast-eyebrow !text-[11px] !text-text-3">LinkedIn preview</p>
        <span className="coast-tag">{tag}</span>
      </div>
      <header className="mt-4">
        <Author name={name} sub={sub} initial={initial} degree={degree} />
      </header>
      <div className="coast-post__body mt-4 space-y-3 text-[15px] leading-[1.55] text-text">{children}</div>
      <Actions />
      {foot}
    </article>
  );
}

/** A small feed post: the author row, something in the middle, the action row. */
function MiniPost({ name = "A studio founder", sub = "Example post", initial = "S", degree, children, className, style }: { name?: string; sub?: string; initial?: string; degree?: string; children: ReactNode; className?: string; style?: CSSProperties }) {
  return (
    <div className={cn("coast-mini w-full max-w-[300px]", className)} style={style}>
      <Author compact name={name} sub={sub} initial={initial} degree={degree} />
      {children}
      <Actions compact />
    </div>
  );
}

/** The box at the top of a LinkedIn feed, where every post begins. `brief`: on a phone, the box alone. */
function Composer({ brief }: { brief?: boolean }) {
  const kinds = [
    [ImageIcon, "Photo"],
    [SquarePlay, "Video"],
    [Newspaper, "Write article"],
  ] as const;
  return (
    <div className="coast-sheet p-4 sm:p-5">
      <div className="flex items-center gap-3">
        <span className="coast-avatar">Y</span>
        <span className="coast-field">
          Start a post
          <span className="coast-caret" />
        </span>
      </div>
      <div className={cn("mt-3 flex justify-around text-[12.5px] font-medium text-text-3", brief && "max-sm:hidden")}>
        {kinds.map(([Icon, label]) => (
          <span key={label} className="inline-flex items-center gap-1.5">
            <Icon className="size-4" strokeWidth={1.6} />
            {label}
          </span>
        ))}
      </div>
    </div>
  );
}

/** Words underlined in pen: what the product noticed. */
function Noticed({ children }: { children: ReactNode }) {
  return <span className="coast-noticed">{children}</span>;
}

/** The trouble, drawn: the same post, three times over, from three different people. */
export function SameyPosts({ className }: { className?: string }) {
  const posts: Array<[string, string, string]> = [
    ["A founder", "F", "I\u2019m thrilled to announce\u2026"],
    ["A consultant", "C", "I\u2019m excited to share\u2026"],
    ["An engineer", "E", "I\u2019m humbled to announce\u2026"],
  ];
  return (
    <div aria-hidden="true" className={cn("coast-samey", className)}>
      {posts.map(([name, initial, line], i) => (
        <MiniPost key={name} name={name} sub="Written from a blank prompt" initial={initial} className="coast-samey__post" style={{ "--i": i } as CSSProperties}>
          <p className="mt-2.5 text-[12px] leading-snug text-text-2">
            <span className="coast-tired">{line}</span>
          </p>
          <span className="coast-bars" style={{ "--n": 2 } as CSSProperties} />
        </MiniPost>
      ))}
    </div>
  );
}

/*
 * The five steps. On a phone each is one card of a row that is swiped, and is shown whole: so each sheet has a
 * shorter form there (`max-sm:` classes), with the parts that say least left out. The row gives all five pictures
 * one height there (coast.css, "Rows to swipe"), and each sheet fills it, taking up the slack where it shows least:
 * above the rules, in the cover, under the ideas, above the chat, above the buttons.
 */

/** Step one: two of your own posts, read for how you write, and what comes out of that. */
export function VoiceSheet() {
  const rules = ["Plain words over jargon", "Short paragraphs", "No hashtags", "Never ends on a question for likes"];
  return (
    <div className="grid items-center gap-x-5 gap-y-6 max-sm:items-stretch sm:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <div className="coast-stack max-sm:hidden">
        <MiniPost name="You" sub="A post you wrote" initial="Y" degree="You" className="coast-stack__back">
          <p className="mt-2.5 text-[12px] leading-snug text-text">
            <Noticed>I was wrong about pricing.</Noticed> For two years.
          </p>
        </MiniPost>
        <MiniPost name="You" sub="A post you wrote" initial="Y" degree="You" className="coast-stack__front">
          <p className="mt-2.5 text-[12px] leading-snug text-text">
            <Noticed>Last spring we lost our biggest client.</Noticed> Here is what I did the next morning. <Noticed>It was not clever.</Noticed>
          </p>
        </MiniPost>
        <p className="type-hand mt-3 pl-2 text-accent-text">how you open, what you never say</p>
      </div>
      <Sheet label="Writing style" className="!p-6 max-sm:flex max-sm:flex-col">
        <p className="type-panel-title mt-4 max-w-[20ch] italic text-text">Direct, a little dry, and always with an example.</p>
        {/* On a phone the two posts beside the sheet are left out, and what was read in them is told here. */}
        <div className="mt-5 sm:hidden">
          <p className="text-[12.5px] font-medium text-text-3">Noticed in your posts</p>
          <p className="mt-2 text-[13.5px] leading-normal text-text">
            <Noticed>I was wrong about pricing.</Noticed> For two years. <Noticed>It was not clever.</Noticed>
          </p>
        </div>
        <div className="pt-5 max-sm:mt-auto">
          <p className="text-[12.5px] font-medium text-text-3">Your rules</p>
          <ul className="mt-2.5 flex flex-wrap gap-1.5">
            {rules.map((r, i) => (
              <li key={r} className={cn("coast-seq rounded-pill border border-line-control px-3 py-1 text-[12.5px] text-text-soft", i === rules.length - 1 && "max-sm:hidden")} style={{ "--seq": 300 + i * 140 } as CSSProperties}>
                {r}
              </li>
            ))}
          </ul>
        </div>
      </Sheet>
    </div>
  );
}

/** Step two: what the product keeps about you, set out the way a profile is, under one of the harbour drawings. */
export function MaterialSheet() {
  return (
    <div className="coast-sheet overflow-hidden max-sm:flex max-sm:flex-col">
      <div className="coast-cover max-sm:!h-auto max-sm:!min-h-[68px] max-sm:flex-1">
        <Spot name="yachts" width="150px" reveal={false} className="!absolute bottom-[-8px] right-[9%] max-sm:!w-[112px]" />
      </div>
      <div className="px-6 pb-6 sm:px-7">
        <span className="coast-avatar coast-avatar--large -mt-9">S</span>
        <div className="mt-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 max-sm:gap-x-2">
          <p className="text-[17px] font-semibold leading-tight text-text max-sm:text-[16px]">A studio founder</p>
          <span className="coast-tag">Example</span>
        </div>
        <p className="mt-1 text-[13.5px] text-text-2 max-sm:hidden">Founder of a small design studio for health startups</p>
        <p className="coast-eyebrow mt-6 !text-[11px] !text-text-3 max-sm:mt-5">Knowledge and memories</p>
        <ul className="mt-2">
          <Row kind="Note">What we learned when we changed our pricing</Row>
          <Row kind="Web page">The post that announced our launch</Row>
          <Row kind="Memory" className="max-sm:hidden">
            Writes for founders who are not designers
          </Row>
          <Row kind="Memory">No hashtags, ever</Row>
        </ul>
      </div>
    </div>
  );
}

/** Step three: the empty box every post starts in, and three things to put in it. */
export function IdeasSheet() {
  const ideas: Array<[string, string]> = [
    ["The hire you put off for too long", "From your note on hiring"],
    ["What a pricing change taught you about your customers", "From your launch post"],
    ["A mistake you would warn another founder about", "From your memories"],
  ];
  return (
    <div className="max-sm:flex max-sm:flex-col">
      <Composer brief />
      <p aria-hidden="true" className="type-hand my-3 pl-4 text-accent-text max-sm:hidden">
        nothing to say? start from one of these
      </p>
      <Sheet label="Ideas for you" className="!pb-3 max-sm:mt-3 max-sm:flex-1">
        <ul className="mt-3">
          {ideas.map(([title, from], i) => (
            <li key={title} className={cn("coast-seq relative flex items-center justify-between gap-4 border-t border-line-3 py-3.5 first:border-t-0", i === ideas.length - 1 && "max-sm:hidden")} style={{ "--seq": 200 + i * 160 } as CSSProperties}>
              <span className="max-sm:w-full">
                <span className="type-card-title block text-text">{title}</span>
                <span className="mt-1 block text-[12.5px] text-text-3 max-sm:mt-2.5 max-sm:pr-24">{from}</span>
              </span>
              <span className="shrink-0 rounded-pill border border-line-control px-3 py-1 text-[12px] font-medium text-text-soft max-sm:absolute max-sm:bottom-2.5 max-sm:right-0">Write this</span>
            </li>
          ))}
        </ul>
      </Sheet>
    </div>
  );
}

/** Step four: the conversation on one side, the post as LinkedIn will show it on the other. */
export function DraftSheet() {
  return (
    <div className="coast-sheet grid overflow-hidden max-sm:grid-rows-[1fr_auto] sm:grid-cols-[minmax(0,4fr)_minmax(0,6fr)]">
      <div className="flex flex-col justify-end gap-2.5 border-b border-line-3 p-5 text-[13px] leading-snug sm:border-b-0 sm:border-r">
        <p className="coast-eyebrow mb-auto !text-[11px] !text-text-3">Chat</p>
        <p className="ml-auto w-fit max-w-[92%] rounded-[13px] rounded-br-[4px] bg-accent px-3.5 py-2 text-on-accent max-sm:hidden">Write about the line we cut from the pricing page.</p>
        <p className="w-fit max-w-[92%] rounded-[13px] rounded-bl-[4px] border border-line-3 px-3.5 py-2 text-text-soft max-sm:hidden">Here is a first draft, in your voice.</p>
        <p className="coast-seq ml-auto w-fit max-w-[92%] rounded-[13px] rounded-br-[4px] bg-accent px-3.5 py-2 text-on-accent" style={{ "--seq": 300 } as CSSProperties}>
          Make the opening less like an announcement.
        </p>
        <p className="coast-seq w-fit max-w-[92%] rounded-[13px] rounded-bl-[4px] border border-line-3 px-3.5 py-2 text-text-soft" style={{ "--seq": 1700 } as CSSProperties}>
          Done. It opens with what you did now.
        </p>
      </div>
      <div className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <p className="coast-eyebrow whitespace-nowrap !text-[11px] !text-text-3">Post preview</p>
          <span aria-hidden="true" className="-ml-2 flex items-center gap-0.5 whitespace-nowrap text-[11.5px] font-medium text-text-3 sm:ml-0">
            <span className="px-2 py-1">Mobile</span>
            <span className="rounded-[7px] bg-accent-wash px-2 py-1 text-accent-text">Desktop</span>
            <span className="px-2 py-1">Hook only</span>
          </span>
        </div>
        <div className="mt-4 max-sm:hidden">
          <Author name="You" sub="Founder of a small design studio" initial="Y" degree="You" />
        </div>
        <div className="mt-3.5 space-y-2.5 text-[14px] leading-[1.55] text-text">
          <p>
            <del className="coast-strike text-text-3">We are thrilled to announce a new pricing page.</del>{" "}
            <ins className="coast-seq rounded-[3px] bg-accent-wash px-1 no-underline" style={{ "--seq": 1100 } as CSSProperties}>
              Last week we deleted one line from our pricing page.
            </ins>
          </p>
          <p className="max-sm:hidden">It was the line we were proudest of. It was also the one nobody understood.</p>
          <p className="text-text-3">&hellip;more</p>
        </div>
        <div className="max-sm:hidden">
          <Actions />
        </div>
      </div>
    </div>
  );
}

/** Step five: the finished post, and the one thing left to do with it. */
export function FinalSheet() {
  const pill = "coast-seq inline-flex items-center gap-2 whitespace-nowrap rounded-pill font-medium";
  const buttons = (size: string) => (
    <>
      <span className={cn(pill, size, "bg-accent text-on-accent")} style={{ "--seq": 500 } as CSSProperties}>
        <Copy className="size-4" strokeWidth={1.7} />
        Copy post
      </span>
      <span className={cn(pill, size, "border border-line-control text-text")} style={{ "--seq": 900 } as CSSProperties}>
        <Check className="size-4" strokeWidth={1.8} />
        Mark as posted
      </span>
    </>
  );
  return (
    <div className="max-sm:grid">
      <PostCard
        name="You"
        sub="Founder of a small design studio"
        initial="Y"
        degree="You"
        className="max-sm:flex max-sm:flex-col"
        // On a phone the two buttons stand inside the card, at its foot, so that this card ends where the others do.
        foot={
          <div aria-hidden="true" className="mt-auto flex flex-wrap items-center gap-1.5 pt-4 sm:hidden">
            {buttons("h-9 !gap-1.5 px-2.5 text-[12px]")}
          </div>
        }
      >
        <p>Last week we deleted one line from our pricing page.</p>
        <p>It was the line we were proudest of. It was also the one nobody understood.</p>
        <p className="max-sm:hidden">So we cut it and wrote what it costs for each person. Fewer questions since. Nobody misses the line but us.</p>
      </PostCard>
      <div aria-hidden="true" className="mt-4 flex flex-wrap items-center justify-end gap-x-4 gap-y-2 max-sm:hidden">
        <span className="type-hand text-accent-text">reads like you? then it is ready</span>
        {buttons("h-10 px-5 text-[14px]")}
      </div>
    </div>
  );
}

/** One more thing on the desk: a small picture of it as it looks on LinkedIn or in the app, its name and a line about it. */
export function Tile({ title, body, children, delay = 0 }: { title: string; body: string; children: ReactNode; delay?: number }) {
  return (
    <div className="coast-tile" data-reveal style={{ "--reveal-delay": `${delay}ms` } as CSSProperties}>
      <div className="coast-tile__view" aria-hidden="true">
        {children}
      </div>
      <h3 className="type-card-title mt-6 text-text">{title}</h3>
      <p className="type-body mt-2 text-text-2">{body}</p>
    </div>
  );
}

/** A template: the parts of a post that works, named, with the opening already filled in. */
export function TemplatesView() {
  const parts: Array<[string, ReactNode]> = [
    ["Hook", <span key="h" className="text-text">The line we were proudest of was the one nobody understood.</span>],
    ["Story", <span key="s" className="coast-bars" style={{ "--n": 2 } as CSSProperties} />],
    ["Lesson", <span key="l" className="coast-bars" style={{ "--n": 1 } as CSSProperties} />],
  ];
  return (
    <MiniPost>
      <ul className="mt-3 space-y-2 text-[11.5px] leading-snug">
        {parts.map(([k, v]) => (
          <li key={k} className="flex items-start gap-2.5">
            <span className="coast-part">{k}</span>
            <span className="min-w-0 flex-1 pt-px">{v}</span>
          </li>
        ))}
      </ul>
    </MiniPost>
  );
}

/** A carousel, as LinkedIn shows a document: one slide in view, the next ones waiting, a page count underneath. */
export function CarouselView() {
  const slides = ["The line we cut", "Why nobody understood it", "What we wrote instead", "What changed"];
  return (
    <MiniPost>
      <div className="coast-deck mt-3">
        <div className="coast-deck__row">
          {slides.map((t, i) => (
            <div key={t} className="coast-slide" data-first={i === 0}>
              <span>{t}</span>
              <span className="coast-slide__foot">{i === 0 ? "Swipe" : "A studio founder"}</span>
            </div>
          ))}
        </div>
        <span className="coast-deck__next">
          <ChevronRight className="size-3.5" strokeWidth={2} />
        </span>
        <div className="coast-deck__bar">
          <span>The line we cut</span>
          <span>1 / 4</span>
        </div>
      </div>
    </MiniPost>
  );
}

/** A post with a picture: here one of the page's own harbour drawings, standing in for an image in your colours. */
export function ImageView() {
  return (
    <MiniPost>
      <p className="mt-2.5 text-[11.5px] leading-snug text-text">The office we could not afford, and why we took it anyway.</p>
      <div className="mt-2 flex h-[76px] items-end justify-center overflow-hidden rounded-[7px] bg-accent-wash">
        <Spot name="quay" width="108px" reveal={false} />
      </div>
    </MiniPost>
  );
}

/** Openings: a few first lines to choose between, one chosen. */
export function HooksView() {
  const hooks = ["Last week we deleted one line from our pricing page.", "Our proudest sentence was the one nobody understood.", "Three customers asked the same question. We ignored all three."];
  return (
    <ul className="w-full max-w-[300px] space-y-1.5 text-[12px] leading-snug">
      {hooks.map((h, i) => (
        <li key={h} className={cn("flex items-start gap-2.5 rounded-[9px] border px-3 py-2", i === 0 ? "border-[var(--accent-wash-line)] bg-accent-wash text-text" : "border-line-3 text-text-2")}>
          <span className={cn("mt-0.5 grid size-3.5 shrink-0 place-items-center rounded-full border", i === 0 ? "border-[var(--accent-text)] bg-[var(--accent-text)] text-[var(--ground)]" : "border-line-control")}>{i === 0 && <Check className="size-2.5" strokeWidth={3} />}</span>
          {h}
        </li>
      ))}
    </ul>
  );
}

/** A review: what holds, and the one thing to look at again. */
export function ReviewView() {
  const checks: Array<[boolean, string]> = [
    [true, "Opens with what happened"],
    [true, "Sounds like your other posts"],
    [true, "Within LinkedIn\u2019s length limit"],
    [false, "Ends on a question for likes"],
  ];
  return (
    <ul className="w-full max-w-[300px] text-[12.5px]">
      {checks.map(([ok, label]) => (
        <li key={label} className="flex items-center gap-2.5 border-t border-line-3 py-2.5 first:border-t-0">
          {ok ? <Check className="size-4 shrink-0 text-accent-text" strokeWidth={2} /> : <TriangleAlert className="size-4 shrink-0 text-[var(--lamp)]" strokeWidth={1.8} />}
          <span className={ok ? "text-text" : "font-medium text-text"}>{label}</span>
          {!ok && <span className="ml-auto rounded-pill border border-line-control px-2 py-0.5 text-[11px] text-text-soft">Fix</span>}
        </li>
      ))}
    </ul>
  );
}

/** Profiles: each one a person or a brand, with a voice of its own. */
export function ProfilesView() {
  const profiles: Array<[string, string, string, boolean]> = [
    ["Y", "You", "Direct, a little dry", true],
    ["S", "The studio", "Warm and plain", false],
  ];
  return (
    <ul className="w-full max-w-[300px] space-y-1.5 text-[12.5px]">
      {profiles.map(([initial, name, voice, on]) => (
        <li key={name} className={cn("flex items-center gap-3 rounded-[10px] border px-3 py-2", on ? "border-[var(--accent-wash-line)] bg-accent-wash" : "border-line-3")}>
          <span className="coast-avatar coast-avatar--small">{initial}</span>
          <span className="min-w-0">
            <span className="block font-semibold leading-tight text-text">{name}</span>
            <span className="block text-[11px] text-text-2">{voice}</span>
          </span>
          {on && <Check className="ml-auto size-4 text-accent-text" strokeWidth={2} />}
        </li>
      ))}
      <li className="flex items-center gap-3 rounded-[10px] border border-dashed border-line-control px-3 py-2 text-text-3">
        <span className="grid size-[26px] place-items-center rounded-full border border-dashed border-line-control">
          <Plus className="size-3.5" strokeWidth={1.8} />
        </span>
        Add a profile
      </li>
    </ul>
  );
}

export function MemoriesView() {
  return (
    <div className="w-full max-w-[300px] text-[12px]">
      <p className="ml-auto w-fit max-w-[88%] rounded-[12px] rounded-br-[4px] bg-accent px-3 py-2 text-on-accent">No hashtags. I never use them.</p>
      <p className="mt-2 flex items-center gap-1.5 text-[11px] text-text-3">
        <Check className="size-3.5 text-accent-text" strokeWidth={2} />
        Saved to memories
      </p>
      <ul className="mt-3 flex flex-wrap gap-1.5">
        {["Runs a small design studio", "Writes for founders", "No hashtags, ever"].map((m) => (
          <li key={m} className="rounded-pill border border-line-control px-2.5 py-1 text-text-soft">
            {m}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function StrategyView() {
  const rows: Array<[string, string]> = [
    ["Writes for", "Founders who are not designers"],
    ["Known for", "Plain talk about pricing"],
    ["This week", "One story, one lesson"],
  ];
  return (
    <dl className="w-full text-[13.5px]">
      {rows.map(([k, v]) => (
        <div key={k} className="flex items-baseline gap-4 border-t border-line-3 py-2.5 first:border-t-0">
          <dt className="w-[74px] shrink-0 text-[11.5px] font-medium uppercase tracking-[0.1em] text-text-3">{k}</dt>
          <dd className="text-text">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

export function BoardView() {
  const cols: Array<[string, string[]]> = [
    ["Ideas", ["The hire we put off", "A mistake to warn about"]],
    ["Drafts", ["The line we cut"]],
    ["Ready", ["Why we raised prices"]],
  ];
  return (
    <div className="grid w-full grid-cols-3 gap-2.5 text-[12px]">
      {cols.map(([name, cards]) => (
        <div key={name}>
          <p className="font-medium uppercase tracking-[0.1em] text-text-3">{name}</p>
          <div className="mt-2 space-y-1.5">
            {cards.map((c) => (
              <p key={c} className="rounded-[8px] border border-line-3 bg-ground px-2 py-1.5 leading-snug text-text-soft">
                {c}
              </p>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

const COMPARE: Array<[string, string, string]> = [
  ["Sounds like", "Everyone", "You"],
  ["Your facts", "Only what you paste in again", "Kept in your knowledge base and memories"],
  ["Your rules", "Repeated in every prompt", "Set once, followed in every draft"],
  ["Your drafts", "Scattered through a chat", "In one place, with their earlier versions"],
];

/**
 * A chatbot and this product as two desks, side by side. At the top of each, what it starts from: an empty prompt on
 * one, your voice, notes and past posts on the other. Under that, the four things that follow from it.
 */
export function Compare({ brand }: { brand: string }) {
  return (
    <Swipe label={`A chatbot and ${brand}, side by side`} className="coast-versus">
      <section className="coast-versus__side coast-versus__side--plain" aria-label="A chatbot">
        <Spot name="sails" width="clamp(120px, 11vw, 164px)" reveal={false} className="!absolute bottom-full right-[9%] translate-y-[30%]" />
        <p className="coast-eyebrow !text-[11px] !text-text-3">The usual way</p>
        <h4 className="type-page-title mt-2 text-text-2">A chatbot</h4>
        <p className="mt-6 text-[11.5px] font-medium uppercase tracking-[0.14em] text-text-3">Starts from</p>
        <div aria-hidden="true" className="coast-field mt-2.5 !flex-none">
          <span className="coast-caret !ml-0" />
        </div>
        <p className="mt-2 text-[13.5px] text-text-2">A blank prompt, every time.</p>
        <dl className="mt-5">
          {COMPARE.map(([k, a]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>
                <X aria-hidden="true" className="size-4 shrink-0 text-text-3" strokeWidth={1.8} />
                {a}
              </dd>
            </div>
          ))}
        </dl>
      </section>
      <section className="coast-versus__side coast-versus__side--ours" aria-label={brand}>
        <Spot name="lantern" width="clamp(80px, 7.2vw, 104px)" strength={1} reveal={false} className="!absolute bottom-[calc(100%-10px)] right-[10%]" />
        <p className="coast-eyebrow !text-[11px]">Your own desk</p>
        <h4 className="type-page-title mt-2 italic text-accent-text">{brand}</h4>
        <p className="mt-6 text-[11.5px] font-medium uppercase tracking-[0.14em] text-text-3">Starts from</p>
        <ul className="mt-2.5 flex min-h-[44px] flex-wrap items-center gap-2 text-[13.5px] font-medium">
          {["Your voice", "Your notes", "Your past posts"].map((c, i) => (
            <li key={c} className="coast-seq rounded-pill border border-[var(--accent-wash-line)] bg-[var(--accent-wash)] px-3.5 py-2 text-text" style={{ "--seq": 200 + i * 160 } as CSSProperties}>
              {c}
            </li>
          ))}
        </ul>
        <p className="mt-2 text-[13.5px] text-text-2">What it knows about you before you type a word.</p>
        <dl className="mt-5">
          {COMPARE.map(([k, , b]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>
                <Check aria-hidden="true" className="size-4 shrink-0 text-accent-text" strokeWidth={2.2} />
                {b}
              </dd>
            </div>
          ))}
        </dl>
      </section>
    </Swipe>
  );
}
