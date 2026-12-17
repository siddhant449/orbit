import type { ComponentType } from "react";
import { ActivitiesIcon, AnalyticsIcon, EngageIcon, IdeasIcon, PencilIcon, PostsIcon, type IconProps } from "@brandloop/ui/icons";
import { Bookmark, Brain, Compass, CreditCard, Image, LayoutTemplate, Library, LifeBuoy, MessagesSquare, Plug, Sparkles, Telescope, UserPlus, UserRound, Users } from "lucide-react";
import { isRouteAvailable, type FeatureId } from "./features";

/** Orbit icons and the few lucide icons Orbit does not draw both fit (className, size, aria-hidden). */
export type NavIcon = ComponentType<IconProps>;
export type NavItem = {
  label: string;
  href: string;
  icon: NavIcon;
  /** Keyboard hint shown beside the label (decorative; the link carries `aria-keyshortcuts`). */
  shortcut?: string;
  /** Extra words the command palette matches (old labels kept as aliases, e.g. "hooks" for Templates). */
  keywords?: string[];
};
export type PlaceId = "write" | "posts" | "ideas" | "library" | "engage" | "activities" | "analytics";
/** One of the desk's places: a link in the bar, the paths that belong to it, and its tabs (none for a single-page place). */
export type Place = NavItem & { id: PlaceId; matches: string[]; tabs: NavItem[] };
/** A row of tabs under the bar. Every place with tabs is a section, and so is Settings (reached from the profile menu). */
export type Section = { id: PlaceId | "settings"; title: string; tabs: NavItem[]; matches: string[] };

/**
 * The writing desk: Write, Posts, Ideas, Library. The places after Library belong to features that are switched off
 * (lib/features.ts) and come back by themselves when their switch is turned on.
 */
export const places: Place[] = [
  { id: "write", label: "Write", href: "/", icon: PencilIcon, shortcut: "⌘J", keywords: ["new draft", "home"], matches: ["/", "/chat"], tabs: [] },
  { id: "posts", label: "Posts", href: "/posts", icon: PostsIcon, matches: ["/posts"], tabs: [] },
  {
    id: "ideas",
    label: "Ideas",
    href: "/ideas",
    icon: IdeasIcon,
    keywords: ["for you"],
    matches: ["/ideas", "/strategy", "/inspiration", "/following"],
    tabs: [
      { label: "For you", href: "/ideas", icon: Sparkles },
      { label: "Strategy", href: "/strategy", icon: Compass },
      { label: "Swipe file", href: "/inspiration", icon: Telescope, keywords: ["inspiration"] },
      { label: "Following", href: "/following", icon: UserPlus },
    ],
  },
  {
    id: "library",
    label: "Library",
    href: "/templates",
    icon: Library,
    keywords: ["templates", "hooks"],
    matches: ["/templates", "/knowledge-base", "/images", "/saves"],
    tabs: [
      { label: "Templates", href: "/templates", icon: LayoutTemplate, keywords: ["hooks"] },
      { label: "Knowledge", href: "/knowledge-base", icon: Brain, keywords: ["knowledge base"] },
      { label: "Carousels", href: "/images", icon: Image, keywords: ["images"] },
      { label: "All saves", href: "/saves", icon: Bookmark },
    ],
  },
  { id: "engage", label: "Engage", href: "/engage", icon: EngageIcon, matches: ["/engage"], tabs: [] },
  { id: "activities", label: "Activities", href: "/activities", icon: ActivitiesIcon, matches: ["/activities", "/challenge"], tabs: [] },
  { id: "analytics", label: "Analytics", href: "/analytics", icon: AnalyticsIcon, matches: ["/analytics"], tabs: [] },
];

export const settings: Section = {
  id: "settings",
  title: "Settings",
  matches: ["/settings"],
  tabs: [
    { label: "Account", href: "/settings", icon: UserRound, keywords: ["manage account", "settings"] },
    { label: "Memories", href: "/settings/memories", icon: Brain },
    { label: "Integrations", href: "/settings/integrations", icon: Plug },
    { label: "Manage team", href: "/settings/team", icon: Users },
    { label: "Billing and subscription", href: "/settings/billing", icon: CreditCard, keywords: ["billing"] },
    { label: "Community", href: "/settings/community", icon: MessagesSquare },
    { label: "Talk to us", href: "/settings/help", icon: LifeBuoy, keywords: ["help", "support"] },
  ],
};

type Flags = Record<FeatureId, boolean>;
export type Nav = { places: Place[]; settings: Section; sections: Section[] };

/** The navigation for the features that exist now: unavailable places, tabs and their paths are dropped. */
export function navFor(flags: Flags): Nav {
  const ok = (href: string) => isRouteAvailable(href, flags);
  const open = places
    .filter((p) => ok(p.href))
    .map((p) => ({ ...p, matches: p.matches.filter(ok), tabs: p.tabs.filter((t) => ok(t.href)) }));
  const openSettings = { ...settings, tabs: settings.tabs.filter((t) => ok(t.href)) };
  return {
    places: open,
    settings: openSettings,
    sections: [...open.filter((p) => p.tabs.length > 0).map((p) => ({ id: p.id, title: p.label, tabs: p.tabs, matches: p.matches })), openSettings],
  };
}

const within = (pathname: string, base: string) => (base === "/" ? pathname === "/" : pathname === base || pathname.startsWith(`${base}/`));

/** The place a path belongs to (a chat belongs to Write, a post to Posts), or null outside the four places. */
export function placeFor(pathname: string, list: Place[] = places): Place | null {
  return list.find((p) => p.matches.some((m) => within(pathname, m))) ?? null;
}

/** The section whose tabs sit under the bar on this path, or null on a page without tabs. */
export function sectionFor(pathname: string, list: Section[]): Section | null {
  return list.find((s) => s.matches.some((m) => within(pathname, m))) ?? null;
}

/** Whether a tab (or any single link) is the current page. */
export function isActive(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  if (href === "/settings") return pathname === "/settings";
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** The pages the command palette lists under "Go to": each path once, a place before the tab that shares its path. */
export function palettePages(nav: Nav): NavItem[] {
  const seen = new Set<string>(["/"]);
  const out: NavItem[] = [];
  for (const item of [...nav.places, ...nav.places.flatMap((p) => p.tabs), ...nav.settings.tabs]) {
    if (seen.has(item.href)) continue;
    seen.add(item.href);
    out.push(item);
  }
  return out;
}

/** The string the command palette matches an item against: label first, then its path and any alias keywords. */
export function paletteValue(item: NavItem) {
  return [item.label, item.href, ...(item.keywords ?? [])].join(" ");
}
