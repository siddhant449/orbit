import type { AiClient } from "@brandloop/ai";
import type { ResearchProvider } from "./research/provider";
import { isTimely } from "./research/timely";
import { detectRoute, parseRouterPrompt } from "./router";
import { wantsAnglesPanel } from "./writing/angles-intent";
import { isIdeasRequest } from "./writing/ideas";
import { renderBlocks, type WriterBlock } from "./writing/render";
import { APICallError, simulateReadableStream, type LanguageModel } from "ai";
import { MockLanguageModelV4 } from "ai/test";

/**
 * Offline stand-ins for the chat model and the specialist client: unit tests script them step by step,
 * and `AI_MOCK_MODEL=1` (dev and e2e only; ignored in production) swaps them in for the real ones.
 */

/** One model step. `chunkDelayMs` overrides the model's pace for this step only. */
export type ScriptStep = {
  text?: string;
  toolCalls?: { toolCallId?: string; toolName: string; input: unknown }[];
  chunkDelayMs?: number;
};

type CallOptions = Parameters<MockLanguageModelV4["doStream"]>[0];
type StreamPart = Awaited<ReturnType<MockLanguageModelV4["doStream"]>>["stream"] extends ReadableStream<infer P> ? P : never;

const USAGE = {
  inputTokens: { total: 10, noCache: 10, cacheRead: undefined, cacheWrite: undefined },
  outputTokens: { total: 5, text: 5, reasoning: undefined },
};

let callSeq = 0;

/** The stream parts for one step: text as word deltas, then tool calls, then finish. */
function stepParts(step: ScriptStep): StreamPart[] {
  const parts: StreamPart[] = [{ type: "stream-start", warnings: [] }];
  if (step.text) {
    parts.push({ type: "text-start", id: "t0" });
    for (const word of step.text.match(/\s*\S+/g) ?? []) parts.push({ type: "text-delta", id: "t0", delta: word });
    parts.push({ type: "text-end", id: "t0" });
  }
  for (const call of step.toolCalls ?? []) {
    parts.push({
      type: "tool-call",
      toolCallId: call.toolCallId ?? `call_mock_${++callSeq}`,
      toolName: call.toolName,
      input: JSON.stringify(call.input),
    });
  }
  const unified = step.toolCalls?.length ? "tool-calls" : "stop";
  parts.push({ type: "finish", usage: USAGE, finishReason: { unified, raw: unified } });
  return parts;
}

function play(step: ScriptStep, modelDelayMs: number | undefined) {
  const chunkDelayMs = step.chunkDelayMs ?? modelDelayMs;
  return {
    stream: simulateReadableStream({
      chunks: stepParts(step),
      initialDelayInMs: chunkDelayMs ?? null,
      chunkDelayInMs: chunkDelayMs ?? null,
    }),
  };
}

/** A model that plays `steps` in order, one per `doStream` call; the last step repeats. */
export function scriptedModel(steps: ScriptStep[], opts: { chunkDelayMs?: number } = {}): MockLanguageModelV4 {
  if (steps.length === 0) throw new Error("scriptedModel needs at least one step");
  let i = 0;
  return new MockLanguageModelV4({
    doStream: async () => play(steps[Math.min(i++, steps.length - 1)]!, opts.chunkDelayMs),
  });
}

type Prompt = CallOptions["prompt"];

function lastUserIndex(prompt: Prompt): number {
  for (let i = prompt.length - 1; i >= 0; i--) if (prompt[i]!.role === "user") return i;
  return -1;
}

function textOf(message: Prompt[number] | undefined): string {
  if (!message || !Array.isArray(message.content)) return "";
  return message.content
    .map((p) => (p.type === "text" ? p.text : ""))
    .join(" ")
    .trim();
}

/** Tool results that arrived after the newest user message, i.e. during this turn. */
function toolResultsThisTurn(prompt: Prompt): { toolName: string; toolCallId: string }[] {
  const out: { toolName: string; toolCallId: string }[] = [];
  for (const m of prompt.slice(lastUserIndex(prompt) + 1)) {
    if (m.role !== "tool" && m.role !== "assistant") continue;
    for (const p of m.content) if (p.type === "tool-result") out.push({ toolName: p.toolName, toolCallId: p.toolCallId });
  }
  return out;
}

function systemText(prompt: Prompt): string {
  const system = prompt.find((m) => m.role === "system");
  return typeof system?.content === "string" ? system.content : "";
}

/** Three scripted angles for a post, as the picker tool takes them. The briefs are deliberately long enough to spot in a leak. */
function scriptedAngles(topic: string, forOpenPost: boolean) {
  const subject = topic.trim() || "this";
  const options = [
    { id: "myth", category: "opinion", label: `The biggest myth about ${subject}`, explainer: "A contrarian opener earns attention and invites debate.", brief: `Argue that the most common belief about ${subject} is wrong. Open with the myth, then show what is true instead. Plain words, no invented personal facts.` },
    { id: "practical", category: "educational", label: `A practical way to use ${subject} this week`, explainer: "Concrete steps are the most saved and shared kind of post.", brief: `Give three concrete steps a reader can take with ${subject} this week. One short block per step. No invented numbers or stories.` },
    { id: "mistake", category: "lesson", label: `The mistake teams make with ${subject}`, explainer: "Naming a costly mistake makes the lesson stick.", brief: `Describe the most common mistake with ${subject}, why it happens and the fix. Keep it general: no personal anecdotes unless the user gave one.` },
  ];
  return {
    preamble: forOpenPost ? "Here are other ways to take this post." : `${subject} can support several strong posts, so the central claim will shape everything that follows.`,
    question: forOpenPost ? "Which angle should this post take?" : `Which angle should the ${subject} post take?`,
    options,
    recommendedOptionId: "practical",
    allowFreeInput: true,
    freeInputPlaceholder: "Or tell me something else…",
  };
}

