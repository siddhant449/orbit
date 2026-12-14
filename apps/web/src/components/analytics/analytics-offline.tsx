"use client";

import Link from "next/link";
import { useState } from "react";
import { StatusPill } from "@brandloop/ui";
import type { LocalActivity, Range, Streak } from "@/lib/insights/local-activity";
import { localAnalyticsView } from "@/lib/insights/local-view";
import { AnalyticsHeader, Legend } from "./analytics-dashboard";
import { ConnectionStatus } from "./connect-linkedin";
import { HeatmapGrid } from "./heatmap-grid";
import { LineChart } from "./line-chart";
import { StatPanel } from "./stat-panel";

/**
 * Analytics before LinkedIn is connected (screens.md B7, ruling A14). Orbit's p09 layout with only real numbers:
 * the stat row, chart and heatmap count what the profile drafted in Orbit. There are no LinkedIn numbers and no
 * Connect LinkedIn control until LinkedIn is available.
 */
export function AnalyticsOffline({ byRange, streak }: { byRange: Record<Range, LocalActivity>; streak: Streak }) {
  const [range, setRange] = useState<Range>(30);
  const view = localAnalyticsView(byRange[range], streak);
  const wrote = byRange[90].hasWriting || streak.best > 0;

  return (
    <div className="flex flex-col gap-5">
      <AnalyticsHeader
        status={
          <ConnectionStatus connected={false}>
            <StatusPill className="!min-h-5 px-2">From your drafts in Orbit</StatusPill>
          </ConnectionStatus>
        }
        range={range}
        onRange={setRange}
      />

      <section aria-label="Your writing in Orbit" className="grid grid-cols-[repeat(auto-fit,minmax(min(250px,100%),1fr))] gap-3">
        {view.stats.map((s) => (
          <StatPanel key={s.key} label={s.label} value={s.value} delta={{ text: s.delta }} sessionKey={`analytics-local:${s.key}:${range}`} />
        ))}
      </section>

      <div className="flex flex-wrap gap-3">
        <section aria-labelledby="activity-h" className="orbit-panel flex min-w-0 flex-[1_1_560px] flex-col gap-4 self-start !rounded-[20px] px-5 py-5 md:px-6 md:py-[22px]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="activity-h" className="text-sm font-medium text-text">
              Drafting activity
            </h2>
            <Legend />
          </div>
          <LineChart current={view.chart.current} previous={view.chart.previous} ticks={view.chart.ticks} summary={view.chart.summary} />
          {!wrote && (
            <p className="text-[13px] text-text-2">
              Nothing saved yet. Every draft and edit you save shows up here, including drafts you later delete.{" "}
              <Link href="/" className="text-accent-text underline underline-offset-4">
                Start a draft
              </Link>
            </p>
          )}
        </section>

        <div className="flex min-w-[min(280px,100%)] flex-[1_1_360px] min-[1100px]:flex-[0_0_clamp(360px,24vw,440px)] flex-col gap-3">
          <section aria-labelledby="writing-h" className="orbit-panel flex flex-col gap-3 !rounded-[20px] px-5 py-[18px]">
            <div className="flex items-center justify-between gap-3">
              <h2 id="writing-h" className="text-sm font-medium text-text">
                Versions saved, by time
              </h2>
              {view.writing.peak && <span className="text-xs text-text-2">{view.writing.peak.label}</span>}
            </div>
            <HeatmapGrid
              heatmap={view.writing}
              summary={view.writing.peak ? `Most versions saved: ${view.writing.peak.label}.` : "Not enough versions saved in this range to show a pattern."}
            />
            <p className="text-[11px] leading-[1.5] text-text-3">
              {view.writing.peak
                ? "Each cell counts versions you saved in that four-hour block."
                : "Not enough saves yet to show a pattern. Each cell counts versions you saved in that four-hour block."}
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
