import { describe, expect, it } from "vitest";
import { ChatRequestError, ChatTurnActiveError } from "./chat-fetch";
import {
  SIGNED_OUT_TEXT,
  STILL_FINISHING_TEXT,
  UNSAVED_TEXT,
  failureOf,
  waitLabel,
  dropsOnRetry,
  friendlyError,
  hasReplyTo,
  markStopped,
  outcomeOf,
  retryRequest,
  retryableTail,
  stopWithRetries,
  pollUntilIdle,
  RECOVERY_CAP_MS,
  recoveryDelay,
  recoveryMessage,
  loadOutcome,
  restoresDraft,
  safeUrl,
} from "./chat-logic";

describe("safeUrl", () => {
  it.each([
    ["javascript:alert(1)", ""],
    ["JaVaScRiPt:alert(1)", ""],
    ["JaVa\nscript:alert(1)", ""],
    ["java\tscript:alert(1)", ""],
    ["  javascript:alert(1)", ""],
    ["data:text/html,<script>alert(1)</script>", ""],
    ["vbscript:msgbox(1)", ""],
    ["/settings", ""],
    ["../up", ""],
    ["//evil.example/x", ""],
    ["#section", ""],
    ["ftp://example.com/file", ""],
    ["mailto:hi@example.com", "mailto:hi@example.com"],
    ["http://example.com/a?b=1", "http://example.com/a?b=1"],
    ["https://example.com/guide", "https://example.com/guide"],
    ["HTTPS://EXAMPLE.COM", "HTTPS://EXAMPLE.COM"],
    ["  https://example.com  ", "https://example.com"],
    ["&#106;avascript:alert(1)", ""],
    ["%6Aavascript:alert(1)", ""],
    ["javascript&colon;alert(1)", ""],
    ["\u0001javascript:alert(1)", ""],
    ["\u0000", ""],
    ["\u0000https://example.com", ""],
    ["http:foo", ""],
    ["https:example.com", ""],
  ])("%j -> %j", (input, out) => {
    expect(safeUrl(input)).toBe(out);
  });
});

const u = (id: string) => ({ id, role: "user" as const });
const a = (id: string) => ({ id, role: "assistant" as const });

describe("hasReplyTo", () => {
  it("is true only when an assistant message follows the request", () => {
    expect(hasReplyTo([u("m1"), a("r1")], "m1")).toBe(true);
    expect(hasReplyTo([u("m1"), a("r1"), u("m2")], "m2")).toBe(false);
    expect(hasReplyTo([a("r0"), u("m1")], "m1")).toBe(false);
    expect(hasReplyTo([u("m1"), a("r1")], "missing")).toBe(false);
    expect(hasReplyTo([u("m1"), a("r1")], null)).toBe(false);
    // An assistant message with the request's id is not the request.
    expect(hasReplyTo([a("m1"), a("r1")], "m1")).toBe(false);
  });
});

describe("errors", () => {
  it("restores the draft for refused requests (4xx), not for server errors or turn conflicts", () => {
    expect(restoresDraft(new ChatRequestError("message_too_long", "Too long.", 413))).toBe(true);
    expect(restoresDraft(new ChatRequestError("bad_request", "Bad.", 400))).toBe(true);
    expect(restoresDraft(new ChatRequestError("ai_unavailable", "Down.", 503))).toBe(false);
    expect(restoresDraft(new ChatTurnActiveError(null))).toBe(false);
    expect(restoresDraft(new TypeError("Failed to fetch"))).toBe(false);
  });
  it("drops the on-screen message before a retry when it may never have been stored", () => {
    expect(dropsOnRetry(new ChatRequestError("ai_unavailable", "Down.", 503))).toBe(true);
    expect(dropsOnRetry(new TypeError("Failed to fetch"))).toBe(true);
    expect(dropsOnRetry(new Error("Something went wrong while answering. Try again."))).toBe(false);
    expect(dropsOnRetry(null)).toBe(false);
  });
  it("names network failures plainly and keeps server causes", () => {
    const net = "Brandloop couldn't be reached. Check your connection, then try again.";
    expect(friendlyError(new TypeError("Failed to fetch"))).toBe(net);
    expect(friendlyError(new TypeError("NetworkError when attempting to fetch resource."))).toBe(net);
    expect(friendlyError(new TypeError("Load failed"))).toBe(net);
    expect(friendlyError(new ChatRequestError("message_too_long", "That message is too long.", 413))).toBe("That message is too long.");
    expect(friendlyError(new Error("Something went wrong while answering. Try again."))).toBe("Something went wrong while answering. Try again.");
    const unavailable = "Orbit's AI is temporarily unavailable. Please try again in a little while.";
    expect(friendlyError(new Error(unavailable))).toBe(unavailable);
    expect(friendlyError(new Error("You have no credits remaining. Add credits at platform.openai.com/billing"))).toBe(unavailable);
    expect(friendlyError(new Error(""))).toBe("Something went wrong while answering. Try again.");
  });
});

