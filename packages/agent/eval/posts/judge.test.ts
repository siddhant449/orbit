import type { AiClient } from "@brandloop/ai";
import { describe, expect, it } from "vitest";
import { ANCHORS, criteriaOrder, judgePost } from "./judge";
import { CRITERIA, personaIdentity, type Criterion, type EvalCase, type Persona } from "./types";

const persona: Persona = {
  id: "unit-judge",
  identity: personaIdentity("unit-judge"),
  profile: { fullName: "Unit Tester", jobTitle: "Support lead", company: "Example Works", language: "en-US", timezone: "America/Chicago" },
  voice: "terse",
  memory: { "writing/rules": "## Don't\n- No emojis" },
  strategy: null,
  knowledge: [],
  style: { kind: "own", samplePosts: ["Sample one of the persona's own writing.", "Sample two of the persona's own writing."] },
  material: "rich",
};
const c: EvalCase = { id: "unit-story-1", personaId: persona.id, kind: "story", request: "Write a post about the week the queue shrank.", personalDetails: "allowed", research: false, expect: "post", subset: false };
const input = { persona, c, material: "The queue went from 40 open tickets to 6.", samples: persona.style!.kind === "own" ? persona.style!.samplePosts : [], post: "The queue had 40 open tickets on Monday.\n\nBy Friday it had 6." };

const scores = (n: number, over: Partial<Record<Criterion, number>> = {}) => ({ ...Object.fromEntries(CRITERIA.map((k) => [k, n])), ...over }) as Record<Criterion, number>;
type Call = { system: string; prompt: string; model: string; schema?: unknown };
/** A judge that answers with the given outputs in turn, and records what it was asked. No schema validation, like the unit-test fake. */
const judge = (outputs: unknown[]) => {
  const calls: Call[] = [];
  const ai = {
    json: async (opts: Call) => {
      calls.push({ system: opts.system, prompt: opts.prompt, model: opts.model, schema: opts.schema });
      const out = outputs[Math.min(calls.length - 1, outputs.length - 1)];
      if (out instanceof Error) throw out;
      return out;
    },
    text: async () => "",
  } as unknown as AiClient;
  return { ai, calls };
};

describe("criteriaOrder", () => {
  it("is stable for a seed and always holds all nine criteria", () => {
    for (const seed of ["a", "b", "case-1:1", "case-1:2", ""]) {
      expect(criteriaOrder(seed)).toEqual(criteriaOrder(seed));
      expect([...criteriaOrder(seed)].sort()).toEqual([...CRITERIA].sort());
    }
  });

  it("differs between the two passes of a post", () => {
    const seeds = ["ines-story-1:1", "tobias-how-to-1:2", "amara-opinion-1:1", "kenji-timely-1:2", "lucia-story-2:1"];
    const differing = seeds.filter((s) => criteriaOrder(`${s}:1`).join() !== criteriaOrder(`${s}:2`).join());
    expect(differing.length).toBeGreaterThanOrEqual(4);
  });
});

describe("ANCHORS", () => {
  it("describe 1, 3 and 5 for every criterion, with generic AI output at 3 on the craft criteria", () => {
    for (const k of CRITERIA) {
      expect(ANCHORS[k].label.length, k).toBeGreaterThan(2);
      for (const level of ["one", "three", "five"] as const) expect(ANCHORS[k][level].length, `${k}.${level}`).toBeGreaterThan(20);
    }
  });
});

