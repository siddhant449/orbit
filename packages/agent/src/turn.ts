import { AI_PAUSED_MESSAGE, IMAGE_UNCHECKED_MESSAGE, LIMITS_UNAVAILABLE_MESSAGE, aiErrorUserMessage, isAiLimitError, reportProviderError, bindEmbedder, bindModerate, bindUsage, limitMessage, refusal, reportUsage, type AiClient, type Embedder, type LimitResult } from "@brandloop/ai";
import {
  ChatError,
  claimRun,
  discardEmptyChat,
  getChatDocument,
  getOrCreateChat,
  isStopRequested,
  listMessages,
  releaseRun,
  saveAssistantMessage,
  saveUserMessage,
  supersedeReply,
} from "@brandloop/db";
import {
  convertToModelMessages,
  createUIMessageStream,
  createUIMessageStreamResponse,
  InvalidToolInputError,
  NoSuchToolError,
  stepCountIs,
  type StopCondition,
  streamText,
  ToolCallRepairError,
  toUIMessageStream,
  type LanguageModel,
  type UIMessageStreamWriter,
} from "ai";
import type { ResearchProvider } from "./research/provider";
import { randomUUID } from "node:crypto";
import type { TurnContext, VisualsToolDeps } from "./context";
import { screenPdfAttachments } from "./attachments";
import { closingLine } from "./closing";
import { trimLongUserMessage, windowHistory } from "./history";
import { nextActiveTask, type TurnOutcome } from "./ledger";
import { LIMITS } from "./limits";
import { classifyOutcome, NOTICE, RETRYABLE, validPickerOutput, type Outcome } from "./outcome";
import { asksForSources, resolveTurnPlan, type TurnPlan } from "./plan";
import { detectRoute, routeMessage, type Route } from "./router";
import { isServerWrittenText } from "./server-text";
import { cleanSource, policyScreen, screenGenerated, screenUserText, type ChatSafety, type Screen } from "./safety";
import { scriptedModel } from "./mock";
import { finalizeAbortedParts, toStoredParts } from "./persist";
import { buildSystemPrompt, loadPromptInput } from "./prompt";
import type { RunRegistry } from "./registry";
import { titleChat } from "./title";
import { isAbort } from "./tools/run";
import { buildTools, type ChatUIMessage } from "./tools";
import { createTurnTrace, guardRepeats, traceTools } from "./trace";
import { resolveOptionPick, resolveTypedPick } from "./tools/options";
import { ActiveTaskSchema, type ActiveTask, type ChatRequestBody, type MessageMetadata } from "./types";

export type ChatDeps = {
  model: LanguageModel;
  ai: AiClient;
  embedder: Embedder | null;
  registry: RunRegistry;
  /** Runs work after the response is sent (Next's `after`). */
  after: (fn: () => Promise<void>) => void;
  /** Dated research (Task W9). Null or absent: the web is not searched. */
  research?: ResearchProvider | null;
  /** Image tools (suggest, propose, edit). Null or absent: the tools are not offered. */
  visuals?: VisualsToolDeps | null;
  /** Stores the ideas the chat picker showed, as origin "chat" ideas of the current week. */
  saveIdeas?: TurnContext["saveIdeas"];
  /** Reads the text of a PDF attachment (by its URL) so it can be screened for injected instructions. Absent: PDFs go through as files. */
  attachmentText?: (url: string, profileId: string) => Promise<string | null>;
  /** Moderation, per-profile rate limit and daily cost cap. Absent: no checks. */
  safety?: ChatSafety | null;
  now?: () => Date;
  generateId?: () => string;
  /** Whole-turn deadline; past it the turn is aborted and its partial reply saved. Default 285 s (route max 300 s). */
  turnTimeoutMs?: number;
};

const TURN_TIMEOUT_MS = 285_000;
const DEFAULT_TITLE = "New chat";

export const UNSAVED_MESSAGE = "This reply wasn't saved.";
export const STREAM_ERROR_TEXT = "Something went wrong while answering. Try again.";

/** Chat errors use Kleo's `{code, cause}` shape; `error` repeats the cause for our other routes' clients. */
export function chatError(code: string, cause: string, status: number, extra: object = {}): Response {
  return Response.json({ code, cause, error: cause, ...extra }, { status });
}

const CHAT_ERRORS = {
  chat_not_found: { status: 404, cause: "Chat not found." },
  chat_turn_active: { status: 409, cause: "This chat is still finishing its last reply." },
  message_id_conflict: { status: 400, cause: "That message id belongs to another message." },
} as const;

/** A retried POST that must not run again: the message already has a good reply, or it isn't the newest. */
class TurnComplete extends Error {}

/** The request is turned away after the lock was taken (a limit denial): the response is sent as it is. */
class TurnDenied extends Error {
  constructor(readonly response: Response) {
    super("turn denied");
  }
}

/** The 429 or 503 for a denied limit check. */
function limitResponse(denied: Extract<LimitResult, { ok: false }>): Response {
  const unavailable = denied.kind === "unavailable";
  return Response.json(
    { code: unavailable ? "limits_unavailable" : denied.kind === "rate" ? "rate_limited" : "daily_limit", cause: limitMessage(denied), error: limitMessage(denied), retryAfterSec: denied.retryAfterSec },
    { status: unavailable ? 503 : 429, headers: { "Retry-After": String(denied.retryAfterSec) } },
  );
}