describe("pollUntilIdle", () => {
  const stored = (activeTurn: { runId: string; requestMessageId: string | null } | null) => ({
    ok: true as const,
    chat: { messages: [], activeTurn },
  });
  const transient = { ok: false as const, terminal: null };

  it("backs off while a turn is active or a load fails, reports the run, and returns once idle", async () => {
    const answers = [stored({ runId: "run_9", requestMessageId: "m1" }), transient, stored({ runId: "run_9", requestMessageId: "m1" }), stored(null)];
    const slept: number[] = [];
    const runs: string[] = [];
    let clock = 0;
    const out = await pollUntilIdle({
      load: async () => answers.shift()!,
      onActive: (t) => runs.push(t.runId),
      sleep: async (ms) => {
        slept.push(ms);
        clock += ms;
      },
      now: () => clock,
    });
    expect(out).toEqual({ status: "idle", chat: { messages: [], activeTurn: null } });
    expect(runs).toEqual(["run_9", "run_9"]);
    expect(slept).toEqual([recoveryDelay(0), recoveryDelay(1), recoveryDelay(2)]);
  });

  it.each([
    ["gone", "This chat is no longer available."],
    ["signed-out", "Your session ended. Sign in again to see this chat."],
  ] as const)("stops at once on a terminal answer (%s)", async (terminal, message) => {
    let loads = 0;
    const out = await pollUntilIdle({
      load: async () => {
        loads++;
        return loads === 1 ? stored({ runId: "r", requestMessageId: null }) : { ok: false as const, terminal };
      },
      sleep: async () => {},
    });
    expect(out).toEqual({ status: "terminal", reason: terminal });
    expect(loads).toBe(2);
    expect(recoveryMessage(out)).toBe(message);
  });

  it("gives up at the cap with a reload message", async () => {
    let clock = 0;
    let loads = 0;
    const out = await pollUntilIdle({
      load: async () => {
        loads++;
        return stored({ runId: "r", requestMessageId: null });
      },
      sleep: async (ms) => {
        clock += ms;
      },
      now: () => clock,
    });
    expect(out).toEqual({ status: "timeout" });
    expect(recoveryMessage(out)).toBe("The reply is taking longer than expected. Reload to check on it.");
    expect(clock).toBeGreaterThanOrEqual(RECOVERY_CAP_MS);
    expect(clock).toBeLessThan(RECOVERY_CAP_MS + 20_000);
    expect(loads).toBeGreaterThan(5);
  });

  it("stops when aborted", async () => {
    const ctrl = new AbortController();
    const out = await pollUntilIdle({
      load: async () => {
        ctrl.abort();
        return stored(null);
      },
      sleep: async () => {},
      signal: ctrl.signal,
    });
    expect(out).toEqual({ status: "aborted" });
    expect(recoveryMessage(out)).toBeNull();
  });

  it("backs off from half a second to ten seconds", () => {
    expect(recoveryDelay(0)).toBe(500);
    expect(recoveryDelay(1)).toBeGreaterThan(recoveryDelay(0));
    expect(recoveryDelay(50)).toBe(10_000);
  });
});

describe("loadOutcome", () => {
  it.each([
    [401, "signed-out"],
    [403, "signed-out"],
    [404, "gone"],
    [500, null],
    [502, null],
  ] as const)("maps HTTP %i", (status, terminal) => {
    expect(loadOutcome(status)).toEqual({ ok: false, terminal });
  });
});

type M = { id: string; role: "user" | "assistant"; parts: { type: string; text?: string }[]; metadata?: Record<string, unknown> };
const um = (id: string, text: string, metadata?: Record<string, unknown>): M => ({ id, role: "user", parts: [{ type: "text", text }], ...(metadata ? { metadata } : {}) });
const am = (id: string, outcome?: string): M => ({ id, role: "assistant", parts: [{ type: "text", text: "reply" }], ...(outcome ? { metadata: { outcome } } : {}) });

