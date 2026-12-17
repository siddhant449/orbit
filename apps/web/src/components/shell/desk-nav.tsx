"use client";

import { IntentLink as Link } from "@/components/shell/intent-link";
import { cn } from "@brandloop/ui";
import { isActive, placeFor, sectionFor } from "@/lib/nav";
import { useNav } from "./features-context";

const SHORTCUT_KEYS: Record<string, string> = { "⌘J": "Meta+J Control+J" };

/** The pen stroke under the current place: one line, drawn by hand rather than ruled. */
function PenStroke() {
  return (
    <svg aria-hidden="true" viewBox="0 0 100 12" preserveAspectRatio="none" className="pointer-events-none absolute inset-x-3 bottom-[3px] h-[7px] overflow-visible">
      <path className="desk-stroke" pathLength="1" d="M2 7C18 3 36 10 56 6S88 4 98 7" strokeWidth="1.7" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/**
 * The desk's places, in the bar: Write, Posts, Ideas, Library. A place is current anywhere inside it (a chat is Write,
 * a post is Posts). Named "Main", the name the rest of the app and its tests know the primary navigation by.
 */
export function PlaceNav({ pathname, onNavigate, className }: { pathname: string; onNavigate?: () => void; className?: string }) {
  const { places } = useNav();
  const here = placeFor(pathname, places)?.id;
  return (
    <nav aria-label="Main" className={cn("flex items-center gap-1", className)}>
      {places.map((place) => {
        const current = place.id === here;
        return (
          <Link
            key={place.id}
            href={place.href}
            onClick={onNavigate}
            aria-current={current ? "page" : undefined}
            aria-keyshortcuts={place.shortcut ? SHORTCUT_KEYS[place.shortcut] : undefined}
            className={cn(
              "orbit-transition relative inline-flex h-10 items-center gap-2 rounded-pill px-3.5 text-[15px]",
              current ? "font-medium text-text" : "text-text-2 hover:text-text",
            )}
          >
            {place.label}
            {place.shortcut && (
              <kbd aria-hidden="true" className="font-sans text-[11.5px] font-normal text-text-3 max-lg:hidden">
                {place.shortcut}
              </kbd>
            )}
            {current && <PenStroke />}
          </Link>
        );
      })}
    </nav>
  );
}

/**
 * The tabs of the place you are in (Ideas, Library) or of Settings, as a row under the bar. Nothing is rendered on a
 * page that has no siblings.
 */
export function SectionTabs({ pathname, className }: { pathname: string; className?: string }) {
  const { sections } = useNav();
  const section = sectionFor(pathname, sections);
  if (!section || section.tabs.length < 2) return null;
  return (
    <nav aria-label={section.title} className={cn("flex shrink-0 items-end gap-1 overflow-x-auto border-b border-line-soft px-[calc(var(--gutter)-12px)]", className)}>
      {section.tabs.map((tab) => {
        const current = isActive(pathname, tab.href);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={current ? "page" : undefined}
            className={cn(
              "orbit-transition relative inline-flex h-11 shrink-0 items-center px-3 text-[14px]",
              current ? "font-medium text-text" : "text-text-2 hover:text-text",
            )}
          >
            {tab.label}
            {current && <span aria-hidden="true" className="absolute inset-x-3 bottom-[-1px] h-[2px] rounded-full bg-accent-text" />}
          </Link>
        );
      })}
    </nav>
  );
}

/** The same places as the phone's bottom bar: an icon over its name. */
export function PlaceTabs({ pathname, className }: { pathname: string; className?: string }) {
  const { places } = useNav();
  const here = placeFor(pathname, places)?.id;
  return (
    <nav
      aria-label="Primary"
      className={cn("relative flex shrink-0 items-stretch justify-around border-t border-line-soft bg-ground px-2 pb-[max(10px,env(safe-area-inset-bottom))] pt-1.5", className)}
    >
      {places.slice(0, 5).map((place) => {
        const current = place.id === here;
        const Icon = place.icon;
        return (
          <Link
            key={place.id}
            href={place.href}
            aria-current={current ? "page" : undefined}
            className={cn(
              "orbit-transition flex min-h-12 min-w-16 flex-col items-center justify-center gap-1 rounded-[14px] px-2 text-[11.5px]",
              current ? "font-medium text-accent-text" : "text-text-2 hover:text-text",
            )}
          >
            <Icon size={20} aria-hidden="true" />
            {place.label}
          </Link>
        );
      })}
    </nav>
  );
}
