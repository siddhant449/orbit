import Link from "next/link";
import { BoilFilter } from "@/components/art/boil";
import { Coast } from "@/components/art/coast";
import { Sky } from "@/components/art/sky";
import { ThemeFlip } from "@/components/theme/theme-flip";

const SIGN_IN = "/sign-in";
const SIGN_UP = "/sign-up";

const STEPS = [
  {
    n: "I",
    title: "Teach it your voice",
    body: "Paste a few posts you have written. Orbit works out how you write.",
  },
  {
    n: "II",
    title: "Give it your material",
    body: "Notes, talks, articles. Orbit asks you instead of inventing a fact.",
  },
  {
    n: "III",
    title: "Write it together",
    body: "Say what the post is about, get a draft, and shape it until it is right.",
  },
];

function Wordmark() {
  return (
    <Link href="/" className="type-wordmark text-text" aria-label="Orbit home">
      Orbit
    </Link>
  );
}

/** The public home page: one drawing, one promise, three steps. Nothing here claims customers, numbers or features Orbit lacks. */
export function Welcome() {
  return (
    <div className="coast-paper min-h-svh overflow-x-clip">
      <BoilFilter />
      {/* The first screen is the drawing; the words sit in its open sky. */}
      <section className="relative flex min-h-[max(100svh,720px)] flex-col overflow-hidden">
        <Sky orbits={false} className="art-night-only !left-auto !right-0 !h-[52%] !w-full lg:!w-[52%]" />
        <Coast className="h-[46%] sm:h-[64%] lg:h-[92%]" />

        <header className="relative z-10 mx-auto flex h-20 w-full max-w-[1240px] items-center justify-between px-6 md:px-10">
          <Wordmark />
          <nav aria-label="Account" className="flex items-center gap-3">
            <ThemeFlip />
            <Link
              href={SIGN_IN}
              className="orbit-transition inline-flex h-10 items-center rounded-pill border border-line-control bg-ground px-5 text-[14px] font-medium text-text hover:border-text"
            >
              Sign in
            </Link>
          </nav>
        </header>

        <main className="relative z-10 mx-auto flex w-full max-w-[1240px] flex-1 flex-col px-6 pb-[52svh] pt-8 md:px-10 lg:justify-center lg:pb-[14svh] lg:pt-0">
          <div className="max-w-[600px]">
            <p className="text-[13px] font-medium uppercase tracking-[0.16em] text-accent-text">A writing desk for LinkedIn</p>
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
            <p className="type-lead mt-7 max-w-[44ch] text-text-2">
              Orbit learns your voice from your own writing and drafts LinkedIn posts you can stand behind.
            </p>
            <div className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-4">
              <Link
                href={SIGN_UP}
                className="orbit-transition inline-flex h-12 items-center rounded-pill bg-accent px-7 text-[15px] font-medium text-on-accent hover:bg-accent-hover"
              >
                Start writing
              </Link>
              <p className="hidden text-[14px] text-text-3 sm:block">Nothing is posted for you.</p>
            </div>
          </div>
        </main>
      </section>

      <section aria-labelledby="how" className="mx-auto w-full max-w-[1240px] px-6 pb-24 pt-20 md:px-10">
        <h2 id="how" className="type-section max-w-[16ch] text-text">
          Three steps, then it is your post.
        </h2>
        <ol className="mt-12 grid gap-10 md:grid-cols-3 md:gap-8">
          {STEPS.map((s) => (
            <li key={s.n}>
              <div className="stipple-rule w-full" aria-hidden="true" />
              <span className="type-panel-title mt-6 block italic text-accent-text">{s.n}</span>
              <h3 className="type-card-title mt-3 text-text">{s.title}</h3>
              <p className="type-body mt-3 max-w-[36ch] text-text-2">{s.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <footer className="mx-auto w-full max-w-[1240px] px-6 pb-10 md:px-10">
        <div className="stipple-rule w-full" aria-hidden="true" />
        <div className="mt-8 flex flex-wrap items-center justify-between gap-4 text-[13px] text-text-3">
          <Wordmark />
          <ul className="flex gap-6">
            <li><Link className="orbit-transition hover:text-text" href="/privacy">Privacy</Link></li>
            <li><Link className="orbit-transition hover:text-text" href="/terms">Terms</Link></li>
            <li><Link className="orbit-transition hover:text-text" href={SIGN_IN}>Sign in</Link></li>
          </ul>
        </div>
      </footer>
    </div>
  );
}