describe("outcome and retry (spec A2, A3)", () => {
  it("reads the outcome from the message metadata", () => {
    expect(outcomeOf(am("a", "incomplete"))).toBe("incomplete");
    expect(outcomeOf(am("a"))).toBeNull();
    expect(outcomeOf({ metadata: { outcome: 7 } })).toBeNull();
  });

  it("offers Retry only under the newest reply, and only for a retryable outcome", () => {
    for (const o of ["failed", "stopped", "timed-out", "incomplete"]) expect(retryableTail([um("u", "hi"), am("a", o)])).toBe(true);
    for (const o of ["reply", "picker", "questions", "post-created", "post-edited", "refused"]) expect(retryableTail([um("u", "hi"), am("a", o)])).toBe(false);
    expect(retryableTail([um("u", "hi"), am("a", "failed"), um("u2", "next")])).toBe(false);
    expect(retryableTail([um("u", "hi")])).toBe(false);
    expect(retryableTail([])).toBe(false);
  });

  it("builds the retry from the newest user message: same id, same text", () => {
    const req = retryRequest([um("u1", "first"), am("a1", "reply"), um("u2", "simulate-empty-reply"), am("a2", "incomplete")]);
    expect(req!.message.id).toBe("u2");
    expect(req!.message.parts).toEqual([{ type: "text", text: "simulate-empty-reply" }]);
    expect(req!.body).toEqual({});
  });

  it("carries a quick link or an option pick back to the server with the same id", () => {
    const pick = { pickerToolCallId: "c1", optionId: "a" };
    expect(retryRequest([um("u", "Angle A", { optionPick: pick }), am("a", "failed")])!.body).toEqual({ optionPick: pick, uiAction: "option-pick" });
    expect(retryRequest([um("u", "Review it", { quickLinkKey: "verify-post", hideInUI: true }), am("a", "failed")])!.body).toEqual({ quickLinkKey: "verify-post", uiAction: "quick-link" });
  });

  it("has nothing to retry without a user message", () => {
    expect(retryRequest([am("a", "failed")])).toBeNull();
  });

  it("marks the newest assistant message stopped after a local Stop", () => {
    const out = markStopped([um("u", "hi"), am("a")]);
    expect(out[1]!.metadata).toEqual({ outcome: "stopped" });
    expect(markStopped([um("u", "hi")])).toEqual([um("u", "hi")]);
    // A finished reply keeps its own outcome.
    expect(markStopped([um("u", "hi"), am("a", "reply")])[1]!.metadata).toEqual({ outcome: "reply" });
  });
});

describe("stopWithRetries (spec A5)", () => {
  const instant = async () => {};
  it("is done on the first success", async () => {
    let calls = 0;
    expect(await stopWithRetries(async () => (calls++, true), { sleep: instant })).toBe(true);
    expect(calls).toBe(1);
  });
  it("retries a failed stop twice (three attempts) and reports the failure", async () => {
    let calls = 0;
    expect(await stopWithRetries(async () => (calls++, false), { sleep: instant })).toBe(false);
    expect(calls).toBe(3);
  });
  it("treats a throw as a failed attempt and stops retrying after a success", async () => {
    let calls = 0;
    const ok = await stopWithRetries(async () => {
      if (++calls < 2) throw new Error("network");
      return true;
    }, { sleep: instant });
    expect(ok).toBe(true);
    expect(calls).toBe(2);
  });
});

describe("what each failed send says (spec D)", () => {
  it("401 reads as signed out, with the fixed copy", () => {
    expect(SIGNED_OUT_TEXT).toBe("You've been signed out. Sign in again to send this.");
    expect(failureOf(new ChatRequestError("signed_out", "Sign in.", 401))).toEqual({ kind: "signed-out", text: SIGNED_OUT_TEXT });
  });
  it("429 keeps the server's text and carries the wait", () => {
    expect(failureOf(new ChatRequestError("rate_limited", "Give it 5 minutes.", 429, 300))).toEqual({ kind: "rate-limited", text: "Give it 5 minutes.", waitSec: 300 });
    expect(failureOf(new ChatRequestError("daily_limit", "Back tomorrow.", 429))).toEqual({ kind: "rate-limited", text: "Back tomorrow.", waitSec: 0 });
  });
  it("a 409 for a running turn has fixed copy; the unsaved line is fixed", () => {
    expect(STILL_FINISHING_TEXT).toBe("Still finishing the last reply\u2026");
    expect(failureOf(new ChatTurnActiveError(null))).toEqual({ kind: "still-finishing", text: STILL_FINISHING_TEXT });
    expect(UNSAVED_TEXT).toBe("This reply wasn't saved.");
  });
  it("attachments with no app URL show the server's line; other errors map as before", () => {
    expect(failureOf(new ChatRequestError("attachments_unavailable", "Attachments aren't available right now.", 400))).toEqual({ kind: "error", text: "Attachments aren't available right now." });
    expect(failureOf(new TypeError("Failed to fetch")).kind).toBe("error");
  });
  it("words a wait for the countdown", () => {
    expect(waitLabel(1)).toBe("1 second");
    expect(waitLabel(45)).toBe("45 seconds");
    expect(waitLabel(300)).toBe("5 minutes");
    expect(waitLabel(95)).toBe("1 minute 35 seconds");
    expect(waitLabel(7200)).toBe("2 hours");
    expect(waitLabel(5400)).toBe("1 hour 30 minutes");
  });
});
