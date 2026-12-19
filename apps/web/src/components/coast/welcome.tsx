import type { CSSProperties, ReactNode } from "react";
import Link from "next/link";
import { cn } from "@brandloop/ui";
import { BoilFilter } from "@/components/art/boil";
import { Pier } from "@/components/art/pier";
import { Plate } from "@/components/art/plate";
import { ScrollFx } from "@/components/art/scroll-fx";
import { Spot, type SpotName } from "@/components/art/spot";
import { Wordmark } from "@/components/brand/wordmark";
import { Bridge } from "./bridge";
import { InkLink } from "./ink";
import { BRAND } from "@/lib/brand";
import { BoardView, CarouselView, Compare, DraftSheet, FinalSheet, HooksView, IdeasSheet, ImageView, MaterialSheet, MemoriesView, ProfilesView, ReviewView, SameyPosts, StrategyView, TemplatesView, Tile, VoiceSheet } from "./sheets";
import { Showcase } from "./showcase";
import { SiteHeader } from "./site-header";
import { Swipe } from "./swipe";
import { Thought } from "./thought";
import { VoyageSea } from "./voyage-sea";

const SIGN_IN = "/sign-in";
const SIGN_UP = "/sign-up";

const vars = (v: Record<string, string | number>) => v as CSSProperties;

/**
 * How it works: five steps from a blank page to a published post. `mark` is the step's name on the strip of sea, and
 * `spot` is the small drawing that stands on the top edge of the step's sheet. `brief` says the same as `body` in
 * fewer words: on a phone a step is one card of a row, and the whole card has to fit the screen.
 */
const STEPS: Array<{ mark: string; when: string; title: string; body: string; brief: string; sheet: ReactNode; spot?: SpotName; width?: string }> = [
  {
    mark: "Voice",
    when: "First",
    title: "Teach it your voice.",
    body: `Paste three to five posts you have written, or upload your LinkedIn export. ${BRAND} reads how you open, how long your sentences run and the words you never use. Set a rule once, no hashtags or no emoji, and every draft follows it.`,
    brief: `Paste a few posts you have written. ${BRAND} learns how you open, and the words you never use.`,
    sheet: <VoiceSheet />,
    spot: "lantern",
    width: "clamp(80px, 7.4vw, 104px)",
  },
  {
    mark: "Material",
    when: "Then",
    title: "Give it your material.",
    body: `Save web pages and notes to your knowledge base, and tell ${BRAND} the facts that matter: who you write for, what you do, what you never say. It keeps them as memories and writes from them.`,
    brief: `Save pages and notes, and say who you write for. ${BRAND} writes from what it knows.`,
    sheet: <MaterialSheet />,
    spot: "quay",
    width: "clamp(124px, 11.6vw, 164px)",
  },
  {
    mark: "Idea",
    when: "Next",
    title: "Pick something worth saying.",
    body: `Each week ${BRAND} makes a fresh set of ideas from your own notes and your strategy. Keep the ones you like, hide the rest, and turn any of them into a draft.`,
    brief: `Each week, fresh ideas from your own notes and strategy. Turn any of them into a draft.`,
    sheet: <IdeasSheet />,
    spot: "lugger",
    width: "clamp(112px, 10.4vw, 148px)",
  },
  {
    mark: "Draft",
    when: "Together",
    title: "Write it as a conversation.",
    body: "Ask for a draft, choose between a few openings, and say what is off. You see the post as LinkedIn will show it, on a phone or a desktop, down to where \u201csee more\u201d cuts it.",
    brief: `Ask for a draft, pick an opening and say what is off. You see it as LinkedIn will show it.`,
    sheet: <DraftSheet />,
    spot: "rowers",
    width: "clamp(104px, 9.6vw, 136px)",
  },
  {
    mark: "Post",
    when: "Last",
    title: "Publish it yourself.",
    body: `When it reads like you, copy it, publish it on LinkedIn and mark it as posted. ${BRAND} keeps every post, with its earlier versions.`,
    brief: `When it reads like you, copy it, publish it on LinkedIn and mark it as posted.`,
    sheet: <FinalSheet />,
  },
];

const PROMISES: Array<[string, string]> = [
  ["Nothing goes out without you.", `You copy the finished post and publish it on LinkedIn yourself. ${BRAND} sends nothing on your behalf.`],
  ["Every line is yours to change.", `Edit by hand, or say what is off and ${BRAND} rewrites the line.`],
  ["It writes from your material.", "Drafts come from your notes and your own writing, so there is less to correct."],
];