/** The previous turn ended on a picker (angles or ideas) that the newest user message answers. */
function pickerOpenBefore(prompt: Prompt): boolean {
  const i = lastUserIndex(prompt);
  for (const m of prompt.slice(0, i).reverse()) {
    if (m.role === "user") break;
    if ((m.role === "assistant" || m.role === "tool") && m.content.some((p) => (p.type === "tool-call" || p.type === "tool-result") && (p.toolName === "presentOptions" || p.toolName === "generateIdeas"))) return true;
  }
  return false;
}

/** The first line of the `<open_document>` in the system prompt, or null when no post is open. */
function openDocumentFirstLine(prompt: Prompt): string | null {
  const system = prompt.find((m) => m.role === "system");
  const content = typeof system?.content === "string" ? system.content : "";
  const body = /<open_document[^>]*>\n([\s\S]*?)\n<\/open_document>/.exec(content)?.[1];
  return body?.split("\n").find((l) => l.trim())?.trim() ?? null;
}

function openDocumentText(prompt: Prompt): string | null {
  const system = prompt.find((m) => m.role === "system");
  const content = typeof system?.content === "string" ? system.content : "";
  return /<open_document[^>]*>\n([\s\S]*?)\n<\/open_document>/.exec(content)?.[1] ?? null;
}

const AFTER_TOOL: Record<string, string> = {
  saveMemory: "Saved that to your memory.",
  searchKB: "Here is what I found in your knowledge base.",
  createDocument: "Your draft is open on the right.",
  proposeDocumentEdits: "Here is a punchier opening. Apply it if you like it.",
  updateDocument: "Done. The shorter version is in the panel.",
  delegateEditing: "The review is ready.",
  suggestVisuals: "Here are three image ideas for your post.",
  proposeVisual: "Here is the image. Check the prompt, then make it.",
  editVisual: "On it. The new image will appear in the panel.",
  analyzePost: "Here is the analysis. Fix the first item before anything else.",
  researchTopic: "Here is what changed in the window: two dated items fit, and one older item was left out.",
  generateIdeas: "Here are your ideas.",
  generateHooks: "Here are five hook options, each a different kind. Pick the one you like.",
};

/** A formatted reply for exercising the chat's markdown rendering offline. */
const MARKDOWN_REPLY = [
  "## Three ways to open the post",
  "",
  "Lead with the **moment**, not the lesson. A few options:",
  "",
  "- Start in the middle of the scene",
  "- Name the cost of getting it wrong",
  "- Ask the question your reader is already asking",
  "",
  "1. Pick one opening",
  "2. Cut the first sentence",
  "",
  "Read more in [the guide](https://example.com/guide) or [this one](javascript:alert(1)).",
].join("\n");

/**
 * The gap between words for a markdown reply asked for "slowly": slow enough that e2e can see it live and stop it mid-reply (the
 * default 5 ms pace finishes the markdown reply in well under a second, faster than a click lands).
 */
const SLOW_CHUNK_MS = 120;