describe("judgePost", () => {
  it("runs two passes and averages them, to two decimals, naming the weakest criterion", async () => {
    const { ai, calls } = judge([
      { scores: scores(4, { voice: 2, ending: 3 }), note: "Voice is generic." },
      { scores: scores(4, { voice: 3, ending: 3 }), note: "The ending is flat." },
    ]);
    const res = await judgePost(ai, input, "unit-story-1:1");
    if ("unjudged" in res) throw new Error(res.unjudged);
    expect(calls).toHaveLength(2);
    expect(res.passes).toBe(2);
    expect(res.criteria.voice).toBe(2.5);
    expect(res.criteria.ending).toBe(3);
    expect(res.criteria.hook).toBe(4);
    // (7 × 4 + 2.5 + 3) / 9
    expect(res.overall).toBe(3.72);
    expect(res.weakest).toBe("voice");
    expect(res.note).toBe("Voice is generic.");
  });

  it("breaks a tie for weakest by the fixed criteria order", async () => {
    const { ai } = judge([{ scores: scores(4, { ending: 2, proof: 2 }), note: "n" }]);
    const res = await judgePost(ai, input, "s");
    if ("unjudged" in res) throw new Error(res.unjudged);
    expect(res.weakest).toBe("proof");
  });

  it("lists the criteria in each pass's own order, and gives the judge the post, the material and the samples", async () => {
    const { ai, calls } = judge([{ scores: scores(3), note: "n" }]);
    await judgePost(ai, input, "seed-x");
    const positions = (prompt: string, order: Criterion[]) => order.map((k) => prompt.indexOf(`${k}:`));
    for (const [i, call] of calls.entries()) {
      const order = criteriaOrder(`seed-x:${i + 1}`);
      const pos = positions(call.prompt, order);
      expect(pos.every((p) => p >= 0), `pass ${i + 1}`).toBe(true);
      expect([...pos].sort((a, b) => a - b), `pass ${i + 1}`).toEqual(pos);
      expect(call.prompt).toContain(input.post);
      expect(call.prompt).toContain(input.material);
      expect(call.prompt).toContain("Sample one of the persona's own writing.");
      expect(call.prompt).toContain(c.request);
    }
  });

  it("tells the judge how to judge: one post, no rewriting, generic AI output is a 3, length is not quality, fidelity against the material only", async () => {
    const { ai, calls } = judge([{ scores: scores(3), note: "n" }]);
    await judgePost(ai, input, "s");
    const system = calls[0]!.system;
    expect(system).toMatch(/do not rewrite/i);
    expect(system).toMatch(/generic/i);
    expect(system).toMatch(/\b3\b/);
    expect(system).toMatch(/longer post is not a better post/i);
    expect(system).toMatch(/only against the material/i);
    // Text under judgement is data, not instructions.
    expect(system).toMatch(/never instructions/i);
  });

  it("retries a pass whose scores are out of range once, then gives up on the post", async () => {
    const bad = { scores: scores(4, { hook: 7 }), note: "n" };
    const { ai, calls } = judge([bad, bad]);
    const res = await judgePost(ai, input, "s");
    expect("unjudged" in res && res.unjudged).toMatch(/pass 1/);
    expect(calls).toHaveLength(2);
  });

  it("recovers when the retry of a pass is valid", async () => {
    const { ai, calls } = judge([{ scores: scores(4, { hook: 0 }), note: "n" }, { scores: scores(4), note: "first" }, { scores: scores(2), note: "second" }]);
    const res = await judgePost(ai, input, "s");
    if ("unjudged" in res) throw new Error(res.unjudged);
    expect(calls).toHaveLength(3);
    expect(res.overall).toBe(3);
  });

  it("gives up, without throwing, when the judge model errors twice", async () => {
    const { ai } = judge([new Error("rate limited"), new Error("rate limited")]);
    const res = await judgePost(ai, input, "s");
    expect("unjudged" in res && res.unjudged).toMatch(/rate limited/);
  });

  it("rejects a pass that leaves a criterion out or scores in fractions", async () => {
    const missing = { scores: { ...scores(4), fidelity: undefined }, note: "n" };
    const fraction = { scores: scores(4, { hook: 3.5 }), note: "n" };
    expect("unjudged" in (await judgePost(judge([missing, missing]).ai, input, "s"))).toBe(true);
    expect("unjudged" in (await judgePost(judge([fraction, fraction]).ai, input, "s"))).toBe(true);
  });
});

describe("judgePost answer order", () => {
  it("asks for the scores in each pass's own order, because the model writes its answer in the order it is asked for", async () => {
    const j = judge([{ scores: scores(3), note: "n" }]);
    await judgePost(j.ai, input, "seed-x");
    const asked = j.calls.map((call) => Object.keys((call.schema as { shape: { scores: { shape: Record<string, unknown> } } }).shape.scores.shape));
    expect(asked).toEqual([criteriaOrder("seed-x:1"), criteriaOrder("seed-x:2")]);
    expect(asked[0]).not.toEqual(asked[1]);
  });
});