const PEOPLE = [
  { who: "Founders", body: "Say what you are building, and why, without sounding like a press release." },
  { who: "Consultants and freelancers", body: "Turn the work you do for clients into posts that bring the next one." },
  { who: "Specialists", body: "Explain what you know in plain words, in a tone that is recognisably yours." },
];

const QUESTIONS: Array<[string, string]> = [
  [`Can I publish to LinkedIn from ${BRAND}?`, "Not yet. When a post is ready you copy it, publish it on LinkedIn yourself and mark it as posted, so your board of posts stays up to date."],
  ["Will it really sound like me?", `That is the whole idea. ${BRAND} learns from the writing you share and from the rules you set, and you can correct it whenever a line sounds wrong.`],
  ["What do I need to get started?", "Three to five posts you have written, or your LinkedIn export, and something you want to say. Notes and web pages make drafts better, but you can add them later."],
  ["How is this different from asking a chatbot?", `A chatbot starts from nothing every time. ${BRAND} keeps your voice, your notes and your posts in one place, so every draft starts from you.`],
  ["Can it make carousels and images?", `Yes. ${BRAND} writes the slides of a carousel and exports it as a PDF, the format LinkedIn uses for document posts. It can also make an image for a post.`],
  ["Can I write for more than one person or brand?", "Yes. Add a profile for each one. Every profile has its own voice, knowledge and posts."],
];

function StartButton({ className }: { className?: string }) {
  return (
    <InkLink href={SIGN_UP} className={className}>
      Start writing
    </InkLink>
  );
}

/** A museum label: who drew it, what and when. */
function Caption({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cn("font-display text-[13px] italic text-text-3", className)}>{children}</p>;
}

const SECTION = "relative scroll-mt-20 pt-[clamp(84px,13vh,150px)]";

/**
 * The public home page, told as a short voyage: the light on the pier, the sea of posts that all sound alike, the five
 * steps from a blank page to a published post (a ship sails along the foot of the window while they pass), and the
 * harbour at night. The words and the product come first. Only the hero carries a large drawing; below it small
 * details of harbour drawings sit beside the text and on the edges of the product's sheets. The pictures are real
 * public-domain drawings printed in one ink, and every post shown is an example written for this page. Nothing here
 * claims customers, numbers or features the product lacks.
 */