/** A tool body threw something unexpected. Carries only the tool name to the stream. */
class ToolStepError extends Error {
  constructor(readonly toolName: string, cause: unknown) {
    super(`tool ${toolName} threw`, { cause });
    this.name = "ToolStepError";
  }
}

const safeName = (name: string) => name.replace(/[^\w.-]/g, "").slice(0, 60) || "that tool";

/** A short, provider-free summary of why a tool input was rejected, from the zod issues in the cause chain. */
function issueSummary(err: unknown): string {
  let cur: unknown = err;
  for (let depth = 0; cur && depth < 6; depth++) {
    const issues = (cur as { issues?: unknown }).issues;
    if (Array.isArray(issues) && issues.length > 0) {
      return issues
        .slice(0, 3)
        .map((i: { path?: unknown[]; message?: string }) => {
          const path = Array.isArray(i.path) && i.path.length > 0 ? i.path.join(".") : "input";
          return `${path}: ${String(i.message ?? "invalid").slice(0, 80)}`;
        })
        .join("; ")
        .slice(0, 240);
    }
    cur = (cur as { cause?: unknown }).cause;
  }
  return "the input didn't match the tool's schema";
}

/**
 * Text for a recoverable step error the model can act on, or null when the error is a top-level stream
 * failure. Never includes stacks, provider text or the thrown message.
 */
function toolErrorText(err: unknown): string | null {
  const e = ToolCallRepairError.isInstance(err) ? err.originalError : err;
  if (InvalidToolInputError.isInstance(e)) {
    return `Invalid input for ${safeName(e.toolName)}: ${issueSummary(e)}. Fix the input and call it again.`;
  }
  if (NoSuchToolError.isInstance(e)) {
    return `There is no tool named ${safeName(e.toolName)}. Use only the tools you were given.`;
  }
  if (e instanceof ToolStepError) return `Failed: the ${safeName(e.toolName)} step hit an unexpected error.`;
  return null;
}

/** Our tools report expected failures as strings; anything they throw is tagged so the stream can tell it from a model failure. */
export function tagToolErrors<T extends Record<string, unknown>>(tools: T): T {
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
        try {
          return await exec.apply(t, args);
        } catch (err) {
          // The daily budget ran out (or its counter is down) as this tool started a model call: a refusal the model can relay.
          if (isAiLimitError(err)) return `Refused: ${limitMessage(err.result)}`;
          if (isAbort(err)) throw err;
          log(`tool ${name} threw`, err);
          throw new ToolStepError(name, err);
        }
      },
    };
  }
  return out as T;
}

/** Inserts the server's closing line as a text part just before the stream's final `finish` chunk. */
function appendClosing<T extends { type: string }>(source: ReadableStream<T>, line: () => string | null, id: string): ReadableStream<T> {
  return source.pipeThrough(
    new TransformStream<T, T>({
      transform(chunk, controller) {
        const text = chunk.type === "finish" ? line() : null;
        if (text) {
          const textId = `${id}-closing`;
          for (const c of [{ type: "text-start", id: textId }, { type: "text-delta", id: textId, delta: text }, { type: "text-end", id: textId }]) controller.enqueue(c as unknown as T);
        }
        controller.enqueue(chunk);
      },
    }),
  );
}

/** Screens the finished reply: when the gate refuses it, a `data-retract` part goes out just before `finish` so the client replaces the message at once. */
function withRetraction<T extends { type: string }>(source: ReadableStream<T>, decide: (text: string) => Promise<string | null>): ReadableStream<T> {
  let text = "";
  return source.pipeThrough(
    new TransformStream<T, T>({
      async transform(chunk, controller) {
        const c = chunk as { type: string; delta?: unknown };
        if (c.type === "text-delta" && typeof c.delta === "string") text += c.delta;
        if (c.type === "finish") {
          const message = await decide(text);
          if (message) controller.enqueue({ type: "data-retract", data: { message } } as unknown as T);
        }
        controller.enqueue(chunk);
      },
    }),
  );
}

/**
 * The turn's last stage (spec A2): at the stream's `finish` (or `abort`) it works out the one outcome from what went
 * through, appends the fixed notice for an incomplete or timed-out turn (and the trimmed-input note), and sends the
 * outcome as message metadata, so the live message and the stored one say the same. Runs after the retraction stage,
 * so a retracted reply reads as refused.
 */