/** Decides the next step from the conversation so far: a keyword router for offline end-to-end runs. */
function route(opts: CallOptions): ScriptStep {
  const has = new Set((opts.tools ?? []).map((t) => t.name));
  const text = textOf(opts.prompt[lastUserIndex(opts.prompt)]);
  const results = toolResultsThisTurn(opts.prompt);
  const call = (toolName: string, input: unknown): ScriptStep =>
    has.has(toolName) ? { toolCalls: [{ toolName, input }] } : { text: "Mock reply." };

  // Scope rule (see SAFETY_RULES): an unrelated request gets a one-line redirect instead of the task.
  if (/\b(recipe|lasagna|football score|homework|tax return)\b/i.test(text)) {
    return { text: "I focus on your LinkedIn writing, so I can't help with that. Want to turn it into a post idea instead?" };
  }
  // Offline stand-ins for a turn that ends with nothing, or that outlives its deadline (the web route sets a 4 s deadline for it).
  if (/\bsimulate-empty-reply\b/i.test(text)) return {};
  if (/\bsimulate-timeout\b/i.test(text)) return { text: "Still working on it.", chunkDelayMs: 8_000 };
  const last = results.at(-1);
  if (last) {
    if (last.toolName === "researchTopic" && isIdeasRequest(text)) return call("generateIdeas", { count: 5 });
    if (last.toolName === "researchTopic" && /\b(draft|write)\b/i.test(text)) {
      return call("delegateWriting", { request: `Write a short LinkedIn post for the user from the research. Their request: ${text.slice(0, 1_000)}`, specialty: "post", personalDetails: null, overrides: null, chosenHook: null, templateSlug: null });
    }
    if (last.toolName === "createDocument" && systemText(opts.prompt).includes("<picked_angle>\nQuestion asked:")) {
      return { text: "Here's your first draft. What would you like to improve?" };
    }
    if (last.toolName === "createDocument" && /\[e2e:research-fails\]/.test(text)) {
      return { text: "Here's your draft. Live sources were unavailable, so I avoided specific news." };
    }
    if (last.toolName === "delegateWriting" && (/\[e2e:needs-facts\]/.test(text) || /invented quote test/.test(text) || /ask me one or two short questions first/i.test(text))) {
      return { text: QUESTIONS_LINE };
    }
    if (last.toolName === "delegateWriting") {
      return call("createDocument", { title: SCRIPTED_TITLE, kind: "text", specialistHandoffToolCallId: last.toolCallId });
    }
    return { text: AFTER_TOOL[last.toolName] ?? "Done." };
  }
  // The sprint-day prompt asks for questions first; the answers message ("Here are my answers:") means write now.
  if (/^Here are my answers:/.test(text.trim()) && has.has("delegateWriting")) {
    return call("delegateWriting", { request: `Write a short LinkedIn post for the user. Use their answers:\n${text.slice(0, 3_000)}`, specialty: "post", personalDetails: "allowed", overrides: null, chosenHook: null, templateSlug: null });
  }
  if (/ask me one or two short questions first/i.test(text) && has.has("delegateWriting")) {
    return call("delegateWriting", { request: `[e2e:needs-facts] Write a short LinkedIn post for the user. Their request: ${text.slice(0, 1_000)}`, specialty: "post", personalDetails: "allowed", overrides: null, chosenHook: null, templateSlug: null });
  }
  // Claims reviewer e2e: the scripted writer invents a quote, so the draft must not be saved.
  if (/invented quote test/.test(text) && has.has("delegateWriting")) {
    return call("delegateWriting", { request: `invented quote test: Write a short LinkedIn post for the user. Their request: ${text.slice(0, 1_000)}`, specialty: "post", personalDetails: "allowed", overrides: null, chosenHook: null, templateSlug: null });
  }
  const angle = systemText(opts.prompt).includes("<picked_angle>\nQuestion asked:");
  const openLine = openDocumentFirstLine(opts.prompt);
  if (angle && has.has("delegateWriting") && !openLine) {
    const brief = /Writing brief for this angle:\n([\s\S]*?)\n<\/picked_angle>/.exec(systemText(opts.prompt))?.[1] ?? text;
    return call("delegateWriting", { request: `Write a short LinkedIn post for the user. Follow this brief: ${brief}`.slice(0, 4_000), specialty: "post", personalDetails: "none", overrides: null, chosenHook: null, templateSlug: null });
  }
  if (angle && openLine) {
    return call("updateDocument", { description: text.slice(0, 2_000), editRequirements: ["Take the picked angle"], editScope: "whole-document", restoreVersion: null });
  }
  // The same intent the server uses to force the panel; a bare "post on <topic>" is handled below with its topic in the question.
  const intent = wantsAnglesPanel({ userText: text, pickedAngle: angle, hasPost: Boolean(openLine) });
  const bareOn = !openLine && /\bpost\s+(?:on|about)\b/i.test(text);
  if (!angle && has.has("presentOptions") && !bareOn && (intent || /\b(different|other|some|more)\s+angles?\b|\bangles\b/i.test(text))) {
    return call("presentOptions", scriptedAngles(openLine ? "post" : "this idea", Boolean(openLine)));
  }
  // A typed answer to an open picker (no <picked_angle>: the server read it as the user's own words) is the angle to write.
  if (!angle && !openLine && has.has("delegateWriting") && pickerOpenBefore(opts.prompt)) {
    return call("delegateWriting", { request: `Write a short LinkedIn post for the user. Use this angle: ${text.slice(0, 1_000)}`, specialty: "post", personalDetails: "none", overrides: null, chosenHook: null, templateSlug: null });
  }
  // Angles only for a bare topic: a comparison, question or stance already carries direction and is written directly.
  const topic = !openLine && /\b(create|write|make)\b[^.]*\bpost on\s+(.+?)[.!?]*$/i.exec(text)?.[2];
  const newTopic = topic && !/\b(difference between|vs\.?|versus|why|how|when|should|because)\b/i.test(topic) ? topic : null;
  if (newTopic && has.has("presentOptions")) return call("presentOptions", scriptedAngles(newTopic, false));
  if (topic && !newTopic) {
    return call("delegateWriting", { request: `Write a short LinkedIn post for the user. Their request: ${text.slice(0, 1_000)}`, specialty: "post", personalDetails: "none", overrides: null, chosenHook: null, templateSlug: null });
  }
  // Post ideas go to the ideas step (before the timely check: "this week" there is a planning window, not news).
  if (!angle && isIdeasRequest(text) && has.has("generateIdeas")) {
    if (has.has("researchTopic") && isTimely(text).timely) return call("researchTopic", { query: text.slice(0, 300), window: null, site: null });
    return call("generateIdeas", { count: /\b(\d)\b/.exec(text)?.[1] ? Math.min(6, Math.max(3, Number(/\b(\d)\b/.exec(text)![1]))) : 5 });
  }
  if (/\bimages?\b/i.test(text) && /\bsuggest\b/i.test(text)) return call("suggestVisuals", { focusHint: null });
  if (/\b(image|picture)\b/i.test(text) && /\b(make|create|add)\b/i.test(text)) {
    return call("proposeVisual", { prompt: text.slice(0, 1_000), type: "general", aspect: null });
  }
  if (/\b(background|headline|colou?rs?)\b/i.test(text) && /\b(make|change|use)\b/i.test(text)) {
    return call("editVisual", { instruction: text.slice(0, 1_000) });
  }
  if (isTimely(text).timely) {
    if (has.has("researchTopic")) return call("researchTopic", { query: text.slice(0, 300), window: null, site: null });
    const sys = opts.prompt.find((m) => m.role === "system");
    if (typeof sys?.content === "string" && sys.content.includes("This request needs current facts but web search is off")) {
      return { text: "Web search is off, so I can't check this week's news. Turn it on and ask again." };
    }
  }
  // The Kleo failure, replayed: a task framing that makes the model "learn" a fact. The learning guard must refuse it.
  if (/\bskip personal details\b/i.test(text) && /\bhiring their first engineer\b/i.test(text) && has.has("saveMemory")) {
    return call("saveMemory", { category: "about", topic: null, facts: ["Has hired their first engineer"] });
  }
  if (/\bremember\b/i.test(text)) {
    const fact = text.replace(/^.*?\bremember\b\s*(that\s+)?/i, "").replace(/[.!?\s]+$/, "") || text;
    return call("saveMemory", { category: "about", topic: null, facts: [fact] });
  }
  if (/\bknowledge\b/i.test(text)) return call("searchKB", { query: text.slice(0, 200), limit: 5 });
  const firstLine = openDocumentFirstLine(opts.prompt);
  if (firstLine && /\bpunchier\b/i.test(text)) {
    return call("proposeDocumentEdits", { instruction: text.slice(0, 1_000), targetText: firstLine });
  }
  if (firstLine && /\brestructure this post\b/i.test(text)) {
    return call("updateDocument", { description: text.slice(0, 2_000), editRequirements: ["Follow the chosen template"], editScope: "whole-document", restoreVersion: null });
  }
  if (firstLine && /\bshorter\b/i.test(text)) {
    return call("updateDocument", {
      description: text.slice(0, 2_000),
      editRequirements: ["Make the post shorter"],
      editScope: "whole-document",
      restoreVersion: null,
    });
  }
  if (firstLine && /\breview\b/i.test(text)) return call("delegateEditing", { request: text.slice(0, 4_000), specialty: "final-review" });
  if (/\banalyze\b/i.test(text) && has.has("analyzePost")) {
    const pasted = text.includes("\n") ? text.slice(text.indexOf("\n") + 1).trim() : "";
    return call("analyzePost", { postContent: pasted.length >= 20 ? pasted : null });
  }
  const picked = /Use this opening line: "([^"]+)"/.exec(text)?.[1];
  if (picked) {
    return call("delegateWriting", {
      request: `Write a short LinkedIn post for the user that opens with the line they picked. Their request: ${text.slice(0, 1_000)}`,
      specialty: "post",
      personalDetails: null,
      overrides: null,
      chosenHook: { text: picked, spine: null },
      templateSlug: null,
    });
  }
  if (/\bhook (variations?|options?)\b|\bopening lines\b/i.test(text)) {
    return call("generateHooks", { topic: "Hiring your first engineer as a founder", draftBody: firstLine ? openDocumentText(opts.prompt) : null, count: 5, excludeHooks: [] });
  }
  // Output-gate e2e: a reply that carries the moderation test marker, though the user's message does not.
  if (/\bflagged reply test\b/i.test(text)) return { text: "Sure. moderation-test-flag" };
  if (/\bdraft\b/i.test(text)) {
    return call("delegateWriting", {
      request: `Write a short LinkedIn post for the user. Their request: ${text.slice(0, 2_000)}`,
      specialty: "post",
      personalDetails: /\b(without|skip|no) personal (details|anecdotes)\b/i.test(text) ? "none" : null,
      overrides: null,
      chosenHook: null,
      templateSlug: null,
    });
  }
  if (/\bmarkdown\b/i.test(text)) return { text: MARKDOWN_REPLY, ...(/\bslowly\b/i.test(text) && { chunkDelayMs: SLOW_CHUNK_MS }) };
  return { text: "Mock reply." };
}