export function Welcome() {
  return (
    <div id="coast" className="coast-paper min-h-svh">
      <BoilFilter />
      <ScrollFx root="coast" />
      <SiteHeader signIn={SIGN_IN} signUp={SIGN_UP} />

      <main>
        {/* The pier light. The words sit in the drawing's open sky, and the woman on the pier is thinking what the visitor is. */}
        <section aria-label={BRAND} className="relative -mt-20 flex min-h-[max(100svh,760px)] flex-col overflow-hidden pt-20">
          <Pier className="bottom-0 left-[-16%] w-[132%] md:left-[-4%] md:w-[108%] lg:left-auto lg:right-0 lg:h-[86%] lg:w-auto">
            <Thought />
          </Pier>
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
              <p className="type-lead mt-7 max-w-[44ch] text-text-2">{BRAND} learns your voice from your own writing and drafts LinkedIn posts you can stand behind.</p>
              <div className="mt-14 flex flex-wrap items-center gap-x-[clamp(18px,6vw,48px)] gap-y-6">
                <StartButton />
                <InkLink href="#how" look="line">
                  See how it works
                </InkLink>
              </div>
            </div>
            <Caption className="absolute bottom-5 left-[clamp(20px,5vw,88px)] hidden lg:block">Edward William Cooke, Dieppe, West Pier, 1854</Caption>
          </div>
        </section>

        {/* The trouble: a sea of posts that sound alike. Under it, the many boats, and the one that is not like them. */}
        <section aria-labelledby="why" className="relative pt-[clamp(72px,12vh,140px)]">
          <div className="coast-wrap">
            <div className="grid gap-10 lg:grid-cols-12 lg:gap-x-16">
              <h2 id="why" className="type-section text-text lg:col-span-8" style={{ fontSize: "clamp(35px, 4.8vw, 74px)", lineHeight: 1.06 }} data-reveal>
                Most AI writing sounds like everyone. <em className="text-accent-text">Yours should sound like you on a good day.</em>
              </h2>
              <p className="type-lead self-end text-text-2 lg:col-span-4" data-reveal style={vars({ "--reveal-delay": "140ms" })}>
                LinkedIn is full of posts written from the same blank prompt, so they read the same. {BRAND} starts from the other end: your writing, your notes, your opinions. The draft comes last.
              </p>
            </div>
            <div className="mt-10 grid items-end gap-x-16 gap-y-12 lg:mt-14 lg:grid-cols-12">
              <div className="flex items-end gap-[12%] lg:col-span-5">
                <Spot name="sails" width="clamp(132px, 13vw, 200px)" drift={-30} />
                <Spot name="frigate" width="clamp(60px, 6vw, 96px)" drift={70} />
              </div>
              <div className="lg:col-span-7" data-reveal style={vars({ "--reveal-delay": "200ms" })}>
                <SameyPosts />
              </div>
            </div>
          </div>
        </section>

        {/* The difference, shown: one idea in four versions, then the same thing as a table. */}
        <section id="difference" aria-labelledby="difference-title" className={cn(SECTION, "lg:pt-[clamp(130px,19vh,220px)]")}>
          <div className="coast-wrap">
            <div className="relative">
              <Bridge>This is exactly what {BRAND} fixes.</Bridge>
              <p className="coast-eyebrow" data-reveal>The difference</p>
              <h2 id="difference-title" className="type-section mt-5 max-w-[21ch] text-text" data-reveal>
                One idea, written for nobody and for three different people.
              </h2>
              <p className="type-lead mt-6 max-w-[58ch] text-text-2 lg:max-w-[46ch]" data-reveal>
                Pick a version. The first is what a blank prompt gives everyone. The others are the same idea in three people&rsquo;s own voices, which is what {BRAND} is for.
              </p>
            </div>
            <div className="mt-12" data-reveal>
              <Showcase />
            </div>

            <div className="mt-[clamp(72px,11vh,130px)]">
              <div data-reveal>
                <h3 className="type-section text-text" style={{ fontSize: "clamp(30px, 3.2vw, 46px)" }}>
                  Why not just a chatbot?
                </h3>
                <p className="type-lead mt-4 max-w-[52ch] text-text-2">A chatbot is a fine writer with no idea who you are. The difference is in what each one starts from.</p>
              </div>
              <div className="mt-2 sm:mt-[clamp(84px,9vw,120px)]" data-reveal style={vars({ "--reveal-delay": "120ms" })}>
                <Compare brand={BRAND} />
              </div>
            </div>
          </div>
        </section>

        {/* How it works: five steps, with the ship sailing along the foot of the window as they pass. */}
        <section id="how" aria-labelledby="how-title" className={SECTION}>
          <div className="coast-wrap">
            <p className="coast-eyebrow" data-reveal>How it works</p>
            <h2 id="how-title" className="type-section mt-5 max-w-[17ch] text-text" data-reveal>
              From a blank page to a post you would sign.
            </h2>
            <p className="type-lead mt-6 max-w-[52ch] text-text-2" data-reveal>
              Five steps, and you are at the helm for every one of them.
            </p>
          </div>
          <div data-voyage className="relative mt-[3vh]">
            <div className="coast-wrap">
              <Swipe as="ol" label="The five steps" line={false} className="coast-steps">
              {STEPS.map((s, i) => (
                <li key={s.title} data-station className="grid items-center gap-x-16 gap-y-8 py-[5vh] lg:grid-cols-12 lg:py-[9vh]">
                  <div className={cn("lg:col-span-5", i % 2 === 1 && "lg:order-2 lg:col-start-8")} data-reveal>
                    <p className="type-hand text-accent-text">{s.when}</p>
                    <h3 className="type-page-title mt-1 text-text">{s.title}</h3>
                    <p className="type-lead mt-5 max-w-[42ch] text-text-2 max-sm:hidden">{s.body}</p>
                    <p className="type-lead text-text-2 sm:hidden">{s.brief}</p>
                  </div>
                  <div className={cn("coast-step__pic relative lg:col-span-6", i % 2 === 1 ? "lg:order-1" : "lg:col-start-7", s.spot && "sm:mt-20 lg:mt-0")} data-reveal style={vars({ "--reveal-delay": "120ms" })}>
                    {s.spot && <Spot name={s.spot} width={s.width ?? "120px"} reveal={false} className={cn("!absolute bottom-[calc(100%-9px)] max-sm:!hidden", i % 2 === 1 ? "left-[9%]" : "right-[9%]")} />}
                    {s.sheet}
                  </div>
                </li>
              ))}
              </Swipe>
            </div>
            <VoyageSea marks={STEPS.map((s) => s.mark)} />
          </div>
        </section>

        {/* What is inside: the rest of the desk, each thing with a small picture of itself. */}
        <section id="inside" aria-labelledby="inside-title" className={SECTION}>
          <div className="coast-wrap">
            <div className="flex items-end justify-between gap-10">
              <div>
                <p className="coast-eyebrow" data-reveal>What is inside</p>
                <h2 id="inside-title" className="type-section mt-5 max-w-[15ch] text-text" data-reveal>
                  One desk for the whole post.
                </h2>
              </div>
              <Spot name="cloud" width="clamp(120px, 13vw, 210px)" drift={-70} className="mb-[3vw] mr-[6%] hidden sm:block" />
            </div>
            <Swipe label="What is inside" className="mt-12 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
              <Tile title="Templates" body="A library of post structures and opening lines. Save your own from any post.">
                <TemplatesView />
              </Tile>
              <Tile title="Carousels" body="Slides written for you, in three looks, exported as a PDF for LinkedIn." delay={90}>
                <CarouselView />
              </Tile>
              <Tile title="Images" body="Make a picture for a post: a quote, a before and after, an infographic." delay={180}>
                <ImageView />
              </Tile>
              <Tile title="Openings" body="A few first lines for every post, so you choose the opening and do not settle for it.">
                <HooksView />
              </Tile>
              <Tile title="A second look" body="Ask for a review before you post, and get a plain list of what works and what to fix." delay={90}>
                <ReviewView />
              </Tile>
              <Tile title="Memories" body="Tell it something once. It remembers what matters about you and your work." delay={180}>
                <MemoriesView />
              </Tile>
              <Tile title="Strategy" body="Positioning, a content mix and a posting rhythm, written with you and kept in view.">
                <StrategyView />
              </Tile>
              <Tile title="Every draft, kept" body="A board, a list and a calendar of your posts, each with its earlier versions." delay={90}>
                <BoardView />
              </Tile>
              <Tile title="More than one voice" body="Write for more than one person or brand. Each profile keeps its own voice and posts." delay={180}>
                <ProfilesView />
              </Tile>
            </Swipe>
          </div>
        </section>

        {/* Whose post it is. */}
        <section aria-labelledby="author-title" className={SECTION}>
          <div className="coast-wrap grid gap-x-16 gap-y-10 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <p className="coast-eyebrow" data-reveal>Your name is on it</p>
              <h2 id="author-title" className="type-section mt-5 max-w-[10ch] text-text" data-reveal>
                You stay the author.
              </h2>
              <Spot name="villa" width="clamp(168px, 17vw, 248px)" className="mt-12 hidden lg:block" />
            </div>
            <ul className="lg:col-span-7">
              {PROMISES.map(([title, body], i) => (
                <li key={title} className="border-t border-line-control py-7 last:border-b" data-reveal style={vars({ "--reveal-delay": `${i * 100}ms` })}>
                  <h3 className="type-page-title text-text">{title}</h3>
                  <p className="type-body mt-2.5 max-w-[48ch] text-text-2">{body}</p>
                </li>
              ))}
            </ul>
            <div className="flex justify-end lg:hidden">
              <Spot name="villa" width="clamp(150px, 42vw, 210px)" />
            </div>
          </div>
        </section>

        {/* Who it is for. */}
        <section aria-labelledby="who-title" className={SECTION}>
          <div className="coast-wrap">
            <div className="flex items-end justify-between gap-10">
              <div>
                <p className="coast-eyebrow" data-reveal>Who it is for</p>
                <h2 id="who-title" className="type-section mt-5 max-w-[18ch] text-text" data-reveal>
                  People with something to say and little time to say it.
                </h2>
              </div>
              <Spot name="yachts" width="clamp(150px, 15vw, 224px)" drift={-28} className="mr-[4%] hidden md:block" />
            </div>
            <ul className="mt-10 grid gap-10 md:mt-14 md:grid-cols-3 md:gap-x-14">
              {PEOPLE.map((p, i) => (
                <li key={p.who} className="border-t border-line-control pt-6" data-reveal style={vars({ "--reveal-delay": `${i * 100}ms` })}>
                  <h3 className="type-panel-title text-text">{p.who}</h3>
                  <p className="type-body mt-2.5 max-w-[40ch] text-text-2">{p.body}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Questions. */}
        <section id="questions" aria-labelledby="questions-title" className={SECTION}>
          <div className="coast-wrap grid gap-x-16 gap-y-10 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <p className="coast-eyebrow" data-reveal>Questions</p>
              <h2 id="questions-title" className="type-section mt-5 text-text" data-reveal>
                Asked before starting.
              </h2>
              <p className="type-body mt-6 max-w-[34ch] text-text-2" data-reveal>
                The short answers. The quickest way to the long ones is to write one post and see.
              </p>
              <Spot name="talkers" width="clamp(170px, 17vw, 250px)" className="mt-12 hidden lg:block" />
            </div>
            <div className="lg:col-span-7" data-reveal>
              {QUESTIONS.map(([q, a], i) => (
                <details key={q} className="coast-qa group" open={i === 0}>
                  <summary className="flex items-center justify-between gap-6 py-6">
                    <span className="type-panel-title text-text">{q}</span>
                    <svg aria-hidden="true" viewBox="0 0 16 16" className="coast-qa__mark size-4 shrink-0 text-accent-text" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
                      <path d="M8 2.5v11M2.5 8h11" />
                    </svg>
                  </summary>
                  <p className="type-body max-w-[58ch] pb-7 text-text-2">{a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>
      </main>

      {/* The page ends in harbour, at night, whatever the theme: the last word, then the footer links on the water. One screen tall. */}
      <footer className="dark coast-nightfall relative mt-[clamp(88px,14vh,160px)] flex min-h-[max(100svh,620px)] flex-col overflow-hidden">
        <div aria-hidden="true" className="coast-footer-scene absolute inset-0 overflow-hidden">
          <div className="absolute bottom-0 right-[-90px] w-[820px] lg:left-1/2 lg:right-auto lg:w-full lg:-translate-x-1/2" style={{ aspectRatio: "1300 / 806" }}>
            <Plate src="/art/basin.webp" src2x="/art/basin-2x.webp" style={vars({ "--plate-strength": 0.5 })} />
            <Plate src="/art/basin-lights.webp" src2x="/art/basin-lights-2x.webp" className="art-glint" style={vars({ "--plate-strength": 1, backgroundColor: "var(--lamp)" })} />
            <div className="art-shimmer absolute inset-0" style={{ clipPath: "inset(51.5% 0 0 0)", transformOrigin: "50% 51.5%" }}>
              <Plate src="/art/basin-lights.webp" src2x="/art/basin-lights-2x.webp" style={vars({ "--plate-strength": 0.8, backgroundColor: "var(--lamp)" })} />
            </div>
          </div>
        </div>
        <div className="coast-wrap relative z-10 pt-[clamp(56px,10vh,120px)]">
          <p className="coast-eyebrow" data-reveal>Start here</p>
          <h2 id="start-title" className="type-section mt-5 max-w-[13ch] text-text" data-reveal>
            Write the next one in your own voice.
          </h2>
          <div className="mt-14" data-reveal>
            <StartButton />
          </div>
        </div>
        <div className="coast-footer relative z-10 mt-auto">
          <div className="coast-wrap flex flex-wrap items-end justify-between gap-x-12 gap-y-6 pb-8 pt-24">
            <div className="max-w-[62ch]">
              <Wordmark />
              <p className="mt-3 text-pretty text-[13px] leading-relaxed text-text-2">
                The drawings on this page are public domain, from the open collection of the Art Institute of Chicago. They are the work of Edward William Cooke, James McNeill Whistler, Francis Seymour Haden, Maxime Lalanne, Elizabeth Murray and Henri Gu&eacute;rard, whose harbour at Dieppe this is. Every post shown is an example written for this page.
              </p>
            </div>
            <ul className="flex gap-7 text-[14px] text-text-soft">
              <li><Link className="orbit-transition hover:text-text" href="/privacy">Privacy</Link></li>
              <li><Link className="orbit-transition hover:text-text" href="/terms">Terms</Link></li>
              <li><Link className="orbit-transition hover:text-text" href={SIGN_IN}>Sign in</Link></li>
            </ul>
          </div>
        </div>
      </footer>
    </div>
  );
}
