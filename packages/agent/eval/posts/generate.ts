/**
 * Produces one result for one case through the product's own writing path (`delegateWritingRun`: grounding, template
 * pick, writer, polish, claims review), so the eval measures what a user would get, not a copy of the pipeline.
 */
import { classifyAiError, screenSourceText, type AiClient, type Embedder } from "@brandloop/ai";
import type { TurnContext } from "../../src/context";
import { BRIEF_CHARS, renderBrief } from "../../src/research/brief";
import { buildGrounding, provenanceText } from "../../src/specialists/grounding";
import type { EffectiveRules } from "../../src/writing/rules";
import { delegateWritingRun } from "../../src/tools/delegate";
import { RESEARCH_FIXTURE } from "./research-fixture";
import type { SeededPersona } from "./seed";
import type { EvalCase, GeneratedRecord, Persona } from "./types";

/** "Today" for every case: the day after the research fixture's window, so its items are last week's news in every run. */
export const EVAL_NOW = new Date("2026-12-01T09:00:00.000Z");
/** The time one turn is allowed in the product. */
const TURN_MS = 285_000;

/** The provider will refuse every further call (no quota left, or the key was rejected), so the run must stop. */
export class ProviderStopError extends Error {
  constructor(public readonly cause_: "quota" | "auth") {
    super(cause_ === "quota" ? "The OpenAI account has no quota left." : "OpenAI rejected the API key.");
    this.name = "ProviderStopError";
  }
}

type Meter = { input: number; output: number; stop: "quota" | "auth" | null };

/** The same client, counting the tokens of this one case and noticing an error that should stop the whole run. */
function observed(ai: AiClient, meter: Meter): AiClient {
  const count = (u: { inputTokens?: number | undefined; outputTokens?: number | undefined }) => {
    meter.input += u.inputTokens ?? 0;
    meter.output += u.outputTokens ?? 0;
  };
  const watch = async <T>(call: () => Promise<T>): Promise<T> => {
    try {
      return await call();
    } catch (err) {
      const cls = classifyAiError(err);
      if (cls === "quota" || cls === "auth") meter.stop = cls;
      throw err;
    }
  };
  return {
    json: (opts) => watch(() => ai.json({ ...opts, onUsage: (u) => (count(u), opts.onUsage?.(u)) })),
    text: (opts) => watch(() => ai.text({ ...opts, onUsage: (u) => (count(u), opts.onUsage?.(u)) })),
  };
}

/**
 * The chat id of one generated post, which is also the seed of its template pick. Fixed within a run, so a resumed run
 * picks as it did before; different between runs, as it is between two real chats, so the noise band between two
 * baseline runs includes the spread that template picks cause.
 */
export const turnSeed = (run: number, caseId: string, sample: number) => `evalposts:${run}:${caseId}:${sample}`;

export async function generateCase(
  deps: { ai: AiClient; embedder: Embedder | null },
  seeded: SeededPersona,
  persona: Persona,
  c: EvalCase,
  sample: 1 | 2,
  run = 0,
): Promise<GeneratedRecord> {
  const meter: Meter = { input: 0, output: 0, stop: null };
  const id = turnSeed(run, c.id, sample);
  const ctx: TurnContext = {
    profileId: seeded.profileId,
    userId: seeded.userId,
    // Also the seed of the template pick (see turnSeed).
    chatId: id,
    runId: `run:${id}`,
    requestMessageId: `msg:${id}`,
    userText: c.request,
    userTexts: [c.request],
    taskId: `task:${id}`,
    cleanSource: (text) => screenSourceText(text).text,
    ai: observed(deps.ai, meter),
    embedder: deps.embedder,
    selections: { knowledgeIds: [], writingStyleId: seeded.writingStyleId, webSearchEnabled: c.research, quickLinkKey: null, formatId: null },
    writer: null,
    handoffs: new Map(),
    documentRef: { current: null },
    documentContext: null,
    now: () => EVAL_NOW,
    research: { provider: null, brief: c.research ? RESEARCH_FIXTURE : null, calls: 0, required: false },
    deadline: new Date(Date.now() + TURN_MS),
  };
  const base = { caseId: c.id, personaId: persona.id, kind: c.kind, sample };
  const done = (rest: Pick<GeneratedRecord, "status" | "text" | "questions" | "findings">, started: number): GeneratedRecord => ({
    ...base,
    ...rest,
    ms: Date.now() - started,
    tokens: { input: meter.input, output: meter.output },
  });

  const started = Date.now();
  let result: Awaited<ReturnType<typeof delegateWritingRun>>;
  try {
    result = await delegateWritingRun(ctx, { request: c.request, personalDetails: c.personalDetails }, `call:${id}`, AbortSignal.timeout(TURN_MS));
  } catch (err) {
    if (meter.stop) throw new ProviderStopError(meter.stop);
    return done({ status: "failed", text: "", questions: [], findings: [`Failed: ${err instanceof Error ? err.name : "error"} while writing.`] }, started);
  }
  if (meter.stop) throw new ProviderStopError(meter.stop);
  if (typeof result === "string") return done({ status: "failed", text: "", questions: [], findings: [result] }, started);

  const { payload } = result;
  const findings = result.findings ?? [];
  if (payload.readiness === "ready" && payload.draft?.trim()) return done({ status: "post", text: payload.draft, questions: [], findings }, started);
  if (payload.readiness === "needs-user-input") {
    const questions = payload.missingFacts?.length ? payload.missingFacts : payload.clarifyingQuestion ? [payload.clarifyingQuestion] : [];
    return done({ status: "asked", text: "", questions, findings }, started);
  }
  return done({ status: "failed", text: "", questions: [], findings: ["Failed: the writer said the post was ready but returned no text.", ...findings] }, started);
}

/**
 * The rules in force for a case and the text its facts may be traced to (the request, the persona's own material and,
 * for a research case, the frozen brief), built the way the writing path builds them.
 */
export async function caseMaterial(seeded: SeededPersona, c: EvalCase, embedder: Embedder | null): Promise<{ rules: EffectiveRules; material: string }> {
  const grounding = await buildGrounding({
    profileId: seeded.profileId,
    request: c.request,
    knowledgeIds: [],
    writingStyleId: seeded.writingStyleId,
    embedder,
    turn: {},
    research: c.research ? renderBrief(RESEARCH_FIXTURE, BRIEF_CHARS.writer) : null,
  });
  if (c.research && RESEARCH_FIXTURE.items.length > 0) grounding.rules.hard.sourcesInPost = true;
  return { rules: grounding.rules, material: provenanceText(grounding, [c.request]) };
}

/** Wraps a client so a quota or rejected-key error is noticed even where the caller swallows it. */
export function watchProvider(ai: AiClient, state: { stop: "quota" | "auth" | null }): AiClient {
  const watch = async <T>(call: () => Promise<T>): Promise<T> => {
    try {
      return await call();
    } catch (err) {
      const cls = classifyAiError(err);
      if (cls === "quota" || cls === "auth") state.stop = cls;
      throw err;
    }
  };
  return { json: (opts) => watch(() => ai.json(opts)), text: (opts) => watch(() => ai.text(opts)) };
}