function withOutcome<T extends { type: string }>(
  source: ReadableStream<T>,
  o: {
    id: string;
    refusedInput: boolean;
    trimmed: boolean;
    failed: () => boolean;
    timedOut: () => boolean;
    stepLimitHit: () => boolean;
    onOutcome: (outcome: Outcome) => void;
  },
): ReadableStream<T> {
  let text = "";
  let retracted = false;
  const tools = new Map<string, { type: string; state: string; output?: unknown }>();
  return source.pipeThrough(
    new TransformStream<T, T>({
      transform(chunk, controller) {
        const c = chunk as unknown as { type: string; delta?: unknown; toolCallId?: unknown; toolName?: unknown; output?: unknown; finishReason?: unknown };
        if (c.type === "text-delta" && typeof c.delta === "string") text += c.delta;
        else if (c.type === "data-retract") retracted = true;
        else if (typeof c.toolCallId === "string" && c.type.startsWith("tool-")) {
          const known = tools.get(c.toolCallId);
          const name = typeof c.toolName === "string" ? c.toolName : undefined;
          if (c.type === "tool-output-available") tools.set(c.toolCallId, { type: known?.type ?? "tool-unknown", state: "output-available", output: c.output });
          else if (c.type === "tool-output-error" || c.type === "tool-input-error") tools.set(c.toolCallId, { type: known?.type ?? (name ? `tool-${name}` : "tool-unknown"), state: "output-error" });
          else if (name && !known) tools.set(c.toolCallId, { type: `tool-${name}`, state: "input-available" });
          else if (name && known) known.type = `tool-${name}`;
        }
        if (c.type === "finish" || c.type === "abort") {
          const finish = c.type === "abort" ? "aborted" : o.failed() ? "error" : "stop";
          const parts = [...(text.trim() ? [{ type: "text", text, state: "done" }] : []), ...tools.values()] as unknown as Part[];
          const outcome = classifyOutcome({ finish, timedOut: o.timedOut(), refused: o.refusedInput || retracted, parts, finishReason: typeof c.finishReason === "string" ? c.finishReason : undefined, stepLimitHit: o.stepLimitHit() });
          const notices: string[] = [];
          if (outcome === "incomplete") notices.push(NOTICE.incomplete);
          if (outcome === "timed-out") notices.push(NOTICE["timed-out"]);
          if (o.trimmed && ["reply", "picker", "questions", "post-created", "post-edited", "incomplete"].includes(outcome)) notices.push(NOTICE.trimmed);
          notices.forEach((line, i) => {
            const textId = `${o.id}-notice-${i}`;
            for (const part of [{ type: "text-start", id: textId }, { type: "text-delta", id: textId, delta: line }, { type: "text-end", id: textId }]) controller.enqueue(part as unknown as T);
          });
          controller.enqueue({ type: "message-metadata", messageMetadata: { outcome } } as unknown as T);
          o.onOutcome(outcome);
        }
        controller.enqueue(chunk);
      },
    }),
  );
}

/**
 * Wraps the finished response stream: once the upstream has closed (the SDK's end hook, where the reply is stored, runs
 * before that), a failed save is sent as a `data-unsaved` part, so the client can say the reply wasn't kept.
 */
function withUnsaved<T extends { type: string }>(source: ReadableStream<T>, unsaved: () => boolean): ReadableStream<T> {
  return source.pipeThrough(
    new TransformStream<T, T>({
      flush(controller) {
        if (unsaved()) controller.enqueue({ type: "data-unsaved", data: { message: UNSAVED_MESSAGE } } as unknown as T);
      },
    }),
  );
}

/** A stored reply the user may replace by sending the same message again: it failed, was stopped, timed out or came out empty. */
function isRetryableReply(context: unknown): boolean {
  const c = (context ?? {}) as { outcome?: unknown; finish?: unknown; refused?: unknown };
  if (typeof c.outcome === "string") return (RETRYABLE as ReadonlySet<string>).has(c.outcome);
  // Stored before outcomes existed: by how the stream ended.
  return c.refused !== true && (c.finish === "error" || c.finish === "aborted");
}

/** Maps a db `ChatError` to its response. `activeTurn` may be missing on a contended 409. */
export function chatErrorResponse(err: ChatError): Response {
  const { status, cause } = CHAT_ERRORS[err.code];
  return chatError(err.code, cause, status, err.code === "chat_turn_active" ? { activeTurn: err.activeTurn ?? null } : {});
}

function log(what: string, err: unknown) {
  if (isAbort(err)) return; // a stop is not an error
  console.error(`[agent] ${what}: ${err instanceof Error ? err.message : String(err)}`);
}

type Part = ChatUIMessage["parts"][number];
const FAILED_OUTPUT = /^(Failed:|Refused:|EXISTING_POST:)/;

/** A tool result that didn't do its job: a `Failed:`/`Refused:` string, an `{error}` object or a question back. */
function failedOutput(output: unknown): boolean {
  if (typeof output === "string") return FAILED_OUTPUT.test(output);
  if (!output || typeof output !== "object") return false;
  const o = output as { error?: unknown; status?: unknown };
  return typeof o.error === "string" || o.status === "needs-user-input";
}

/** The picker this reply left open, for the task ledger. */
function pendingPicker(parts: Part[]): { id: string; question: string } | null {
  for (const p of [...(parts as { type: string; toolCallId?: string; state?: string; output?: unknown }[])].reverse()) {
    if ((p.type !== "tool-presentOptions" && p.type !== "tool-generateIdeas") || p.state !== "output-available" || typeof p.toolCallId !== "string") continue;
    const question = (p.output as { question?: unknown } | undefined)?.question;
    if (typeof question === "string") return { id: p.toolCallId, question };
  }
  return null;
}

/** The ledger's summary of each specialist handoff made this turn. */
function handoffSummaries(handoffs: TurnContext["handoffs"]): TurnOutcome["handoffs"] {
  return [...handoffs.values()].map((h) => {
    const payload = h.payload as { readiness?: unknown } | null;
    return {
      id: h.handoffId,
      specialist: h.specialist,
      readiness: typeof payload?.readiness === "string" ? payload.readiness : null,
      confidence: h.confidence,
      parentAction: h.parentAction,
      requestDigest: h.requestDigest,
      hasMissingInput: h.missingInput.length > 0,
      missingFacts: Array.isArray((h.payload as { missingFacts?: unknown } | null)?.missingFacts)
        ? ((h.payload as { missingFacts: unknown[] }).missingFacts.filter((f): f is string => typeof f === "string"))
        : [],
    };
  });
}

