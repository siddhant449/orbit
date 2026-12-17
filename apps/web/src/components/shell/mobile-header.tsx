"use client";

import { IntentLink as Link } from "@/components/shell/intent-link";
import { History } from "lucide-react";
import { SearchIcon } from "@brandloop/ui/icons";
import { Notifications } from "./notifications";
import { ProfileMenu } from "./profile-menu";
import { ConnectedSprintPill } from "./sprint-card";

const circle = "orbit-transition grid size-11 place-items-center rounded-full border border-line-control text-text hover:border-text";

/**
 * The phone's header (under 768 px): the wordmark, then what's new, search, past conversations and the profile. The
 * four places are in the bottom bar.
 */
export function MobileHeader({ onSearch, onHistory, settingsActive }: { onSearch: () => void; onHistory: () => void; settingsActive?: boolean }) {
  return (
    <header className="relative z-20 flex shrink-0 items-center justify-between gap-3 px-(--gutter) pb-2 pt-[calc(env(safe-area-inset-top)+8px)] md:hidden">
      <Link href="/" aria-label="Orbit home" className="type-wordmark rounded-pill text-text">
        Orbit
      </Link>
      <div className="flex items-center gap-2">
        <ConnectedSprintPill />
        <Notifications variant="circle" />
        <button type="button" onClick={onSearch} aria-label="Search" className={circle}>
          <SearchIcon size={18} />
        </button>
        <button type="button" onClick={onHistory} aria-label="History" className={circle}>
          <History size={18} aria-hidden="true" />
        </button>
        <ProfileMenu iconOnly side="bottom" align="end" settingsActive={settingsActive} />
      </div>
    </header>
  );
}
