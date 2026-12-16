import { FAILED_OUTPUT } from "./outcome";

/**
 * A compact record of one chat turn for debugging: which tools ran, how long each took, how they ended, the tokens the
 * orchestrator used and why the turn stopped. It holds tool names, numbers and classes only: never user text, tool
 * input or tool output. Stored in the assistant message's `context` JSON.
 */
export type ToolResultClass = "ok" | "failed" | "refused" | "invalid-input" | "repeat";
export type TraceStep = { tool: string; ms: number; result: ToolResultClass };
export type TurnTrace = { steps: TraceStep[]; modelSteps: number; tokens: { input: number; output: number }; ms: number; stop: string };

const MAX_STEPS = 40;

/** What the model gets instead of a second run of a call it already made. */
export const REPEAT_RESULT = "Refused: you already made this exact call in this turn. Use the earlier result instead of calling it again.";

/** What a tool's output means: our `Refused:` and failure prefixes, an `{error}` object, or a result that did its job. */
export function classifyToolOutput(output: unknown): ToolResultClass {
  if (output === REPEAT_RESULT) return "repeat";
  if (typeof output === "string") {
    if (output.startsWith("Refused:")) return "refused";
    return FAILED_OUTPUT.test(output) ? "failed" : "ok";
  }
  if (typeof output === "object" && output !== null && typeof (output as { error?: unknown }).error === "string") return "failed";
  return "ok";
}

export type TurnTraceRecorder = {
  recordTool(tool: string, ms: number, output: unknown): void;
  recordStep(step: TraceStep): void;
  recordInvalidInput(tool: string): void;
  recordModelStep(usage: { inputTokens?: number; outputTokens?: number } | undefined): void;
  finish(stop: string): TurnTrace;
};

export function createTurnTrace(now: () => number = Date.now): TurnTraceRecorder {
  const started = now();
  const steps: TraceStep[] = [];
  const tokens = { input: 0, output: 0 };
  let modelSteps = 0;
  const recordStep = (step: TraceStep) => {
    if (steps.length < MAX_STEPS) steps.push(step);
  };
  return {
    recordStep,
    recordTool: (tool, ms, output) => recordStep({ tool, ms, result: classifyToolOutput(output) }),
    recordInvalidInput: (tool) => recordStep({ tool, ms: 0, result: "invalid-input" }),
    recordModelStep: (usage) => {
      modelSteps++;
      tokens.input += usage?.inputTokens ?? 0;
      tokens.output += usage?.outputTokens ?? 0;
    },
    finish: (stop) => ({ steps: [...steps], modelSteps, tokens: { ...tokens }, ms: Math.max(0, now() - started), stop }),
  };
}

/** Wraps every tool's `execute` so each call lands in the trace. A throw is recorded as failed and rethrown unchanged. */
export function traceTools<T extends Record<string, unknown>>(tools: T, trace: TurnTraceRecorder): T {
  const out: Record<string, unknown> = {};
  for (const [name, t] of Object.entries(tools)) {
    const exec = (t as { execute?: (...a: unknown[]) => unknown }).execute;
    if (typeof exec !== "function") {
      out[name] = t;
      continue;
    }
    out[name] = {
      ...(t as object),
      execute: async (...args: unknown[]) => {
        const t0 = Date.now();
        try {
          const result = await exec.apply(t, args);
          trace.recordTool(name, Date.now() - t0, result);
          return result;
        } catch (err) {
          trace.recordStep({ tool: name, ms: Date.now() - t0, result: "failed" });
          throw err;
        }
      },
    };
  }
  return out as T;
}

/**
 * Refuses a tool call identical (same tool, same input) to one that already succeeded in this turn, as long as no other
 * call has succeeded since: reading the same thing twice in a row is a loop, reading it again after a write is not.
 * The tool is not run; the model gets `REPEAT_RESULT`. A call that failed may be retried. `state.repeats` is the most
 * times any one call was refused, so the turn can end when the same call is refused twice; two different calls refused
 * once each (the model sometimes sends a call twice in one step) are not a loop.
 */
export function guardRepeats<T extends Record<string, unknown>>(tools: T, state: { repeats: number }): T {
  /** Calls running now, and the successful calls since the last different success. */
  const seen = new Map<string, "pending" | "ok">();
  const refused = new Map<string, number>();
  const out: Record<string, unknown> = {};
  for (const [name, t] of Object.entries(tools)) {
    const exec = (t as { execute?: (...a: unknown[]) => unknown }).execute;
    if (typeof exec !== "function") {
      out[name] = t;
      continue;
    }
    out[name] = {
      ...(t as object),
      execute: async (...args: unknown[]) => {
        let key: string;
        try {
          key = `${name}:${JSON.stringify(args[0] ?? null)}`;
        } catch {
          return exec.apply(t, args);
        }
        if (seen.has(key)) {
          const times = (refused.get(key) ?? 0) + 1;
          refused.set(key, times);
          state.repeats = Math.max(state.repeats, times);
          return REPEAT_RESULT;
        }
        seen.set(key, "pending");
        try {
          const result = await exec.apply(t, args);
          if (classifyToolOutput(result) === "ok") {
            // A different call succeeded: earlier results may be out of date, so they can be asked for again.
            for (const [k, v] of seen) if (v === "ok") seen.delete(k);
            seen.set(key, "ok");
          } else seen.delete(key);
          return result;
        } catch (err) {
          seen.delete(key);
          throw err;
        }
      },
    };
  }
  return out as T;
}