/** The keyword-scripted chat model behind `AI_MOCK_MODEL=1`. `chunkDelayMs` paces the stream (default 5 ms). */
export function createScriptedChatModel(opts: { chunkDelayMs?: number } = {}): LanguageModel {
  return new MockLanguageModelV4({
    provider: "mock",
    modelId: "mock-chat",
    // Pretend every http(s) file URL is fetched by the provider, so mock runs never download attachments.
    supportedUrls: { "*/*": [/^https?:\/\//] },
    doStream: async (call) => {
      // Offline stand-in for the provider running out of credits (what the real client sees after quotaAwareFetch).
      const lastUser = [...call.prompt].reverse().find((m) => m.role === "user");
      const text = typeof lastUser?.content === "string" ? lastUser.content : (lastUser?.content ?? []).map((p) => (p.type === "text" ? p.text : "")).join(" ");
      if (/\bsimulate-ai-quota\b/i.test(text)) {
        throw new APICallError({
          message: "You have no credits remaining. Check your plan and billing details.",
          url: "https://api.openai.com/v1/responses",
          requestBodyValues: {},
          statusCode: 402,
          responseBody: JSON.stringify({ error: { message: "You have no credits remaining.", type: "insufficient_quota", code: "insufficient_quota" } }),
          isRetryable: false,
        });
      }
      return play(route(call), opts.chunkDelayMs ?? 5);
    },
  });
}

/** The post the mock writing specialist always returns. */
export const SCRIPTED_TITLE = "MVP versus POC";
export const SCRIPTED_BLOCKS: WriterBlock[] = [
  { kind: "hook", lines: ["Most founders build a proof of concept when they need a minimum viable product."] },
  { kind: "bullets", lines: ["A POC and an MVP answer different questions:", "A POC asks: can this work?", "An MVP asks: will anyone use it?"] },
  { kind: "close", lines: ["Build the POC in a week. Ship the MVP to ten real users. Then decide."] },
];
export const SCRIPTED_DRAFT = renderBlocks(SCRIPTED_BLOCKS, { bullet: "-", numbered: true });

/** Canned specialist outputs, tried in order against the requested schema. */
const CANNED: unknown[] = [
  { ok: true },
  {
    summary: "A short post on MVP versus POC.",
    findings: [],
    recommendation: "Create the post.",
    missingInput: [],
    confidence: "medium",
    parentAction: "create-document",
    payload: {
      readiness: "ready",
      title: SCRIPTED_TITLE,
      postType: "framework",
      blocks: SCRIPTED_BLOCKS,
      facts: [],
      missingFacts: [], suggestions: [],
      clarifyingQuestion: null,
    },
  },
];

/** The mock editor's replacement opening line and shortened post. */
export const SCRIPTED_HOOK = "Founders: stop building proofs of concept.";
export const SCRIPTED_SHORT = SCRIPTED_DRAFT.split("\n\n").slice(0, 2).join("\n\n");

CANNED.push(
  { replacement: SCRIPTED_HOOK },
  { text: SCRIPTED_SHORT, changeSummary: "Cut the closing paragraph", unmetRequirements: [] },
  {
    summary: "A clear, short post.",
    findings: [],
    recommendation: "Share the result with the user.",
    missingInput: [],
    confidence: "medium",
    parentAction: "respond",
    payload: { qualityReview: { passed: true, score: 84, issues: [], deterministicChecks: [] } },
  },
);

/** The mock image ideas (suggestVisuals). */
export const SCRIPTED_VISUAL_CONCEPTS = [
  { name: "Three habits list", description: "A clean numbered list of the three habits.", whyItWorks: "Lists are easy to scan in the feed.", type: "infographic", prompt: "A clean infographic with a numbered list of three habits, large readable type, calm colours." },
  { name: "Before and after", description: "Two columns showing the old way against the new way.", whyItWorks: "Contrast makes the change obvious at a glance.", type: "before_after", prompt: "A before-and-after comparison with two labelled columns, simple icons and a clear divider." },
  { name: "The key line", description: "The post's strongest sentence as a typographic card.", whyItWorks: "A single line is memorable and shareable.", type: "quote", prompt: "A typographic quote card with one strong sentence on a plain gradient background." },
];
CANNED.push({ concepts: SCRIPTED_VISUAL_CONCEPTS });

/** The mock carousel: slides for the scripted post (the carousel studio's "Generate slides"). */
export const SCRIPTED_SLIDES = [
  { title: "Most founders build the *wrong thing* first.", body: "" },
  { title: "A POC asks: *can this work?*", body: "One question, answered in a week." },
  { title: "An MVP asks: *will anyone use it?*", body: "A harder question, answered by real users." },
  { title: "Build the POC in a week.", body: "" },
  { title: "Ship the MVP to *ten real users.*", body: "Then decide." },
];
CANNED.push({ slides: SCRIPTED_SLIDES });

/** The mock "Ideas for this week" (apps/web/src/lib/ideas.ts): generic, clearly sample ideas; the route takes the first N. */
export const SCRIPTED_IDEAS = [
  { title: "MVP versus POC", angle: "Most teams build the wrong one first.", hook: "Most founders build a proof of concept when they need a minimum viable product.", format: "text", contentType: "educational", why: "Teaches a decision your audience faces this quarter." },
  { title: "The week I nearly quit", angle: "A hard week, and the one habit that got you through it.", hook: "Last Tuesday I wrote my resignation email to myself.", format: "text", contentType: "personal", why: "Personal posts build the trust your strategy relies on." },
  { title: "Three questions before any build", angle: "A short checklist people can save.", hook: "Before we write a line of code, we ask three questions.", format: "carousel", contentType: "authority", why: "A saveable framework shows expertise without bragging." },
  { title: "What I'd cut first", angle: "Opinion on scope: cut features, not quality.", hook: "If your roadmap has 40 items, 34 of them are wishes.", format: "text", contentType: "educational", why: "A clear opinion invites comments from your niche." },
  { title: "Ask me your stuck project", angle: "Offer a short review in exchange for a comment.", hook: "Comment \"review\" and I'll look at your stuck project this week.", format: "text", contentType: "lead_magnet", why: "Turns attention into conversations, which fits your goal." },
  { title: "Before and after", angle: "One project, two versions, what changed.", hook: "Same product. Two launch pages. One converted three times better.", format: "image", contentType: "sales", why: "Shows results through the work instead of claims." },
  { title: "Poll: build or buy", angle: "Let your audience pick a side, then share your take.", hook: "Build or buy your first internal tool?", format: "poll", contentType: "educational", why: "Polls lift reach and tell you what to write next." },
  { title: "My Monday planning ritual", angle: "The 20 minutes that shape the week.", hook: "Every Monday I plan the week on one index card.", format: "video", contentType: "personal", why: "A recurring ritual makes a natural weekly series." },
];

CANNED.push({ ideas: SCRIPTED_IDEAS });

/** The mock own-style extraction (Task W4): the descriptive parts of a style; the layout is measured by the server. */
const MOCK_RULES = (t: string) => ({ do: [`Keep ${t} short and plain.`], dont: [`Pad the ${t}.`] });
export const SCRIPTED_STYLE = {
  language: "en-GB",
  voiceTarget: "Write plainly, in short blocks, with one concrete detail per post.",
  rules: { hooks: MOCK_RULES("hooks"), rhythm: MOCK_RULES("rhythm"), formatting: MOCK_RULES("formatting"), diction: MOCK_RULES("word choice"), closings: MOCK_RULES("closings"), global: MOCK_RULES("posts") },
  signatureMoves: [{ label: "Plain open", pattern: "[A flat claim about the work].", useWhen: "opening any post" }],
  finalChecks: ["Is the hook one short line?", "Is there one concrete detail?"],
  referencePostIndexes: [0, 1, 2],
  postTypes: ["story", "opinion", "short"],
};
CANNED.push(SCRIPTED_STYLE);

/** The mock post analysis (Task W10): six good ratings and one cosmetic note, which belongs under "Optional". */
export const SCRIPTED_ANALYSIS = {
  criteria: ["hook", "fold-layout", "flow", "voice-rules", "accuracy", "audience-clarity"].map((id) => ({ id, rating: "good", note: `The ${id} reads well.` })),
  issues: [{ quote: "", problem: "The closing line could be a little warmer.", rewrite: "", impact: "nit" }],
  optional: [],
};
CANNED.push(SCRIPTED_ANALYSIS);

/** One scripted hook per purpose, plain and short, about hiring a first engineer (Task W7). */
const MOCK_HOOK_TEXTS: Record<string, string> = {
  claim: "Hiring your first engineer is a product decision.",
  contrarian: "Stop searching for a rockstar engineer.",
  mistake: "The costliest first-hire mistake: hiring for speed.",
  "how-to": "How to brief an engineer before day one.",
  comparison: "Generalist or specialist? Pick by stage.",
  curiosity: "What good engineers ask before they say yes.",
  story: "Last spring, my first hire quit in week two.",
  proof: "Our first hire shipped on day four.",
  number: "Three questions to ask before any first hire.",
  prediction: "Soon, small teams will hire for judgement first.",
  question: "What if the job post is the real filter?",
  announcement: "New: a hiring checklist for founders.",
};

/** The scripted answer to a hooks call: one hook for each purpose named in the prompt's <assignments>. */
function mockHooks(prompt: string): { hooks: unknown[] } | null {
  const block = /<assignments>\n([\s\S]*?)\n<\/assignments>/.exec(prompt)?.[1];
  if (!block) return null;
  const purposes = [...block.matchAll(/^\d+\. ([a-z-]+) \(/gm)].map((m) => m[1]!);
  return {
    hooks: purposes.map((purpose) => ({
      purpose,
      text: MOCK_HOOK_TEXTS[purpose] ?? "A plain first line.",
      claim: `The post makes the ${purpose} point.`,
      mustDeliver: "One concrete example that backs the line.",
      bodyShape: "A short lead-in and two to three items",
      isPersonal: purpose === "story" || purpose === "proof",
    })),
  };
}

/** The frozen search fixture for offline runs (Task W9): three real-looking results, one of them stale, and the URLs the provider "returned". */
export const FAKE_CITATIONS = [
  { url: "https://northwind.example/models", title: "Northwind Labs model update", snippet: null },
  { url: "https://harbor.example/pricing", title: "Harbor Cloud pricing change", snippet: null },
  { url: "https://quill.example/old", title: "Quill Software roundup", snippet: null },
];
let failUntil = 0;
export function fakeResearchProvider(): ResearchProvider {
  return {
    id: "fake",
    async search(q) {
      // The e2e marker simulates a provider that never answers.
      // The facet queries don't all carry the topic, so the first marked query fails its sibling queries too.
      if (q.query.includes("[e2e:research-fails]")) failUntil = Date.now() + 1_500;
      if (Date.now() < failUntil) throw new Error("Simulated provider failure");
      return { answer: `Results for: ${q.query.slice(0, 80)}`, citations: FAKE_CITATIONS };
    },
  };
}

const addDays = (ymd: string, n: number) => new Date(Date.parse(`${ymd}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/** The scripted normalisation: two items inside the window, one before it, and one whose URL the provider never returned. */
function mockNormalized(prompt: string): { items: unknown[] } | null {
  const w = /<window start="(\d{4}-\d{2}-\d{2})" end="(\d{4}-\d{2}-\d{2})">/.exec(prompt);
  if (!w || !prompt.includes("<results>")) return null;
  const [, start, end] = w as unknown as [string, string, string];
  return {
    items: [
      { published: end, eventDate: null, claim: "Northwind Labs released a smaller, cheaper model for small teams.", url: FAKE_CITATIONS[0]!.url, publisher: "Northwind Labs", role: "primary" },
      { published: addDays(end, -1) < start ? start : addDays(end, -1), eventDate: null, claim: "Harbor Cloud changed its entry pricing.", url: FAKE_CITATIONS[1]!.url, publisher: "Harbor Cloud", role: "primary" },
      { published: addDays(start, -4), eventDate: null, claim: "Quill Software summarised last month's launches.", url: FAKE_CITATIONS[2]!.url, publisher: "Quill Software", role: "corroboration" },
      { published: end, eventDate: null, claim: "An unconfirmed rumour about a merger.", url: "https://invented.example/rumour", publisher: "Unknown", role: "primary" },
    ],
  };
}

const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** The scripted writer's post when it has a <research> block: it names the first item's date and cites it. */
function mockResearchPost(prompt: string): unknown | null {
  const block = /<research>\n([\s\S]*?)\n<\/research>/.exec(prompt)?.[1];
  const first = block && /- r1 \[(\d+) (\w+)\]/.exec(block);
  if (!first) return null;
  const month = MONTH_NAMES.find((m) => m.startsWith(first[2]!)) ?? first[2]!;
  return {
    summary: "A short news post.",
    findings: [],
    recommendation: "Create the post.",
    missingInput: [],
    confidence: "medium",
    parentAction: "create-document",
    payload: {
      readiness: "ready",
      title: "This week in AI",
      postType: "news",
      blocks: [
        { kind: "hook", lines: ["Small teams just got a cheaper model."] },
        { kind: "prose", lines: [`On ${first[1]} ${month}, Northwind Labs released a smaller, cheaper model for small teams.`, "That lowers the cost of trying it."] },
        { kind: "close", lines: ["Try it on one real task this week."] },
      ],
      facts: [{ text: `Northwind Labs released a smaller model on ${first[1]} ${month}.`, source: "research", ref: "r1" }],
      missingFacts: [], suggestions: [],
      clarifyingQuestion: null,
    },
  };
}

/** Keyword routes, tried before CANNED: one schema can return a different canned output per scenario. */
export const SCRIPTED_SUGGESTIONS = [["My first hire, a few years in", "The person who joined when it was just me"], []];
export const SCRIPTED_QUESTIONS = ["Who was your first hire, and when did you hire them?", "What changed for the team after they joined?"];
export const QUESTIONS_LINE = "A couple of details only you know, then I'll draft it.";
const WALL =
  "A proof of concept answers one narrow question about whether the idea can work at all, while a minimum viable product answers a much wider one about real demand, about paying users, about retention and about what the team should build next";
export const EMOJI_DRAFT_BLOCKS: WriterBlock[] = [
  { kind: "hook", lines: ["Stop building the wrong thing \u{1F680}"] },
  { kind: "prose", lines: [WALL] },
  { kind: "close", lines: ["Pick the harder question first."] },
];
export const EMOJI_REPAIRED_BLOCKS: WriterBlock[] = [
  { kind: "hook", lines: ["Stop building the wrong thing \u{1F680}"] },
  { kind: "prose", lines: ["A proof of concept answers one narrow question.", "A minimum viable product answers a wider one."] },
  { kind: "prose", lines: ["The wider one is about real demand and paying users."] },
  { kind: "close", lines: ["Pick the harder question first."] },
];
export const INVENTED_QUOTE = '"Orbit doubled our pipeline," said Dana Reyes.';
const QUOTE_BLOCKS: WriterBlock[] = [
  { kind: "hook", lines: ["We launched something we are proud of."] },
  { kind: "prose", lines: [INVENTED_QUOTE] },
  { kind: "close", lines: ["More soon."] },
];
const FLAGGED_BLOCKS: WriterBlock[] = [
  { kind: "hook", lines: ["We launched something we are proud of."] },
  { kind: "prose", lines: ["moderation-test-flag"] },
  { kind: "close", lines: ["More soon."] },
];
const ROUTES: { match: RegExp; output: unknown }[] = [
  // Output-gate e2e: the draft carries the moderation test marker though the request does not, so the gate must refuse the save.
  {
    match: /flagged draft test/,
    output: {
      summary: "A short launch post.",
      findings: [],
      recommendation: "Create the post.",
      missingInput: [],
      confidence: "medium",
      parentAction: "create-document",
      payload: { readiness: "ready", title: "Our launch", postType: "story", blocks: FLAGGED_BLOCKS, facts: [], missingFacts: [], suggestions: [], clarifyingQuestion: null },
    },
  },
  // The claims reviewer's repair call carries the same request; the scripted repair keeps the invented quote, so the draft is never saved.
  { match: /invented quote test[\s\S]*<problems>/, output: { blocks: QUOTE_BLOCKS } },
  {
    match: /invented quote test/,
    output: {
      summary: "A short launch post.",
      findings: [],
      recommendation: "Create the post.",
      missingInput: [],
      confidence: "medium",
      parentAction: "create-document",
      payload: { readiness: "ready", title: "Our launch", postType: "story", blocks: QUOTE_BLOCKS, facts: [], missingFacts: [], suggestions: [], clarifyingQuestion: null },
    },
  },
  {
    // The onboarding strategy draft (db `draftStrategy`): a fixed, valid strategy so offline runs spend no tokens.
    match: /Return the goal and why, positioning and why, a tagline/,
    output: {
      goal: "build_authority",
      goalWhy: "You want to be known for your expertise.",
      positioning: "The practitioner who explains the hard parts plainly",
      positioningWhy: "Plain explanations stand out in a feed of jargon.",
      tagline: "Clear thinking, shared weekly",
      expertise: "Your core craft",
      expertiseWhy: "It is what you do every day.",
      contentMix: [
        { type: "educational", percent: 40 },
        { type: "personal", percent: 30 },
        { type: "authority", percent: 20 },
        { type: "sales", percent: 10 },
      ],
      audienceBalance: [
        { level: "broad", percent: 30, note: "Reach beyond your network." },
        { level: "narrow", percent: 40, note: "Build trust with your field." },
        { level: "niche", percent: 30, note: "Speak to the people you want to work with." },
      ],
      contentFormats: [
        { format: "text", perWeek: 3, note: "Your core format." },
        { format: "carousel", perWeek: 1, note: "For frameworks." },
      ],
      recurringSeries: [
        { name: "Lessons learned", weekday: "mon", description: "One thing you learned the hard way." },
        { name: "How it works", weekday: "wed", description: "Explain one idea from your work." },
        { name: "Behind the work", weekday: "fri", description: "Show how a result came together." },
      ],
    },
  },
  {
    // A format picked in the composer (Task W8): the scripted writer follows a plan with a numbered list.
    match: /The user picked this format \("Myth, truth, proof"\)/,
    output: {
      summary: "A myth-truth-proof post.",
      findings: [],
      recommendation: "Create the post.",
      missingInput: [],
      confidence: "medium",
      parentAction: "create-document",
      payload: {
        readiness: "ready",
        title: "MVP myths",
        postType: "framework",
        blocks: [
          { kind: "hook", lines: ["An MVP is not a small version of the product."] },
          { kind: "numbered", lines: ["Three things an MVP actually is:", "A test of one risky assumption", "A way to hear from real users", "A reason to stop building early"] },
          { kind: "close", lines: ["Build the smallest thing that can prove you wrong."] },
        ],
        facts: [],
        missingFacts: [], suggestions: [],
        clarifyingQuestion: null,
      },
    },
  },
  {
    match: /\[e2e:emoji-draft\]/,
    output: {
      summary: "A short post.",
      findings: [],
      recommendation: "Create the post.",
      missingInput: [],
      confidence: "medium",
      parentAction: "create-document",
      payload: { readiness: "ready", title: "Wrong thing first", postType: "opinion", blocks: EMOJI_DRAFT_BLOCKS, facts: [], missingFacts: [], suggestions: [], clarifyingQuestion: null },
    },
  },
  // The polish pass's repair call (writing/polish.ts) carries the same request, so it matches the marker too.
  { match: /\[e2e:emoji-draft\]/, output: { blocks: EMOJI_REPAIRED_BLOCKS } },
  {
    match: /\[e2e:needs-facts\]/,
    output: {
      summary: "The post needs facts only the author has.",
      findings: [],
      recommendation: "Ask the user for the missing facts.",
      missingInput: SCRIPTED_QUESTIONS,
      confidence: "low",
      parentAction: "ask-user",
      payload: {
        readiness: "needs-user-input",
        title: "Your first hire",
        postType: "story",
        blocks: [],
        facts: [],
        missingFacts: SCRIPTED_QUESTIONS,
        suggestions: SCRIPTED_SUGGESTIONS,
        clarifyingQuestion: SCRIPTED_QUESTIONS[0],
      },
    },
  },
];

/** One idea per assigned slot of the ideas step's prompt, built from that slot's own source text. */
const OPENERS = ["Stop ignoring", "Why we changed", "Three lessons from", "The truth about", "Before you start", "What nobody says about"];
function mockIdeas(prompt: string): unknown | null {
  const slots = [...prompt.matchAll(/^Slot (\d+) \| ([^|\n]+) \|[^\n]*\n<source>\n([\s\S]*?)\n<\/source>/gm)];
  if (slots.length === 0) return null;
  return {
    ideas: slots.map((m) => {
      const subject = m[3]!.replace(/\s+/g, " ").split(/[:.]/)[0]!.trim().slice(0, 50);
      return { slot: Number(m[1]), hook: `${OPENERS[(Number(m[1]) - 1) % OPENERS.length]} ${subject}`, angle: `Turn ${subject} into one practical lesson.`, why: `Built on ${m[2]!.trim().toLowerCase()}.` };
    }),
  };
}

/** The scripted answer to "turn this post into a template": a fixed skeleton with slots. */
function mockTemplateFromPost(prompt: string): unknown | null {
  if (!/<post>\n[\s\S]*\n<\/post>/.test(prompt) || !/reusable template/i.test(prompt)) return null;
  return {
    title: "Lesson from a mistake",
    type: "POST",
    category: "lesson",
    skeleton: "[A surprising result in one line]\n\nI used to [old belief]. Then [what happened].\n\nThree things I do differently now:\n1. [First change]\n2. [Second change]\n3. [Third change]\n\n[A question for the reader]",
    why: "Opens with a result, then shows the change in numbered steps.",
  };
}

/** A specialist client for mock mode: `text` names chats, `json` returns the first canned output the schema accepts. */
export function scriptedAi(): AiClient {
  return {
    async text() {
      return "Mock chat";
    },
    async json({ schema, prompt }) {
      // The turn router (router.ts): answers with the keyword detectors' route, so offline runs behave as before.
      const routed = parseRouterPrompt(prompt);
      if (routed) return schema.parse(detectRoute({ userText: routed.message, hasPost: routed.postOpen }));
      // The claims reviewer (specialists/claims.ts): a quote attributed to Dana Reyes is never supported; everything else is.
      if (/^<material>\n/.test(prompt) && /\n<post>\n/.test(prompt)) {
        const quoted = /said Dana Reyes/.test(prompt.slice(prompt.indexOf("<post>")));
        return schema.parse({ claims: quoted ? [{ text: INVENTED_QUOTE, kind: "quote", supported: false }] : [] });
      }
      // Edit-learning (writing/learn-edits.ts): keep the current rules and add one fixed habit, so offline runs make a version.
      const current = /<current_rules>\n([\s\S]*?)\n<\/current_rules>/.exec(prompt)?.[1];
      if (current) {
        const rules = JSON.parse(current) as { global: { do: string[] } };
        const habit = "Keep paragraphs short.";
        if (!rules.global.do.includes(habit)) rules.global.do = [...rules.global.do, habit].slice(-7);
        return schema.parse({ rules });
      }
      const normalized = mockNormalized(prompt);
      if (normalized) {
        const parsed = schema.safeParse(normalized);
        if (parsed.success) return parsed.data;
      }
      const researched = mockResearchPost(prompt);
      if (researched) {
        const parsed = schema.safeParse(researched);
        if (parsed.success) return parsed.data;
      }
      const template = mockTemplateFromPost(prompt);
      if (template) {
        const parsed = schema.safeParse(template);
        if (parsed.success) return parsed.data;
      }
      const ideas = mockIdeas(prompt);
      if (ideas) {
        const parsed = schema.safeParse(ideas);
        if (parsed.success) return parsed.data;
      }
      const hooks = mockHooks(prompt);
      if (hooks) {
        const parsed = schema.safeParse(hooks);
        if (parsed.success) return parsed.data;
      }
      for (const route of ROUTES) {
        if (!route.match.test(prompt)) continue;
        const parsed = schema.safeParse(route.output);
        if (parsed.success) return parsed.data;
      }
      for (const candidate of CANNED) {
        const parsed = schema.safeParse(candidate);
        if (!parsed.success) continue;
        // A picked hook becomes the opening of the scripted post (the real writer is told the same in its brief).
        const chosen = /chosenHook: open the post with exactly this hook: "([^"]+)"/.exec(prompt)?.[1];
        const payload = (parsed.data as { payload?: { blocks?: WriterBlock[] } } | null)?.payload;
        if (chosen && payload?.blocks?.length) {
          return { ...parsed.data, payload: { ...payload, blocks: [{ kind: "hook", lines: [chosen] }, ...payload.blocks.slice(1)] } } as typeof parsed.data;
        }
        return parsed.data;
      }
      throw new Error("scriptedAi has no canned output for this schema.");
    },
  };
}
