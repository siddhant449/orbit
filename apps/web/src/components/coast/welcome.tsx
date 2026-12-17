import type { CSSProperties, ReactNode } from "react";
import Link from "next/link";
import { cn } from "@brandloop/ui";
import { BoilFilter } from "@/components/art/boil";
import { Pier } from "@/components/art/pier";
import { Plate } from "@/components/art/plate";
import { ScrollFx } from "@/components/art/scroll-fx";
import { ThemeFlip } from "@/components/theme/theme-flip";
import { DraftSheet, IdeasSheet, MaterialSheet, VoiceSheet } from "./sheets";

const SIGN_IN = "/sign-in";
const SIGN_UP = "/sign-up";

const vars = (v: Record<string, string | number>) => v as CSSProperties;

const STEPS = [
  { when: "First", title: "Teach it your voice", body: "Share a few things you have written. Orbit reads how you open, how long your sentences run and the words you never use." },
  { when: "Then", title: "Give it your material", body: "Add notes and web pages. Drafts are built from what you actually know, not from filler." },
  { when: "Together", title: "Write the post", body: "Ask for a draft, then push back. Tighten a line, change the angle, try another opening, until it reads like yours." },
];

const PEOPLE = [
  { who: "Founders", body: "Say what you are building, and why, without sounding like a press release." },
  { who: "Consultants and freelancers", body: "Turn the work you do for clients into posts that bring the next one." },
  { who: "Specialists", body: "Explain what you know in plain words, in a tone that is recognisably yours." },
];

const QUESTIONS: Array<[string, string]> = [
  ["Does Orbit post to LinkedIn for me?", "No. Orbit writes with you. When a post is ready you copy it and publish it on LinkedIn yourself."],
  ["Will it really sound like me?", "That is the whole idea. Orbit learns from the writing you share and from the rules you set, and you can correct it whenever a line sounds wrong."],
  ["What do I need to get started?", "A few posts or paragraphs you have written, and something you want to say. Notes and web pages make drafts better, but you can add them later."],
  ["How is this different from asking a chatbot?", "A chatbot starts from nothing every time. Orbit keeps your voice, your notes and your posts in one place, so every draft starts from you."],
  ["Can it make carousels and images?", "Yes. You can turn a post into a carousel, or add an image in your own colours."],
];

function Wordmark() {
  return (
    <Link href="/" className="type-wordmark text-text" aria-label="Orbit home">
      Orbit
    </Link>
  );
}

function StartButton({ className }: { className?: string }) {
  return (
    <Link href={SIGN_UP} className={cn("orbit-transition inline-flex h-12 items-center rounded-pill bg-accent px-7 text-[15px] font-medium text-on-accent hover:bg-accent-hover", className)}>
      Start writing
    </Link>
  );
}

/** A museum label: who drew it, what and when. */
function Caption({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cn("font-display text-[13px] italic text-text-3", className)}>{children}</p>;
}

/** A plate that runs the full width of the page, centred, never narrower than `min` so it stays legible on a phone. */
function Band({ src, ratio, min, height, fade, drift, className, strength }: { src: string; ratio: [number, number]; min: number; height: string; fade?: string; drift?: number; className?: string; strength?: number }) {
  return (
    <div aria-hidden="true" className={cn("relative overflow-hidden", className)} style={{ height }}>
      <div className="absolute left-1/2 top-0 -translate-x-1/2" style={{ width: `max(106%, ${min}px)`, aspectRatio: `${ratio[0]} / ${ratio[1]}` }}>
        <div data-drift className="absolute inset-0" style={vars({ "--dx": `${drift ?? 0}px` })}>
          <Plate src={`/art/${src}.webp`} src2x={`/art/${src}-2x.webp`} style={vars({ ...(fade ? { "--plate-fade": fade } : {}), ...(strength ? { "--plate-strength": strength } : {}) })} />
        </div>
      </div>
    </div>
  );
}

