import { LIMITS } from "./limits";
import type { ChatUIMessage } from "./tools";

export const OMITTED_OUTPUT = "[output omitted; call the tool again if you need it]";

type WindowOpts = { maxMessages: number; maxChars: number; fullToolOutputs: number; maxToolOutputChars: number };
type Part = ChatUIMessage["parts"][number];

const DEFAULTS: WindowOpts = {
  maxMessages: LIMITS.historyMessages,
  maxChars: LIMITS.historyChars,
  fullToolOutputs: LIMITS.historyFullToolOutputs,
  maxToolOutputChars: LIMITS.historyToolOutputChars,
};

const isReasoning = (p: Part) => p.type === "reasoning" || p.type === "reasoning-file";
const isToolWithOutput = (p: Part): p is Part & { output: unknown } =>
  (p.type.startsWith("tool-") || p.type === "dynamic-tool") && "output" in p && p.output !== undefined;
/**
 * Provider-executed tools (OpenAI's hosted `web_search`) are left out of past turns. OpenAI only accepts a
 * replayed `web_search_call` (or its item reference) together with the reasoning item that produced it, and
 * reasoning is never replayed, so keeping them made every later message in a chat that once searched fail.
 * The reply text that used the results stays.
 */
const isProviderExecuted = (p: Part) => "providerExecuted" in p && p.providerExecuted === true;

const isPicker = (p: Part) => p.type === "tool-presentOptions" || p.type === "tool-generateIdeas";

/** A picker's stored output without its hidden writing briefs (the model is told the options, never the briefs). */
function withoutBriefs(output: unknown): unknown {
  if (!output || typeof output !== "object" || !("briefs" in output)) return output;
  const { briefs: _briefs, ...rest } = output as Record<string, unknown>;
  return rest;
}

function truncateOutput(output: unknown, max: number): unknown {
  const text = typeof output === "string" ? output : JSON.stringify(output);
  if (text === undefined || text.length <= max) return output;
  return `${text.slice(0, max)}\n[truncated: ${(text.length - max).toLocaleString("en-US")} more characters]`;
}

const size = (m: ChatUIMessage) => JSON.stringify(m.parts).length;

/** Drop leading messages until the window starts at a user message. */
function fromFirstUser(messages: ChatUIMessage[]): ChatUIMessage[] {
  const i = messages.findIndex((m) => m.role === "user");
  return i === -1 ? [] : messages.slice(i);
}

/**
 * The history window sent to the orchestrator (design §7.2). Pure: returns new messages and never
 * mutates its input. Reasoning and provider-executed steps are dropped; old tool outputs are replaced by a note
 * (inputs stay); large outputs are truncated; then the oldest messages go until the window fits the char budget.
 * The window always starts at a user message.
 */
export function windowHistory(messages: ChatUIMessage[], opts: Partial<WindowOpts> = {}): ChatUIMessage[] {
  const o = { ...DEFAULTS, ...opts };
  let window = fromFirstUser(messages.slice(-o.maxMessages));

  // The newest picker is kept whole however far back it is: the user may still be answering it.
  const latestPicker = window.findLastIndex((m) => m.parts.some((p) => isPicker(p) && isToolWithOutput(p)));
  window = window.map((m, i) => {
    const old = i < window.length - o.fullToolOutputs;
    const parts = m.parts.filter((p) => !isReasoning(p) && !isProviderExecuted(p)).map((p) => {
      if (!isToolWithOutput(p)) return p;
      if (isPicker(p)) return { ...p, output: old && i !== latestPicker ? OMITTED_OUTPUT : withoutBriefs(p.output) } as Part;
      return { ...p, output: old ? OMITTED_OUTPUT : truncateOutput(p.output, o.maxToolOutputChars) } as Part;
    });
    return { ...m, parts };
  });

  // Drop the oldest messages to fit, but never past the newest user message. A single newest user
  // message larger than the budget is still sent whole: the route rejects anything over
  // LIMITS.messageChars with a 413 before it gets here, so that size is bounded.
  const lastUser = window.findLastIndex((m) => m.role === "user");
  let first = 0;
  let total = window.reduce((s, m) => s + size(m), 0);
  while (total > o.maxChars && first < lastUser) {
    total -= size(window[first]!);
    first++;
  }
  return fromFirstUser(window.slice(first));
}

/**
 * A newest user message above the history budget is cut to it before it reaches the model (spec A8), instead of being
 * sent whole. Only its text parts shrink, from the end; the caller tells the user that only the first part was read.
 * Pure: the stored message is untouched.
 */
export function trimLongUserMessage(
  messages: ChatUIMessage[],
  id: string,
  opts: { maxChars?: number } = {},
): { messages: ChatUIMessage[]; trimmed: boolean } {
  const maxChars = opts.maxChars ?? LIMITS.historyChars;
  const at = messages.findIndex((m) => m.id === id && m.role === "user");
  const message = messages[at];
  if (!message || size(message) <= maxChars) return { messages, trimmed: false };

  const overhead = JSON.stringify(message.parts.map((p) => (p.type === "text" ? { ...p, text: "" } : p))).length;
  let budget = Math.max(1_000, maxChars - overhead);
  let parts = message.parts;
  // JSON escaping can make a cut longer than its characters, so shrink until the whole message fits.
  for (let i = 0; i < 30; i++) {
    let left = budget;
    parts = message.parts.map((p) => {
      if (p.type !== "text") return p;
      const text = p.text.slice(0, left);
      left -= text.length;
      return { ...p, text };
    });
    if (JSON.stringify(parts).length <= maxChars || budget <= 1_000) break;
    budget = Math.max(1_000, Math.floor(budget * 0.9));
  }
  return { messages: messages.map((m, i) => (i === at ? { ...m, parts } : m)), trimmed: true };
}