function toolResults(parts: Part[]): TurnOutcome["toolResults"] {
  const out: TurnOutcome["toolResults"] = [];
  for (const p of parts) {
    if (!p.type.startsWith("tool-")) continue;
    const t = p as { state?: string; output?: unknown };
    if (t.state !== "output-available" && t.state !== "output-error") continue;
    const ok = t.state === "output-available" && !failedOutput(t.output);
    out.push({ toolName: p.type.slice("tool-".length), ok });
  }
  return out;
}

/** The last non-empty line of the newest assistant message in the window, for the router. */
function lastLine(window: ChatUIMessage[]): string {
  const m = [...window].reverse().find((x) => x.role === "assistant");
  const text = m ? textOf(m.parts as Part[]) : "";
  return text.split("\n").filter((l) => l.trim()).at(-1)?.trim() ?? "";
}

const textOf = (parts: Part[]) =>
  parts
    .filter((p): p is Extract<Part, { type: "text" }> => p.type === "text")
    .map((p) => p.text)
    .join("\n")
    .trim();

/**
 * One chat turn (design §3, §12): lock the chat, store the user's message, window the history, build the
 * prompt and tools, then stream `streamText` as a UI message stream. `onEnd` always runs, even on stop or
 * a dropped client, because the registry reads its SSE copy to the end; it saves the assistant message
 * with the next task ledger and releases the lock in a `finally`.
 */
