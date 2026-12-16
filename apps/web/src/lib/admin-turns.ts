import { z } from "zod";
import { prisma } from "@brandloop/db";
import type { TraceStep, TurnTrace } from "@brandloop/agent";

/**
 * Recent chat turns for the admin page, read from each reply's stored trace: which tools ran, how long they took, how
 * they ended and why the turn stopped. Only the trace is read out of a message's context: no message text, no tool
 * input or output, and no user identity ever reaches the page.
 */
const StepSchema = z.object({
  tool: z.string().max(80),
  ms: z.number().nonnegative(),
  result: z.enum(["ok", "failed", "refused", "invalid-input", "repeat"]),
});
const TraceSchema = z.object({
  steps: z.array(StepSchema).max(40),
  modelSteps: z.number().int().nonnegative(),
  tokens: z.object({ input: z.number().nonnegative(), output: z.number().nonnegative() }),
  ms: z.number().nonnegative(),
  stop: z.string().max(40),
});

/** The trace stored in an assistant message's context, or null (older messages have none; a malformed one is ignored). */
export function parseTrace(context: unknown): TurnTrace | null {
  if (typeof context !== "object" || context === null) return null;
  const parsed = TraceSchema.safeParse((context as { trace?: unknown }).trace);
  return parsed.success ? parsed.data : null;
}

export type RecentTurn = { id: string; at: Date; outcome: string; ms: number; modelSteps: number; tokens: number; steps: TraceStep[] };

/** How many of the newest replies are scanned for a trace. */
const SCAN = 200;

/** The newest turns that carry a trace, newest first. */
export async function recentTurns(limit = 50): Promise<RecentTurn[]> {
  const rows = await prisma.message.findMany({
    where: { role: "ASSISTANT" },
    orderBy: { createdAt: "desc" },
    take: SCAN,
    select: { id: true, createdAt: true, context: true },
  });
  const out: RecentTurn[] = [];
  for (const row of rows) {
    const trace = parseTrace(row.context);
    if (!trace) continue;
    out.push({ id: row.id, at: row.createdAt, outcome: trace.stop, ms: trace.ms, modelSteps: trace.modelSteps, tokens: trace.tokens.input + trace.tokens.output, steps: trace.steps });
    if (out.length >= limit) break;
  }
  return out;
}

export function durationLabel(ms: number): string {
  return ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(1)} s`;
}

/** Outcomes and step results that mean something went wrong, shown in the danger tone. */
export const TROUBLE_OUTCOMES: ReadonlySet<string> = new Set(["failed", "incomplete", "timed-out"]);
export const TROUBLE_RESULTS: ReadonlySet<string> = new Set(["failed", "refused", "invalid-input", "repeat"]);
