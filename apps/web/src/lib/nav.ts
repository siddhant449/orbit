import type { ComponentType } from "react";
import {
  ActivitiesIcon,
  AnalyticsIcon,
  BulbIcon,
  EngageIcon,
  HomeIcon,
  IdeasIcon,
  PencilIcon,
  PostsIcon,
  TasksIcon,
  type IconProps,
} from "@brandloop/ui/icons";
import {
  Bookmark,
  Compass,
  Image,
  LayoutTemplate,
  Plug,
  Brain,
  Users,
  CreditCard,
  UserRound,
  LifeBuoy,
  MessagesSquare,
  Sparkles,
  UserPlus,
  Telescope,
  Library,
} from "lucide-react";
import { isRouteAvailable, type FeatureId } from "./features";

/** Orbit icons and the few lucide icons Orbit does not draw both fit (className, size, aria-hidden). */
export type NavIcon = ComponentType<IconProps>;
export type NavItem = {
  label: string;
  href: string;
  icon: NavIcon;
  external?: boolean;
  /** Keyboard hint shown at the row's end (decorative; the link carries `aria-keyshortcuts`). */
  shortcut?: string;
  /** Rendered only when a real number exists (posts total, tasks left, queue size). None are built yet. */
  count?: number;
  /** Extra words the command palette matches (old labels kept as aliases, e.g. "templates" for Hooks). */
  keywords?: string[];
};
export type NavGroup = { label?: string; items: NavItem[] };
export type Section = { id: "ideas" | "settings"; title: string; groups: NavGroup[]; matches: string[] };

export const primaryNav: NavItem[] = [
  { label: "New draft", href: "/", icon: PencilIcon, shortcut: "⌘J" },
  { label: "Posts", href: "/posts", icon: PostsIcon },
  { label: "Ideas", href: "/ideas", icon: IdeasIcon },
  { label: "Activities", href: "/activities", icon: ActivitiesIcon },
  { label: "Engage", href: "/engage", icon: EngageIcon },
  { label: "Analytics", href: "/analytics", icon: AnalyticsIcon },
];

/** Mobile bottom tab bar (system §9): icon-only links named by `aria-label`. */
export const mobileTabs: NavItem[] = [
  { label: "Home", href: "/", icon: HomeIcon },
  { label: "Posts", href: "/posts", icon: PostsIcon },
  { label: "Ideas", href: "/ideas", icon: BulbIcon },
  { label: "Activities", href: "/activities", icon: TasksIcon },
  { label: "Analytics", href: "/analytics", icon: AnalyticsIcon },
];

export const sections: Section[] = [
  {
    id: "ideas",
    title: "Ideas",
    matches: ["/ideas", "/strategy", "/inspiration", "/following", "/templates", "/images", "/saves", "/knowledge-base"],
    groups: [
      {
        label: "Discover",
        items: [
          { label: "Strategy", href: "/strategy", icon: Compass },
          { label: "For you", href: "/ideas", icon: Sparkles },
          { label: "Swipe file", href: "/inspiration", icon: Telescope, keywords: ["inspiration"] },
          { label: "Following", href: "/following", icon: UserPlus },
          { label: "Templates", href: "/templates", icon: LayoutTemplate, keywords: ["hooks"] },
        ],
      },
      { label: "Carousels", items: [{ label: "Created by you", href: "/images", icon: Image, keywords: ["images"] }] },
      {
        label: "My library",
        items: [
          { label: "All saves", href: "/saves", icon: Bookmark },
          { label: "Knowledge", href: "/knowledge-base", icon: Library, keywords: ["knowledge base"] },
        ],
      },
    ],
  },
  {
    id: "settings",
    title: "Settings",
    matches: ["/settings"],
    groups: [
      {
        label: "Account",
        items: [
          { label: "Integrations", href: "/settings/integrations", icon: Plug },
          { label: "Manage account", href: "/settings", icon: UserRound },
          { label: "Memories", href: "/settings/memories", icon: Brain },
          { label: "Manage team", href: "/settings/team", icon: Users },
          { label: "Billing and subscription", href: "/settings/billing", icon: CreditCard, keywords: ["billing"] },
        ],
      },
      {
        label: "Support",
        items: [
          { label: "Community", href: "/settings/community", icon: MessagesSquare },
          { label: "Talk to us", href: "/settings/help", icon: LifeBuoy, keywords: ["help", "support"] },
        ],
      },
    ],
  },
];

type Flags = Record<FeatureId, boolean>;

/** The navigation for the features that exist now: unavailable items, their emptied groups and their `matches` entries are dropped. */
export function navFor(flags: Flags): { primaryNav: NavItem[]; mobileTabs: NavItem[]; sections: Section[] } {
  const ok = (i: NavItem) => isRouteAvailable(i.href, flags);
  return {
    primaryNav: primaryNav.filter(ok),
    mobileTabs: mobileTabs.filter(ok),
    sections: sections.map((s) => ({
      ...s,
      matches: s.matches.filter((m) => isRouteAvailable(m, flags)),
      groups: s.groups.map((g) => ({ ...g, items: g.items.filter(ok) })).filter((g) => g.items.length > 0),
    })),
  };
}

export function sectionFor(pathname: string, list: Section[] = sections): Section | null {
  return (
    list.find((s) => s.matches.some((m) => pathname === m || pathname.startsWith(`${m}/`))) ??
    null
  );
}

export function isActive(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  if (href === "/settings") return pathname === "/settings";
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** The string the command palette matches an item against: label first, then its path and any alias keywords. */
export function paletteValue(item: NavItem) {
  return [item.label, item.href, ...(item.keywords ?? [])].join(" ");
}
