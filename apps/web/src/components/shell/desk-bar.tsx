"use client";

import { IntentLink as Link } from "@/components/shell/intent-link";
import { History } from "lucide-react";
import { SearchIcon } from "@brandloop/ui/icons";
import { ThemeFlip } from "@/components/theme/theme-flip";
import { PlaceNav } from "./desk-nav";
import { Notifications } from "./notifications";
import { ProfileMenu } from "./profile-menu";
import { ConnectedSprintPill } from "./sprint-card";

const pill =
  "orbit-transition inline-flex h-9 items-center gap-2 rounded-pill border border-line-control px-3.5 text-[13px] text-text-2 hover:border-text hover:text-text";

/**
 * The desk's bar (768 px and up): the wordmark, the four places, then the things that are always to hand: past
 * conversations, search, what's new, day or night, and the profile. There is no sidebar.
 */
export function DeskBar({ pathname, onSearch, onHistory }: { pathname: string; onSearch: () => void; onHistory: () => void }) {
  return (
    <header className="relative z-20 hidden h-16 shrink-0 items-center gap-6 px-(--gutter) md:flex lg:gap-9">
      <Link href="/" aria-label="Orbit home" className="type-wordmark rounded-pill text-text">
        Orbit
      </Link>
      <PlaceNav pathname={pathname} />
      <div className="ml-auto flex items-center gap-2">
        <ConnectedSprintPill />
        <button type="button" onClick={onHistory} aria-keyshortcuts="Meta+B Control+B" title="History  ⌘B" className={pill}>
          <History size={15} aria-hidden="true" />
          History
        </button>
        <button type="button" onClick={onSearch} aria-keyshortcuts="Meta+K Control+K" className={pill}>
          <SearchIcon size={15} aria-hidden="true" />
          {/* Named "Search ⌘K" so the visible hint is part of the name (WCAG 2.5.3). */}
          <span>
            <span className="max-lg:sr-only">Search </span>⌘K
          </span>
        </button>
        <Notifications variant="circle" />
        <ThemeFlip />
        <ProfileMenu iconOnly side="bottom" align="end" settingsActive={pathname.startsWith("/settings")} />
      </div>
    </header>
  );
}
