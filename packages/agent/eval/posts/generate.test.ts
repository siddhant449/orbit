import type { AiClient } from "@brandloop/ai";
import { APICallError } from "ai";
import { prisma } from "@brandloop/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { WriterBlock } from "../../src/writing/render";
import { EVAL_NOW, ProviderStopError, generateCase, turnSeed } from "./generate";
import { RESEARCH_FIXTURE } from "./research-fixture";
import { removePersona, seedPersona, type SeededPersona } from "./seed";
import { personaIdentity, type EvalCase, type Persona } from "./types";

const persona: Persona = {
  id: "unit-generate",
  identity: personaIdentity("unit-generate"),
  profile: { fullName: "Unit Tester", jobTitle: "Support lead", company: "Example Works", language: "en-US", timezone: "America/Chicago" },
  voice: "terse",
  memory: { "identity/about": "Runs a support team of six." },
  strategy: null,
  knowledge: [],
  style: null,
  material: "thin",
};
const aCase = (over: Partial<EvalCase> = {}): EvalCase => ({
  id: "unit-how-to-1", personaId: persona.id, kind: "how-to", request: "Write a post about why most onboarding checklists fail.",
  personalDetails: "allowed", research: false, expect: "post", subset: false, ...over,
});

const BLOCKS: WriterBlock[] = [
  { kind: "hook", lines: ["Most onboarding checklists fail in week two."] },
  { kind: "prose", lines: ["Nobody owns the list once the first week is over."] },
  { kind: "close", lines: ["Give the list one owner."] },
];
const writerOut = (payload: Record<string, unknown>) => ({
  summary: "A post.", findings: ["Kept it short."], recommendation: "Create it.", missingInput: [], confidence: "medium", parentAction: "create-document",
  payload: { title: "Checklists", postType: "how-to", facts: [], suggestions: [], clarifyingQuestion: null, ...payload },
});
const READY = writerOut({ readiness: "ready", blocks: BLOCKS, missingFacts: [] });
const ASK = writerOut({ readiness: "needs-user-input", blocks: [], missingFacts: ["Which year did you start managing people?", "What went wrong?"], clarifyingQuestion: "Which year did you start managing people?" });

type Call = { system: string; prompt: string; onUsage?: (u: { inputTokens?: number; outputTokens?: number }) => void };
const isReview = (c: Call) => c.system.includes("You check a LinkedIn post for claims");
/** A scripted model: the writer answers with `out` (or throws it); the claims reviewer finds nothing. Every call reports 100 tokens in and 20 out. */
const scripted = (out: unknown) => {
  const calls: Call[] = [];
  const ai = {
    json: async (opts: Call) => {
      calls.push(opts);
      opts.onUsage?.({ inputTokens: 100, outputTokens: 20 });
      if (isReview(opts)) return { claims: [] };
      if (out instanceof Error) throw out;
      return out;
    },
    text: async () => "",
  } as unknown as AiClient;
  return { ai, calls, writerCalls: () => calls.filter((c) => !isReview(c)) };
};

let seeded: SeededPersona;
beforeAll(async () => {
  seeded = await seedPersona(persona, { embedder: null, ai: scripted(READY).ai });
});
afterAll(async () => {
  await removePersona(persona);
  await prisma.$disconnect();
});

