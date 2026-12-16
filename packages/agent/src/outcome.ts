import type { ChatUIMessage } from "./tools";

/** How a chat turn ended (spec A2). Exactly one per turn; stored in the assistant message's context and metadata. */
export type Outcome = "reply" | "picker" | "questions" | "post-created" | "post-edited" | "refused" | "stopped" | "timed-out" | "failed" | "incomplete";

/** Fixed lines the server adds to a reply. Copy is fixed: do not reword. */
export const NOTICE = {
  incomplete: "I didn't manage to finish that. Try again, or tell me a bit more about what you want.",
  "timed-out": "That took too long, so I stopped. Your post is saved as far as it got. Try again.",
  trimmed: "Your message was very long, so I read only the first part.",
} as const;

/** Outcomes the user may retry: the reply is replaced when the same message is sent again. */
export const RETRYABLE: ReadonlySet<Outcome> = new Set<Outcome>(["failed", "stopped", "timed-out", "incomplete"]);

type Part = ChatUIMessage["parts"][number];
type ToolLike = { type: string; state?: string; output?: unknown };

/** String results that mean a tool did not do its job. Shared with the turn trace. */
export const FAILED_OUTPUT = /^(Failed:|Refused:|Skipped:|EXISTING_POST:|NO_POST:|STALE_|EDIT_REQUIREMENTS_MISSED)/;
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;

/** A tool result that did its job: not a `Failed:`/`Refused:` string and not an `{error}` object. */
function okResult(p: ToolLike): boolean {
  if (p.state !== "output-available") return false;
  if (typeof p.output === "string") return !FAILED_OUTPUT.test(p.output);
  if (isRecord(p.output)) return typeof p.output.error !== "string";
  return p.output !== undefined && p.output !== null;
}

/** A picker the user can answer: its tool result carries a question and at least two options. */
export function validPickerOutput(output: unknown): boolean {
  return isRecord(output) && typeof output.question === "string" && Array.isArray(output.options) && output.options.length >= 2;
}

/** Tools whose successful result is a card the user sees, whatever the reply says. */
const CARD_TOOLS = new Set(["generateHooks", "analyzePost", "proposeDocumentEdits", "suggestVisuals", "proposeVisual", "editVisual", "delegateEditing"]);

const hasText = (parts: Part[]) => parts.some((p) => p.type === "text" && p.text.trim() !== "");

export type OutcomeInput = {
  finish: "stop" | "aborted" | "error";
  timedOut: boolean;
  refused: boolean;
  parts: Part[];
  finishReason: string | undefined;
  stepLimitHit: boolean;
};

/**
 * One outcome for a finished turn. A refused input or a retracted reply is `refused`; an abort is `stopped` or
 * `timed-out`; an error is `failed`. Otherwise what the user was left with decides: a picker, the writer's questions, a
 * saved or edited post, or text. Intentional stops (a picker shown, the server's closing line) are never `incomplete`;
 * only a finish with no text and no visible result is, whether the model stopped early, hit the length limit or ran out
 * of steps.
 */
export function classifyOutcome(input: OutcomeInput): Outcome {
  if (input.refused) return "refused";
  if (input.finish === "aborted") return input.timedOut ? "timed-out" : "stopped";
  if (input.finish === "error") return "failed";
  const tools = (input.parts as unknown as ToolLike[]).filter((p) => p.type.startsWith("tool-"));
  const named = (name: string) => tools.filter((p) => p.type === `tool-${name}` && okResult(p));
  if (tools.some((p) => (p.type === "tool-presentOptions" || p.type === "tool-generateIdeas") && p.state === "output-available" && validPickerOutput(p.output))) return "picker";
  if (tools.some((p) => p.type === "tool-delegateWriting" && p.state === "output-available" && isRecord(p.output) && (p.output.status === "needs-user-input" || (isRecord(p.output.payload) && p.output.payload.readiness === "needs-user-input")))) return "questions";
  if (named("createDocument").some((p) => isRecord(p.output) && p.output.success === true)) return "post-created";
  if (named("updateDocument").some((p) => isRecord(p.output) && p.output.success === true)) return "post-edited";
  if (hasText(input.parts)) return "reply";
  if (tools.some((p) => okResult(p) && CARD_TOOLS.has(p.type.slice("tool-".length)))) return "reply";
  return "incomplete";
}