function Feature({ title, body, flip, children }: { title: string; body: string; flip?: boolean; children: ReactNode }) {
  return (
    <div className="grid items-center gap-10 py-[6vh] lg:grid-cols-12 lg:gap-x-16 lg:py-[9vh]">
      <div className={cn("lg:col-span-5", flip && "lg:order-2 lg:col-start-8")} data-reveal>
        <h3 className="type-page-title text-text">{title}</h3>
        <p className="type-lead mt-5 max-w-[42ch] text-text-2">{body}</p>
      </div>
      <div className={cn("lg:col-span-6", flip ? "lg:order-1" : "lg:col-start-7")} data-reveal style={vars({ "--reveal-delay": "120ms" })}>
        {children}
      </div>
    </div>
  );
}

/**
 * The public home page. The pictures are real drawings and prints of the Channel and Mediterranean coasts, printed in
 * one ink; the page walks along that coast as it scrolls. Nothing here claims customers, numbers or features Orbit lacks.
 */
export function Welcome() {
  return (
    <div id="coast" className="coast-paper min-h-svh">
      <BoilFilter />
      <ScrollFx root="coast" />

      <header className="coast-wrap relative z-20 flex h-20 items-center justify-between gap-6">
          <Wordmark />
          <nav aria-label="On this page" className="hidden items-center gap-9 text-[14.5px] text-text-2 md:flex">
            <a className="orbit-transition hover:text-text" href="#how">How it works</a>
            <a className="orbit-transition hover:text-text" href="#inside">What is inside</a>
            <a className="orbit-transition hover:text-text" href="#questions">Questions</a>
          </nav>
          <div className="flex items-center gap-1.5 sm:gap-3">
            <ThemeFlip />
            <Link href={SIGN_IN} className="orbit-transition inline-flex h-10 items-center rounded-pill border border-line-control bg-ground px-5 text-[14px] font-medium text-text hover:border-text">
              Sign in
            </Link>
          </div>
      </header>

      <main>
      {/* The pier light. The words sit in the drawing's open sky, and the drawing runs up behind the header. */}
      <section aria-label="Orbit" className="relative -mt-20 flex min-h-[max(100svh,760px)] flex-col overflow-hidden pt-20">
        <Pier className="bottom-0 left-[-16%] w-[132%] md:left-[-4%] md:w-[108%] lg:left-auto lg:right-0 lg:h-[86%] lg:w-auto" />
        <div className="coast-wrap relative z-10 flex flex-1 flex-col pb-[86vw] pt-8 md:pb-[72vw] lg:justify-center lg:pb-[13svh] lg:pt-0">
          <div className="max-w-[620px]">
            <p className="coast-eyebrow">A writing desk for LinkedIn</p>
            <h1 className="type-display mt-6 text-text">
              Posts that sound like{" "}
              <span className="relative inline-block">
                <em>you</em>
                <svg aria-hidden="true" className="absolute -bottom-[0.02em] left-0 h-[0.16em] w-full overflow-visible" viewBox="0 0 100 12" preserveAspectRatio="none">
                  <path className="art-draw" pathLength="1" d="M2 8 C 18 3, 36 10, 56 6 S 88 4, 98 7" strokeWidth="2.2" vectorEffect="non-scaling-stroke" />
                </svg>
              </span>{" "}
              wrote them.
            </h1>
            <p className="type-lead mt-7 max-w-[44ch] text-text-2">Orbit learns your voice from your own writing and drafts LinkedIn posts you can stand behind.</p>
            <div className="mt-9 flex flex-wrap items-center gap-x-7 gap-y-4">
              <StartButton />
              <a href="#how" className="orbit-transition text-[15px] font-medium text-text underline decoration-[var(--line-control)] underline-offset-[6px] hover:decoration-[var(--text)]">
                See how it works
              </a>
            </div>
          </div>
          <Caption className="absolute bottom-5 left-[clamp(20px,5vw,88px)] hidden lg:block">Edward William Cooke, Dieppe, West Pier, 1854</Caption>
        </div>
      </section>

      {/* Why: one sentence, and a fleet along the horizon. */}
      <section aria-labelledby="why" className="relative pt-[12vh]">
        <div className="coast-wrap grid gap-10 lg:grid-cols-12 lg:gap-x-16">
          <h2 id="why" className="type-section text-text lg:col-span-8" style={{ fontSize: "clamp(40px, 5.6vw, 88px)", lineHeight: 1.02 }} data-reveal>
            Most AI writing sounds like everyone. <em className="text-accent-text">Yours should sound like you on a good day.</em>
          </h2>
          <p className="type-lead self-end text-text-2 lg:col-span-4" data-reveal style={vars({ "--reveal-delay": "140ms" })}>
            A blank prompt knows nothing about you, so it writes for nobody in particular. Orbit starts from the other end: your writing, your notes, your opinions. The draft comes last.
          </p>
        </div>
        <Band src="fleet" ratio={[1400, 501]} min={920} height="max(36vw, 330px)" drift={-70} className="mt-[4vh]" />
        <div className="coast-wrap">
          <Caption className="-mt-6 text-right">James McNeill Whistler, The Turret Ship, 1887</Caption>
        </div>
      </section>

      {/* How it works, above the harbour town. */}
      <section id="how" aria-labelledby="how-title" className="relative scroll-mt-10 pt-[14vh]">
        <div className="coast-wrap">
          <p className="coast-eyebrow" data-reveal>How it works</p>
          <h2 id="how-title" className="type-section mt-5 max-w-[17ch] text-text" data-reveal>
            From a blank page to a post you would sign.
          </h2>
          <ol className="mt-14 grid gap-12 md:grid-cols-3 md:gap-x-14">
            {STEPS.map((s, i) => (
              <li key={s.title} data-reveal style={vars({ "--reveal-delay": `${i * 110}ms` })}>
                <div className="coast-rule" aria-hidden="true" />
                <p className="type-panel-title mt-6 italic text-accent-text">{s.when}</p>
                <h3 className="type-card-title mt-2 text-text">{s.title}</h3>
                <p className="type-body mt-3 max-w-[38ch] text-text-2">{s.body}</p>
              </li>
            ))}
          </ol>
        </div>
        <Band src="harbour" ratio={[1400, 968]} min={820} height="max(58vw, 470px)" fade="linear-gradient(#000 60%, transparent 86%)" drift={40} className="mt-[3vh]" />
        <div className="coast-wrap">
          <Caption className="-mt-2">Edward William Cooke, Dieppe, about 1850</Caption>
        </div>
      </section>

      {/* What is inside: the product, one sheet at a time. */}
      <section id="inside" aria-labelledby="inside-title" className="relative scroll-mt-10 pt-[12vh]">
        <div className="coast-wrap">
          <p className="coast-eyebrow" data-reveal>What is inside</p>
          <h2 id="inside-title" className="type-section mt-5 max-w-[15ch] text-text" data-reveal>
            One desk for the whole post.
          </h2>
          <div className="mt-[4vh]">
            <Feature title="A voice it keeps." body="Your writing style lives in one place. Set the rules you care about once, shorter paragraphs or no hashtags, and every draft follows them.">
              <VoiceSheet />
            </Feature>
            <Feature flip title="It writes from what you know." body="Keep notes and web pages in your knowledge base. Orbit remembers the facts about you and your work, so your posts are about real things.">
              <MaterialSheet />
            </Feature>
          </div>
        </div>

        <div aria-hidden="true" className="relative my-[5vh] h-[max(40vw,300px)] overflow-hidden">
          <div className="absolute left-[-3%] top-0 w-[max(84%,760px)]" style={{ aspectRatio: "1200 / 577" }}>
            <div data-drift className="absolute inset-0" style={vars({ "--dx": "60px" })}>
              <Plate src="/art/waterfront.webp" src2x="/art/waterfront-2x.webp" />
            </div>
          </div>
        </div>
        <div className="coast-wrap">
          <Caption className="-mt-8 text-right">Francis Seymour Haden, Whistler&rsquo;s House, Old Chelsea, 1863</Caption>
        </div>

        <div className="coast-wrap">
          <Feature title="A draft is a conversation." body="Write with Orbit the way you would with a good editor. Ask for a post, see it on the page, and say what is off. Every line stays yours to change by hand.">
            <DraftSheet />
          </Feature>
          <Feature flip title="Never start from nothing." body="Orbit suggests ideas drawn from your own notes, and keeps a simple strategy beside them: who you write for, what you want to be known for, and what to post this week.">
            <IdeasSheet />
          </Feature>

          <div className="grid items-end gap-10 py-[6vh] lg:grid-cols-12 lg:gap-x-16">
            <div className="lg:col-span-7">
              <div className="grid gap-6 sm:grid-cols-2">
                <div className="coast-sheet p-7" data-reveal>
                  <p className="coast-eyebrow !text-[11px] !text-text-3">Templates</p>
                  <h3 className="type-card-title mt-4 text-text">Structures that work, in your words.</h3>
                  <p className="type-body mt-3 text-text-2">Start from a proven post structure or opening line. Orbit fills it with your material, in your voice.</p>
                </div>
                <div className="coast-sheet p-7" data-reveal style={vars({ "--reveal-delay": "110ms" })}>
                  <p className="coast-eyebrow !text-[11px] !text-text-3">Carousels and images</p>
                  <h3 className="type-card-title mt-4 text-text">Pictures to go with it.</h3>
                  <p className="type-body mt-3 text-text-2">Turn a post into a carousel, or add an image in your own colours, without leaving the page.</p>
                </div>
              </div>
            </div>
            <div aria-hidden="true" className="relative hidden lg:col-span-5 lg:block">
              <div className="relative ml-auto w-full max-w-[520px]" style={{ aspectRatio: "900 / 514" }}>
                <Plate src="/art/street.webp" src2x="/art/street-2x.webp" />
              </div>
              <Caption className="mt-3 text-right">James McNeill Whistler, Grande Rue, Dieppe, about 1891</Caption>
            </div>
          </div>
        </div>
      </section>

      {/* The page's one dark passage: the harbour at night. */}
      <section aria-labelledby="author-title" className="dark coast-nightfall relative mt-[10vh] flex min-h-[880px] flex-col overflow-hidden lg:min-h-[max(62vw,640px)]">
        <div aria-hidden="true" className="absolute bottom-0 right-[-90px] w-[820px] lg:left-1/2 lg:right-auto lg:w-full lg:-translate-x-1/2" style={{ aspectRatio: "1300 / 806" }}>
          <Plate src="/art/basin.webp" src2x="/art/basin-2x.webp" style={vars({ "--plate-strength": 0.5 })} />
          <Plate src="/art/basin-lights.webp" src2x="/art/basin-lights-2x.webp" className="art-glint" style={vars({ "--plate-strength": 1, backgroundColor: "var(--lamp)" })} />
          <div className="art-shimmer absolute inset-0" style={{ clipPath: "inset(51.5% 0 0 0)", transformOrigin: "50% 51.5%" }}>
            <Plate src="/art/basin-lights.webp" src2x="/art/basin-lights-2x.webp" style={vars({ "--plate-strength": 0.8, backgroundColor: "var(--lamp)" })} />
          </div>
        </div>
        <div className="coast-wrap relative z-10 pt-[11vh]">
          <p className="coast-eyebrow" data-reveal>Your name is on it</p>
          <h2 id="author-title" className="type-section mt-5 max-w-[10ch] text-text" data-reveal>
            You stay the author.
          </h2>
          <ul className="mt-10 max-w-[420px] space-y-5 text-[17px] leading-snug text-text-soft">
            <li data-reveal>Nothing is posted for you. You copy the post and publish it yourself.</li>
            <li data-reveal style={vars({ "--reveal-delay": "100ms" })}>Every line can be changed by hand.</li>
            <li data-reveal style={vars({ "--reveal-delay": "200ms" })}>It writes from your material, so there is less to correct.</li>
          </ul>
        </div>
        <div className="coast-wrap relative z-10 mt-auto pb-6 pt-10">
          <Caption className="text-right">Henri Gu&eacute;rard, The Basin at Dieppe, 1883&ndash;89</Caption>
        </div>
      </section>

      {/* Who it is for, beside the port. */}
      <section aria-labelledby="who-title" className="relative overflow-hidden pt-[14vh]">
        <div className="coast-wrap grid gap-12 lg:grid-cols-12 lg:gap-x-16">
          <div className="lg:col-span-5">
            <p className="coast-eyebrow" data-reveal>Who it is for</p>
            <h2 id="who-title" className="type-section mt-5 text-text" data-reveal>
              People with something to say and little time to say it.
            </h2>
            <ul className="mt-12">
              {PEOPLE.map((p, i) => (
                <li key={p.who} className="border-t border-line-control py-6 last:border-b" data-reveal style={vars({ "--reveal-delay": `${i * 100}ms` })}>
                  <h3 className="type-card-title text-text">{p.who}</h3>
                  <p className="type-body mt-2 max-w-[40ch] text-text-2">{p.body}</p>
                </li>
              ))}
            </ul>
          </div>
          <div aria-hidden="true" className="relative lg:col-span-7">
            <div className="relative w-[112%] lg:absolute lg:left-0 lg:top-[6%] lg:w-[128%]" style={{ aspectRatio: "1200 / 842" }}>
              <div data-drift className="absolute inset-0" style={vars({ "--dx": "-50px" })}>
                <Plate src="/art/port.webp" src2x="/art/port-2x.webp" style={vars({ "--plate-fade": "linear-gradient(transparent 4%, #000 34%)" })} />
              </div>
            </div>
          </div>
        </div>
        <div className="coast-wrap">
          <Caption className="mt-6 text-right">Maxime Lalanne, View of Bordeaux, 1866</Caption>
        </div>
      </section>

      {/* Questions, with the fishing village. */}
      <section id="questions" aria-labelledby="questions-title" className="relative scroll-mt-10 pt-[14vh]">
        <div className="coast-wrap grid gap-12 lg:grid-cols-12 lg:gap-x-16">
          <div className="lg:col-span-5">
            <p className="coast-eyebrow" data-reveal>Questions</p>
            <h2 id="questions-title" className="type-section mt-5 text-text" data-reveal>
              Asked before starting.
            </h2>
            <div aria-hidden="true" className="relative mt-10 hidden w-full max-w-[460px] lg:block" style={{ aspectRatio: "1200 / 663" }}>
              <Plate src="/art/village.webp" src2x="/art/village-2x.webp" />
            </div>
            <Caption className="mt-3 hidden lg:block">David Young Cameron, Robin Hood&rsquo;s Bay, 1907</Caption>
          </div>
          <div className="lg:col-span-7" data-reveal>
            {QUESTIONS.map(([q, a], i) => (
              <details key={q} className="coast-qa group" open={i === 0}>
                <summary className="flex items-center justify-between gap-6 py-6">
                  <span className="type-card-title text-text">{q}</span>
                  <svg aria-hidden="true" viewBox="0 0 16 16" className="coast-qa__mark size-4 shrink-0 text-text-3" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
                    <path d="M8 2.5v11M2.5 8h11" />
                  </svg>
                </summary>
                <p className="type-body max-w-[58ch] pb-7 text-text-2">{a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* The last word, under the Lanterna of Genoa. */}
      <section aria-labelledby="start-title" className="relative overflow-hidden pt-[16vh]">
        <div className="coast-wrap relative z-10">
          <h2 id="start-title" className="type-display max-w-[11ch] text-text" data-reveal>
            Write the next one in your own voice.
          </h2>
          <div className="mt-10" data-reveal>
            <StartButton />
          </div>
        </div>
        <Band src="genoa" ratio={[1300, 898]} min={820} height="max(72vw, 566px)" fade="linear-gradient(#000 76%, transparent 99%)" className="mt-[-11vw]" />
        <div className="coast-wrap">
          <Caption className="-mt-4 text-right">Elizabeth Murray, Genoa from the Croce di Malta, 1841</Caption>
        </div>
      </section>

      </main>

      <footer className="coast-wrap pb-10 pt-16">
        <div className="coast-rule" aria-hidden="true" />
        <div className="mt-8 flex flex-wrap items-start justify-between gap-x-10 gap-y-6">
          <div className="max-w-[46ch]">
            <Wordmark />
            <p className="mt-3 text-[13px] leading-relaxed text-text-3">
              The drawings and prints on this page are in the public domain, from the open collection of the Art Institute of Chicago.
            </p>
          </div>
          <ul className="flex gap-7 text-[14px] text-text-2">
            <li><Link className="orbit-transition hover:text-text" href="/privacy">Privacy</Link></li>
            <li><Link className="orbit-transition hover:text-text" href="/terms">Terms</Link></li>
            <li><Link className="orbit-transition hover:text-text" href={SIGN_IN}>Sign in</Link></li>
          </ul>
        </div>
      </footer>
    </div>
  );
}