describe("generateCase", () => {
  it("returns the post the real writing path produced, with its time and the tokens it used", async () => {
    const { ai, calls } = scripted(READY);
    const rec = await generateCase({ ai, embedder: null }, seeded, persona, aCase(), 1);
    expect(rec).toMatchObject({ caseId: "unit-how-to-1", personaId: persona.id, kind: "how-to", sample: 1, status: "post", questions: [] });
    expect(rec.text).toBe("Most onboarding checklists fail in week two.\n\nNobody owns the list once the first week is over.\n\nGive the list one owner.");
    expect(rec.ms).toBeGreaterThanOrEqual(0);
    expect(rec.tokens).toEqual({ input: 100 * calls.length, output: 20 * calls.length });
    expect(rec.findings).toContain("Kept it short.");
  });

  it("reports a question, with what was asked, when the writer needs a fact", async () => {
    const rec = await generateCase({ ai: scripted(ASK).ai, embedder: null }, seeded, persona, aCase({ id: "unit-thin-1", kind: "thin", expect: "ask" }), 2);
    expect(rec.status).toBe("asked");
    expect(rec.sample).toBe(2);
    expect(rec.text).toBe("");
    expect(rec.questions).toEqual(["Which year did you start managing people?", "What went wrong?"]);
  });

  it("reports a failure, without throwing, when the writer's model errors", async () => {
    const rec = await generateCase({ ai: scripted(new Error("upstream exploded")).ai, embedder: null }, seeded, persona, aCase(), 1);
    expect(rec.status).toBe("failed");
    expect(rec.text).toBe("");
    expect(rec.findings.join(" ")).toMatch(/Failed/);
  });

  it("lets a quota or rejected-key error through, so the run can stop instead of recording 80 failures", async () => {
    const apiError = (statusCode: number, code: string) =>
      new APICallError({ message: "provider said no", url: "https://api.example.test/v1", requestBodyValues: {}, statusCode, responseBody: JSON.stringify({ error: { code, message: "provider said no" } }) });
    await expect(generateCase({ ai: scripted(apiError(429, "insufficient_quota")).ai, embedder: null }, seeded, persona, aCase(), 1)).rejects.toThrow(ProviderStopError);
    await expect(generateCase({ ai: scripted(apiError(401, "invalid_api_key")).ai, embedder: null }, seeded, persona, aCase(), 1)).rejects.toThrow(/key/i);
    // An ordinary rate limit is one failed post, not the end of the run.
    expect((await generateCase({ ai: scripted(apiError(429, "rate_limit_exceeded")).ai, embedder: null }, seeded, persona, aCase(), 1)).status).toBe("failed");
  });

  it("gives the writer the frozen research brief for a research case and no research otherwise", async () => {
    const plain = scripted(READY);
    await generateCase({ ai: plain.ai, embedder: null }, seeded, persona, aCase(), 1);
    expect(plain.writerCalls()[0]!.prompt).not.toContain("<research>");

    const timely = scripted(READY);
    await generateCase({ ai: timely.ai, embedder: null }, seeded, persona, aCase({ id: "unit-timely-1", kind: "timely", research: true, request: "Write a post reacting to this week's news." }), 1);
    const prompt = timely.writerCalls()[0]!.prompt;
    expect(prompt).toContain("<research>");
    expect(prompt).toContain(RESEARCH_FIXTURE.items[0]!.publisher);
  });

  it("passes the request and the personal-details choice to the writer", async () => {
    const m = scripted(READY);
    await generateCase({ ai: m.ai, embedder: null }, seeded, persona, aCase({ kind: "no-personal", personalDetails: "none" }), 1);
    const prompt = m.writerCalls()[0]!.prompt;
    expect(prompt).toContain("Write a post about why most onboarding checklists fail.");
    expect(prompt).toContain("personalDetails: none");
  });

  it("uses one fixed date for every case, so two runs see the same 'today'", () => {
    expect(EVAL_NOW.toISOString()).toBe("2026-12-01T09:00:00.000Z");
  });
});

describe("turnSeed", () => {
  it("is fixed for a post within a run and different in another run, so two runs do not share their template picks", () => {
    expect(turnSeed(3, "a-story-1", 1)).toBe(turnSeed(3, "a-story-1", 1));
    expect(turnSeed(3, "a-story-1", 1)).not.toBe(turnSeed(4, "a-story-1", 1));
    expect(turnSeed(3, "a-story-1", 1)).not.toBe(turnSeed(3, "a-story-1", 2));
  });
});
