"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import dynamic from "next/dynamic";
import { SWRConfig, type SWRConfiguration } from "swr";
import { cn } from "@brandloop/ui";
import { DeferredSmoothScroll } from "@brandloop/ui/scroll";
import type { ShellAccount } from "@/lib/account";
import type { FeatureId } from "@/lib/features";
import { AccountProvider } from "./account-context";
import { DeskBar } from "./desk-bar";
import { PlaceTabs, SectionTabs } from "./desk-nav";
import { FeaturesProvider } from "./features-context";
import { MobileHeader } from "./mobile-header";
import { RouteFocus } from "./route-focus";

// The palette (cmdk) and the history drawer load the first time they are opened, not with every page.
const CommandPalette = dynamic(() => import("./command-palette").then((m) => m.CommandPalette), { ssr: false });
const HistoryDrawer = dynamic(() => import("./history-drawer").then((m) => m.HistoryDrawer), { ssr: false });

/**
 * Coming back to the tab revalidates what's on screen at most once a minute, and never blanks it: data stays put while
 * it refreshes (no loading state on return), and a hidden tab doesn't poll.
 */
export const SWR_OPTIONS: SWRConfiguration = { focusThrottleInterval: 60_000, keepPreviousData: true, refreshWhenHidden: false };

/** Focuses the home composer once it exists and the shell has finished moving focus to the new page. */
function focusComposerSoon() {
  const started = Date.now();
  const tick = () => {
    const el = document.getElementById("composer");
    if (el && window.location.pathname === "/") {
      el.focus();
      return;
    }
    if (Date.now() - started < 2000) window.setTimeout(tick, 50);
  };
  window.setTimeout(tick, 80);
}

/**
 * The writing desk. One bar across the top (the wordmark, the four places, history, search, the profile), a row of
 * tabs under it where a place has more than one page, and the page itself on paper below. No sidebar. On a phone the
 * places move to a bar at the bottom. Routes switch instantly.
 */
export function AppShell({ account, flags, children }: { account: ShellAccount; flags: Record<FeatureId, boolean>; children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  // The post editor is a document: the bar steps aside to give it the whole height (its chat column carries the way
  // back to Posts and a button that brings the bar back).
  const [peek, setPeek] = useState<string | null>(null);
  const focusMode = /^\/posts\/[^/]+\/?$/.test(pathname) && peek !== pathname;
  useEffect(() => {
    const toggle = () => setPeek((p) => (p === pathname ? null : pathname));
    window.addEventListener("orbit:toggle-sidebar", toggle);
    return () => window.removeEventListener("orbit:toggle-sidebar", toggle);
  }, [pathname]);

  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyUsed, setHistoryUsed] = useState(false);
  if (historyOpen && !historyUsed) setHistoryUsed(true);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [paletteUsed, setPaletteUsed] = useState(false);
  if (paletteOpen && !paletteUsed) setPaletteUsed(true);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (!(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey) return;
      const key = e.key.toLowerCase();
      if (key === "k") {
        e.preventDefault();
        setPaletteOpen((o) => !o);
      } else if (key === "b") {
        e.preventDefault();
        setHistoryOpen((o) => !o);
      } else if (key === "j") {
        // New draft: focus the composer on Write, otherwise go there first.
        e.preventDefault();
        const composer = document.getElementById("composer");
        if (window.location.pathname === "/" && composer) composer.focus();
        else {
          router.push("/");
          focusComposerSoon();
        }
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router]);

  const openSearch = () => setPaletteOpen(true);
  const openHistory = () => setHistoryOpen(true);

  return (
    <AccountProvider account={account}>
      <FeaturesProvider flags={flags}>
        <SWRConfig value={SWR_OPTIONS}>
          <div className="desk-paper flex h-svh flex-col overflow-hidden text-text">
            <div className={cn("contents", focusMode && "md:hidden")}>
              <DeskBar pathname={pathname} onSearch={openSearch} onHistory={openHistory} />
            </div>
            <MobileHeader onSearch={openSearch} onHistory={openHistory} settingsActive={pathname.startsWith("/settings")} />
            <SectionTabs pathname={pathname} />
            <main className="relative flex min-h-0 min-w-0 flex-1 flex-col">
              <div data-sheet="" className="relative flex min-h-0 flex-1 flex-col">
                <DeferredSmoothScroll className="min-h-0 flex-1 overflow-y-auto">{children}</DeferredSmoothScroll>
              </div>
              <RouteFocus />
            </main>
            <PlaceTabs pathname={pathname} className="md:hidden" />
          </div>

          {historyUsed && <HistoryDrawer open={historyOpen} onOpenChange={setHistoryOpen} />}
          {paletteUsed && <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />}
        </SWRConfig>
      </FeaturesProvider>
    </AccountProvider>
  );
}