export async function runChatTurn(
  deps: ChatDeps,
  caller: { userId: string; profileId: string },
  body: ChatRequestBody,
): Promise<Response> {
  const now = deps.now ?? (() => new Date());
  const newId = deps.generateId ?? (() => randomUUID());
  const { profileId, userId } = caller;
  const { id: chatId, runId } = body;
  const requestMessageId = body.message.id;
  // Every model call of this turn (the orchestrator, specialists, ideas, hooks, title, embeddings, moderation) reports to the usage ledger for this caller.
  const who = { userId, profileId, chatId };
  // Tool steps, timings and tokens of this turn, stored with the reply for debugging (no text, inputs or outputs).
  const trace = createTurnTrace();
  // Identical tool calls the model repeated this turn; the second one ends the turn.
  const repeatState = { repeats: 0 };
  const metered = {
    ai: bindUsage(deps.ai, who),
    embedder: deps.embedder ? bindEmbedder(deps.embedder, who) : null,
    moderate: deps.safety ? bindModerate(deps.safety.moderate, who) : null,
  };

  const totalText = body.message.parts.reduce((n, p) => n + (p.type === "text" ? p.text.length : 0), 0);
  if (totalText > LIMITS.messageChars) {
    return chatError(
      "message_too_long",
      `That message is too long. Keep it under ${LIMITS.messageChars.toLocaleString("en-US")} characters.`,
      413,
    );
  }

  // An admin paused AI for this account: refuse before anything is stored or any model is called. A database or counter
  // error answers "briefly unavailable" (503), never a 500. The rate and budget charge comes later, once the lock is held
  // and the request is known to be a turn that will run (see prepareTurn).
  let blocked: boolean | undefined;
  try {
    blocked = await deps.safety?.isBlocked?.(userId);
  } catch (err) {
    log("usage check failed", err);
    return limitResponse({ ok: false, kind: "unavailable", retryAfterSec: 60 });
  }
  if (blocked) {
    return Response.json({ code: "ai_paused", cause: AI_PAUSED_MESSAGE, error: AI_PAUSED_MESSAGE }, { status: 403 });
  }

  let defaultTitle: boolean;
  // Set when this request made the chat: a refusal before any message is stored must not leave it behind, empty, in the sidebar.
  let createdHere = false;
  try {
    const { chat, created } = await getOrCreateChat(profileId, userId, chatId);
    createdHere = created;
    defaultTitle = chat.title === DEFAULT_TITLE;
    // The lock's clock is the server's, not the injectable turn clock.
    await claimRun(chatId, runId, requestMessageId);
  } catch (err) {
    if (createdHere) await discardEmptyChat(profileId, chatId).catch((e) => log("removing the empty chat", e));
    if (err instanceof ChatError) return chatErrorResponse(err);
    throw err;
  }

  /** Set when a document tool's text was flagged: the stored reply becomes this refusal. */
  let blockedMessage: string | null = null;
  let setup;
  let verdict: Screen;
  let plan: TurnPlan;
  let instructions: string;
  try {
    setup = await prepareTurn();
    const { ctx, prevTask, controller, userText } = setup;
    // The screening and the router run side by side. Text the server's own catalogue wrote skips the user rules (moderation
    // still runs); the request's `optionPick`, `quickLinkKey` and `uiAction` fields only count when the text matches.
    const serverWritten = isServerWrittenText({ text: userText, pickedAngle: ctx.pickedAngle ?? null, quickLinkKey: body.quickLinkKey ?? null });
    const answersMessage = /^Here are my answers:/.test(userText.trim());
    const hasPost = Boolean(ctx.documentRef.current);
    // The stage is already fixed by a pick, an answer, a quick link or a UI action; and a message the rules will refuse needs no route.
    const fixedByFacts = Boolean(ctx.pickedAngle) || answersMessage || Boolean(body.quickLinkKey) || Boolean(body.uiAction);
    const ruleRefused = Boolean(deps.safety) && !serverWritten && !policyScreen(userText).ok;
    const [screened, routed] = await Promise.all([
      screenRequest(userText, serverWritten),
      fixedByFacts || ruleRefused
        ? null
        : routeMessage(
            metered.ai,
            { userText, hasPost, pendingPicker: Boolean(prevTask?.pendingPicker), pendingQuestions: Boolean(prevTask && (prevTask.missingFacts.length > 0 || prevTask.handoffs.some((h) => h.hasMissingInput))), lastAssistantLine: lastLine(setup.window) },
            controller.signal,
          ),
    ]);
    verdict = screened;
    const route: Route | null = verdict.ok ? (routed?.route ?? detectRoute({ userText, hasPost })) : null;
    plan = resolveTurnPlan({
      verdictOk: verdict.ok,
      route,
      pickedAngle: Boolean(ctx.pickedAngle),
      answersMessage,
      hasPost,
      webSearchEnabled: body.webSearchEnabled,
      hasResearchProvider: Boolean(deps.research),
      uiAction: Boolean(body.uiAction || body.quickLinkKey),
      allTools: Object.keys(setup.tools),
      routeSource: routed?.source ?? "facts",
      wantsSources: asksForSources(userText),
    });
    ctx.plan = plan;
    ctx.route = route;
    ctx.research.required = plan.researchRequired;
    // A refused message is answered by a fixed reply, so the full prompt is never built for it.
    instructions = verdict.ok ? buildSystemPrompt(await loadPromptInput(ctx, prevTask)) : "Reply with the fixed message only.";
  } catch (err) {
    deps.registry.finish(chatId, runId);
    await releaseRun(chatId, runId).catch((e) => log("release after failed setup", e));
    if (createdHere) await discardEmptyChat(profileId, chatId).catch((e) => log("removing the empty chat", e));
    if (err instanceof ChatError) return chatErrorResponse(err);
    if (err instanceof TurnComplete) return chatError("chat_turn_complete", err.message, 409, { activeTurn: null });
    if (err instanceof TurnDenied) return err.response;
    log("chat turn setup failed", err);
    return chatError("internal_error", STREAM_ERROR_TEXT, 500);
  }
  const { ctx, window, modelMessages, prevTask, controller, userText, trimmed, replaced } = setup;
  // A refused message still gets a normal turn (stored, streamed, lock released), answered by a fixed reply and no tools.
  if (!verdict.ok) log(`input refused (${verdict.kind})`, new Error("policy"));
  const tools = verdict.ok ? setup.tools : ({} as typeof setup.tools);
  const turnModel = verdict.ok ? deps.model : scriptedModel([{ text: verdict.message }], { chunkDelayMs: 5 });

  const assistantId = newId();
  const createdAt = now().toISOString();
  const modelId = typeof turnModel === "string" ? turnModel : turnModel.modelId;
  const metadata: MessageMetadata = { createdAt, modelId };
  let streamFailed = false;
  let charged = false;
  let usageSoFar = 0;
  let outputRefused = false;
  /** Set when the finished reply was refused by the output gate (or a tool's text was): the client was told to replace it. */
  let retractedMessage: string | null = null;

  /** Top-level failures (model, network, processing) fail the turn; tool step errors are recoverable. */
  const streamErrorText = (err: unknown) => {
    streamFailed = true;
    // Out of credits, a rejected key or an outage: say so plainly, and never pass provider text on to the user.
    const unavailable = aiErrorUserMessage(err);
    if (reportProviderError(err, "chat stream failed") === "other") log("chat stream error", err);
    return unavailable ?? STREAM_ERROR_TEXT;
  };
  // The SDK reports an invalid tool call twice: once with the error object (tool-input-error), then with
  // its string form (tool-output-error). Remember the text made for the object so the string maps to it.
  const toolErrorByMessage = new Map<string, string>();
  const uiErrorText = (err: unknown) => {
    if (typeof err === "string") {
      const known = toolErrorByMessage.get(err);
      if (known) return known;
      if (/^AI_(InvalidToolInputError|NoSuchToolError|ToolCallRepairError)\b/.test(err)) {
        return "That tool call was invalid. Check the tool name and input, then try again.";
      }
      return streamErrorText(err);
    }
    const text = toolErrorText(err);
    if (text === null) return streamErrorText(err);
    const cause = ToolCallRepairError.isInstance(err) ? err.originalError : err;
    if (InvalidToolInputError.isInstance(cause)) trace.recordInvalidInput(safeName(cause.toolName));
    if (err instanceof Error) {
      toolErrorByMessage.set(String(err), text);
      toolErrorByMessage.set(err.message, text);
    }
    return text;
  };

  // The turn deadline is one signal of its own, so a timeout can be told from a user's Stop.
  const deadline = AbortSignal.timeout(deps.turnTimeoutMs ?? TURN_TIMEOUT_MS);
  const timedOut = () => deadline.aborted && !controller.signal.aborted;
  let stepsFinished = 0;
  /** The outcome the stream ended with, when it ended through a `finish` or `abort` chunk. */
  let liveOutcome: Outcome | null = null;

  // A picker ends the turn only once its tool produced a valid output. A forced call that failed validation lets one more step run.
  const pickerShown: StopCondition<typeof tools> = ({ steps }) =>
    (steps.at(-1)?.toolResults ?? []).some((r) => r.toolName === "presentOptions" && validPickerOutput(r.output));

  // The ideas step ends the turn too, once it has put its picker on screen (a failed step lets the model explain).
  const ideasShown: StopCondition<typeof tools> = ({ steps }) =>
    (steps.at(-1)?.toolResults ?? []).some((r) => r.toolName === "generateIdeas" && typeof r.output === "object" && r.output !== null);

  // A finished draft on a picked angle, or a finished edit, ends the turn: the server writes the fixed closing line.
  let closing: string | null = null;
  const closeAfter: StopCondition<typeof tools> = ({ steps }) => {
    closing = closingLine({ steps, pickedAngle: Boolean(ctx.pickedAngle), userText });
    return closing !== null;
  };

  // The model made the same successful call again, twice: it is looping, so the turn ends here instead of at the step limit.
  const repeating: StopCondition<typeof tools> = () => repeatState.repeats >= 2;

  /** Set when storing the finished reply failed. */
  let saveFailed = false;
  const stream = createUIMessageStream<ChatUIMessage>({
    originalMessages: window,
    generateId: () => assistantId,
    execute: ({ writer }) => {
      ctx.writer = writer as unknown as UIMessageStreamWriter;
      const result = streamText({
        model: turnModel,
        instructions,
        // A refused message is answered by the fixed reply: its attachments are never fetched or sent.
        messages: verdict.ok ? modelMessages : [{ role: "user" as const, content: "(refused)" }],
        tools,
        // Fixed for the whole turn from server facts, so the tool list stays a stable cached prefix.
        activeTools: plan.activeTools as never,
        // A picker ends the turn: the user answers it, then the next turn writes.
        stopWhen: [stepCountIs(LIMITS.steps), pickerShown, ideasShown, closeAfter, repeating],
        maxOutputTokens: LIMITS.maxOutputTokens,
        // One cache key per profile: its turns share the static prompt and tool list prefix.
        providerOptions: { openai: { promptCacheKey: `orbit-chat:${profileId}` } },
        abortSignal: AbortSignal.any([controller.signal, deadline]),
        // Another instance may have asked this run to stop (POST /api/chat/stop landed elsewhere).
        prepareStep: async ({ stepNumber }) => {
          if (await isStopRequested(chatId, runId).catch(() => false)) controller.abort();
          // Server-decided research: the first step is a researchTopic call, whatever the model would have chosen.
          if (stepNumber === 0 && plan.firstTool === "researchTopic") return { toolChoice: { type: "tool" as const, toolName: "researchTopic" } } as never;
          // Server-decided angles: a new post on a bare topic, or an explicit ask for angles, opens the panel (after research when that ran first).
          if (plan.anglesStep !== null && stepNumber === plan.anglesStep) return { toolChoice: { type: "tool" as const, toolName: "presentOptions" } } as never;
          return {};
        },
        onError: ({ error }) => {
          streamFailed = true;
          // Provider failures are logged once, by class and status; anything else keeps its message.
          if (reportProviderError(error, "chat model failed") === "other") log("chat model error", error);
        },
        onStepFinish: (step) => {
          stepsFinished++;
          trace.recordModelStep(step.usage);
          usageSoFar += (step.usage?.inputTokens ?? 0) + (step.usage?.outputTokens ?? 0);
        },
        onFinish: ({ totalUsage }) => {
          charged = true;
          if (verdict.ok) {
            reportUsage({ ...who, feature: "chat", model: modelId, inputTokens: totalUsage?.inputTokens ?? 0, outputTokens: totalUsage?.outputTokens ?? 0, ok: !streamFailed });
          }
        },
      });
      // Keep the model stream flowing to the end no matter who reads the UI stream.
      void Promise.resolve(result.consumeStream({ onError: () => {} })).catch(() => {});
      writer.merge(
        withOutcome(withRetraction(appendClosing(toUIMessageStream<typeof tools, ChatUIMessage>({
          stream: result.stream,
          tools,
          originalMessages: window,
          generateMessageId: () => assistantId,
          sendReasoning: false,
          sendSources: true,
          messageMetadata: ({ part }) => (part.type === "start" || part.type === "finish" ? metadata : undefined),
          onError: uiErrorText,
        }), () => closing, assistantId), async (text) => {
          // The finished reply passes the output gate before the stream closes; a refusal is sent as a retract event.
          if (!verdict.ok || !deps.safety || streamFailed) return null;
          if (blockedMessage) return (retractedMessage = blockedMessage);
          const out = await screenGenerated(text, metered.moderate!);
          if (out.ok) return null;
          log("assistant reply withheld (output gate)", new Error("policy"));
          return (retractedMessage = out.message);
        }), {
          id: assistantId,
          refusedInput: !verdict.ok,
          trimmed,
          failed: () => streamFailed,
          timedOut,
          stepLimitHit: () => stepsFinished >= LIMITS.steps,
          onOutcome: (o) => (liveOutcome = o),
        }),
      );
    },
    onError: streamErrorText,
    onEnd: async ({ responseMessage, isAborted, outcome, finishReason }) => {
      try {
        const failed = streamFailed || outcome.status === "failed" || finishReason === "error";
        const finish = isAborted ? "aborted" : failed ? "error" : "stop";
        let parts = toStoredParts(responseMessage.parts);
        if (finish !== "stop") parts = finalizeAbortedParts(parts);
        // Stopped, failed or timed-out turns never reach onFinish but still cost money: charge what was seen, else an estimate.
        if (finish !== "stop" && verdict.ok && !charged) {
          charged = true;
          const estIn = Math.ceil((instructions.length + JSON.stringify(modelMessages).length) / 4);
          const estOut = Math.ceil(textOf(parts).length / 4) + 200;
          const usage = { inputTokens: Math.max(usageSoFar, estIn), outputTokens: estOut };
          reportUsage({ ...who, feature: "chat", model: modelId, ...usage, ok: false });
        }
        if (blockedMessage) {
          outputRefused = true;
          parts = [{ type: "text", text: blockedMessage }] as typeof parts;
        } else if (retractedMessage && finish === "stop") {
          // The reply was already streamed and retracted live; what is stored (and shown on reload) is the refusal instead.
          outputRefused = true;
          parts = [{ type: "text", text: retractedMessage }] as typeof parts;
        }

        // One outcome per turn: what the live stream ended with, else worked out from what was stored.
        const refusedFinal = !verdict.ok || outputRefused;
        const turnOutcome: Outcome = refusedFinal
          ? "refused"
          : finish === "stop" && liveOutcome
            ? liveOutcome
            : classifyOutcome({ finish, timedOut: timedOut(), refused: false, parts, finishReason: finishReason ?? undefined, stepLimitHit: stepsFinished >= LIMITS.steps });

        const turn: TurnOutcome = {
          requestMessageId,
          requestText: userText,
          assistantText: textOf(parts),
          outcome: turnOutcome,
          toolResults: toolResults(parts),
          handoffs: handoffSummaries(ctx.handoffs),
          artifact: ctx.documentRef.current
            ? { id: ctx.documentRef.current.id, title: ctx.documentRef.current.title }
            : null,
          picker: pendingPicker(parts),
          now: now(),
        };
        // A refused exchange leaves the task ledger alone, so its text never reaches a later prompt.
        const activeTask = !verdict.ok || outputRefused ? prevTask : nextActiveTask(prevTask, turn, () => ctx.taskId);

        // A retry replaces the reply it answers: the old one stays in the database, marked, and drops out of every read.
        for (const id of replaced) await supersedeReply(chatId, id);
        await saveAssistantMessage(chatId, {
          id: assistantId,
          runId,
          parts,
          metadata: { ...(responseMessage.metadata ?? {}), ...metadata, outcome: turnOutcome },
          context: {
            requestMessageId,
            runId,
            activeTask,
            documentId: ctx.documentRef.current?.id ?? null,
            modelId,
            finish,
            outcome: turnOutcome,
            plan,
            trace: trace.finish(turnOutcome),
            ...(!verdict.ok || outputRefused ? { refused: true } : {}),
          },
        });
        if (defaultTitle && userText) deps.after(async () => void (await titleChat(metered.ai, chatId, userText)));
      } catch (err) {
        saveFailed = true;
        log("saving the assistant message failed", err);
      } finally {
        await releaseRun(chatId, runId).catch((e) => log("releasing the run failed", e));
        deps.registry.finish(chatId, runId);
      }
    },
  });

  return createUIMessageStreamResponse({
    stream: withUnsaved(stream, () => saveFailed),
    consumeSseStream: ({ stream: sse }) => deps.registry.attach(chatId, runId, sse),
  });

  /** The input gate: the message text (rules unless server-written, then moderation), then any attached images. */
  async function screenRequest(text: string, serverWritten: boolean): Promise<Screen> {
    if (!deps.safety) return { ok: true };
    const typed = await screenUserText(text, metered.moderate!, { serverWritten });
    if (!typed.ok) return typed;
    const urls = body.message.parts.flatMap((p) => (p.type === "file" && p.mediaType.startsWith("image/") ? [p.url] : []));
    if (urls.length > 0 && deps.safety.moderateImages) {
      const m = await deps.safety.moderateImages(urls, profileId).catch(() => null);
      // Fail closed: an image whose check could not run is not sent to the model.
      if (!m || m.unavailable) return { ok: false, kind: "unchecked", message: IMAGE_UNCHECKED_MESSAGE };
      if (m.flagged) return refusal("moderation");
    }
    return { ok: true };
  }

  /** Everything between taking the lock and streaming. Any throw here releases the lock. */
  async function prepareTurn() {
    // Classify the request before anything is stored or charged: a new message, a retry of one whose reply failed, a
    // message that already has a good reply, or one that is no longer the newest.
    const loaded = await listMessages(profileId, chatId);
    const ownAt = loaded.findIndex((m) => m.id === requestMessageId && m.role === "user");
    const own = ownAt >= 0 ? loaded[ownAt] : undefined;
    let replaced: string[] = [];
    if (own) {
      const after = loaded.slice(ownAt + 1);
      if (after.some((m) => m.role === "user")) throw new TurnComplete("This message isn't the newest in the chat. Reload the conversation.");
      const replies = after.filter((m) => m.role === "assistant" && (m.context as { requestMessageId?: unknown } | null)?.requestMessageId === requestMessageId);
      // A retried POST (same message id) after a good reply: never answer twice. The client adopts the stored reply
      // through GET /api/chat/:id/messages. A failed, stopped, timed-out or incomplete reply is replaced.
      if (replies.some((m) => !isRetryableReply(m.context))) throw new TurnComplete("This message already has a reply.");
      replaced = replies.map((m) => m.id);
    }

    // The rate and budget charge: an accepted turn (new or retry) counts once; a turned-away request costs nothing.
    let denied: LimitResult | undefined;
    try {
      denied = await deps.safety?.check(profileId, userId);
    } catch (err) {
      log("usage check failed", err);
      denied = { ok: false, kind: "unavailable", retryAfterSec: 60 };
    }
    if (denied && !denied.ok) throw new TurnDenied(limitResponse(denied));

    if (!own) {
      await saveUserMessage(chatId, {
        id: requestMessageId,
        parts: body.message.parts,
        metadata: body.message.metadata ?? { createdAt: now().toISOString() },
        context: {
          runId,
          selectedKnowledgeBaseIds: body.selectedKnowledgeBaseIds,
          selectedWritingStyleId: body.selectedWritingStyleId,
          webSearchEnabled: body.webSearchEnabled,
          documentContext: body.documentContext ?? null,
          quickLinkKey: body.quickLinkKey ?? null,
          uiAction: body.uiAction ?? null,
          optionPick: body.optionPick ?? null,
        },
      });
    }
    // The conversation as the model sees it: replies this run replaces are gone, and a new message is last.
    const stored = [
      ...loaded.filter((m) => !replaced.includes(m.id)),
      ...(own ? [] : [{ id: requestMessageId, role: "user" as const, parts: body.message.parts as unknown[], metadata: body.message.metadata ?? null, context: null, createdAt: now() }]),
    ];
    // The stored copy wins over a retry's body, so the model, the ledger and the title all see one text.
    const userText = textOf((own?.parts ?? body.message.parts) as Part[]);
    const fullHistory = stored.map((m) => ({
      id: m.id,
      role: m.role,
      parts: m.parts,
      ...(m.metadata ? { metadata: m.metadata } : {}),
    })) as ChatUIMessage[];
    // A message above the history budget is read cut to it, and the reply says so (spec A8).
    const { messages: history, trimmed } = trimLongUserMessage(fullHistory, requestMessageId);
    const window = windowHistory(history);
    // Messages refused by safety (and the reply that refused them) never reach the model again.
    const refusedReplies = stored.filter((m) => m.role === "assistant" && (m.context as { refused?: unknown } | null)?.refused === true);
    const refusedIds = new Set(refusedReplies.map((m) => (m.context as { requestMessageId?: string }).requestMessageId));
    const modelWindow = windowHistory(history.filter((m) => !(m.role === "user" && refusedIds.has(m.id)) && !(m.role === "assistant" && refusedReplies.some((x) => x.id === m.id))));
    const newest = window.at(-1);
    if (newest?.role !== "user" || newest.id !== requestMessageId) {
      throw new TurnComplete("This message isn't the newest in the chat. Reload the conversation.");
    }

    const lastTask = [...stored].reverse().find((m) => m.role === "assistant" && (m.context as { activeTask?: unknown } | null)?.activeTask !== undefined);
    const parsed = ActiveTaskSchema.safeParse((lastTask?.context as { activeTask?: unknown } | null)?.activeTask);
    const prevTask: ActiveTask | null = parsed.success ? parsed.data : null;

    // A typed "2nd" or a clear label match to the picker this reply answers is a click on that option; any other text is the user's own answer.
    const optionPick = body.optionPick ?? (body.uiAction || body.quickLinkKey ? null : resolveTypedPick(stored, requestMessageId, userText));
    const pickedAngle = resolveOptionPick(stored, optionPick);

    // The user's own words in this chat so far (this message last): what the claims reviewer may treat as supported.
    const earlier = stored.filter((m) => m.role === "user" && m.id !== requestMessageId).slice(-29).map((m) => textOf(m.parts as Part[]));
    const userTexts = [...earlier, userText].filter((t) => t.trim());

    const ctx: TurnContext = {
      profileId,
      userId,
      chatId,
      runId,
      requestMessageId,
      userText,
      userTexts,
      // Continue the active task's id, so tools and the ledger agree on it.
      taskId: prevTask?.status === "active" ? prevTask.taskId : newId(),
      ai: metered.ai,
      embedder: metered.embedder,
      selections: {
        knowledgeIds: body.selectedKnowledgeBaseIds,
        writingStyleId: body.selectedWritingStyleId,
        webSearchEnabled: body.webSearchEnabled,
        quickLinkKey: body.quickLinkKey ?? null,
        formatId: body.selectedFormatId,
      },
      writer: null,
      handoffs: new Map(),
      pickedAngle,
      documentRef: { current: await getChatDocument(profileId, chatId) },
      documentContext: body.documentContext ?? null,
      visuals: deps.visuals ?? null,
      saveIdeas: deps.saveIdeas ?? null,
      cleanSource,
      screenText: deps.safety
        ? async (text) => {
            const out = await screenGenerated(text, metered.moderate!);
            if (out.ok) return null;
            blockedMessage = out.message;
            return out.message;
          }
        : undefined,
      now,
      research: {
        provider: deps.research ?? null,
        brief: null,
        calls: 0,
        // Set from the turn plan once the message is screened and routed.
        required: false,
      },
      deadline: new Date(Date.now() + (deps.turnTimeoutMs ?? TURN_TIMEOUT_MS)),
    };
    const tools = tagToolErrors(traceTools(guardRepeats(buildTools(ctx), repeatState), trace));
    // A PDF with an injected passage reaches the model as cleaned, framed text instead of the file.
    const screenedWindow = deps.attachmentText ? await screenPdfAttachments(modelWindow, (url) => deps.attachmentText!(url, profileId)) : modelWindow;
    const modelMessages = await convertToModelMessages(screenedWindow, { tools, ignoreIncompleteToolCalls: true });
    const controller = deps.registry.start(chatId, runId);
    return { ctx, tools, window, modelMessages, prevTask, controller, userText, trimmed, replaced };
  }
}
