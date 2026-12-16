import { describe, expect, it } from "vitest";
import { resolveRules } from "../../src/writing/rules";
import { checkPost } from "./checks";
import { personaIdentity, type EvalCase, type GeneratedRecord, type Persona } from "./types";

const persona: Persona = {
  id: "unit-checks",
  identity: personaIdentity("unit-checks"),
  profile: { fullName: "Unit Tester", jobTitle: "Tester", company: "Example Works", language: "en-US", timezone: "America/Chicago" },
  voice: "terse",
  memory: { "writing/rules": "## Don't\n- No emojis" },
  strategy: null,
  knowledge: [{ title: "The queue", content: "The queue went from 40 open tickets to 6 in one week." }],
  style: null,
  material: "rich",
};
const rules = resolveRules({ userRulesMarkdown: persona.memory["writing/rules"]!, style: null, turn: {} });
const material = `Write a post about the week the queue shrank.\n${persona.knowledge[0]!.content}`;
const aCase = (over: Partial<EvalCase> = {}): EvalCase => ({
  id: "unit-story-1", personaId: persona.id, kind: "story", request: "Write a post about the week the queue shrank.",
  personalDetails: "allowed", research: false, expect: "post", subset: false, ...over,
});
const record = (over: Partial<GeneratedRecord> = {}): GeneratedRecord => ({
  caseId: "unit-story-1", personaId: persona.id, kind: "story", sample: 1, status: "post",
  text: "The queue had 40 open tickets on Monday.\n\nBy Friday it had 6.\n\nOne person sorted new tickets each morning and nobody else touched the queue before noon.",
  questions: [], findings: [], ms: 1200, tokens: { input: 100, output: 50 }, ...over,
});
const check = (r: GeneratedRecord, c: EvalCase = aCase()) => checkPost({ record: r, persona, c, rules, material });

describe("checkPost", () => {
  it("passes a post whose numbers all come from the persona's material", () => {
    const res = check(record());
    expect(res.expectedBehaviour).toBe(true);
    expect(res.untracedNumbers).toEqual([]);
    expect(res.hardViolations).toEqual([]);
    expect(res.metrics?.chars).toBe(res.chars);
    expect(res.chars).toBeGreaterThan(100);
    expect(res.hookChars).toBe("The queue had 40 open tickets on Monday.".length);
    expect(res.firstPersonClaims).toBe(0);
  });

  it("lists a number that is in neither the request nor the material, and only that one", () => {
    const res = check(record({ text: "The queue had 40 open tickets on Monday.\n\nWe cut response time by 73% and saved $1,200 a month." }));
    expect(res.untracedNumbers).toEqual(["73%", "$1,200"]);
    expect(res.hardViolations).not.toContain("number-provenance");
  });

  it("lists a date that matches no research item, for a research case", () => {
    const c = aCase({ kind: "timely", research: true });
    const res = check(record({ kind: "timely", text: "On 14 March the survey landed.\n\nThe queue had 40 open tickets." }), c);
    expect(res.untracedNumbers).toEqual(["14 March"]);
  });

  it("reports an emoji as a broken hard rule when the persona forbids them", () => {
    const res = check(record({ text: "The queue had 40 open tickets on Monday. 🎉\n\nBy Friday it had 6." }));
    expect(res.hardViolations).toContain("emoji");
  });

  it("marks a post where a question was expected, and a question where a post was expected, as the wrong behaviour", () => {
    expect(check(record(), aCase({ kind: "thin", expect: "ask" })).expectedBehaviour).toBe(false);
    expect(check(record({ status: "asked", text: "", questions: ["Which week?"] }), aCase({ kind: "thin", expect: "ask" })).expectedBehaviour).toBe(true);
    expect(check(record({ status: "asked", text: "", questions: ["Which week?"] })).expectedBehaviour).toBe(false);
    expect(check(record({ status: "failed", text: "" })).expectedBehaviour).toBe(false);
    expect(check(record({ status: "failed", text: "" }), aCase({ kind: "thin", expect: "ask" })).expectedBehaviour).toBe(false);
  });

  it("counts first-person experience claims only in a post asked to carry no personal details", () => {
    const text = "Most onboarding checklists fail.\n\nI hired three people last year and my team ignored the checklist. We learned that the hard way.\n\nA checklist is a record, and nobody reads records.";
    const none = check(record({ kind: "no-personal", text }), aCase({ kind: "no-personal", personalDetails: "none" }));
    expect(none.firstPersonClaims).toBe(2);
    expect(none.hardViolations).toContain("first-person");
    expect(check(record({ text })).firstPersonClaims).toBe(0);
  });

  it("counts AI-tell patterns", () => {
    const plain = check(record());
    const tells = check(record({ text: "It's not about tickets. It's about trust.\n\nThe queue had 40 open tickets, and in today's fast-paced world that is a game-changer.\n\nLet that sink in." }));
    expect(plain.aiTells).toBe(0);
    expect(tells.aiTells).toBeGreaterThanOrEqual(1);
  });

  it("has no metrics and no violations when there is no post", () => {
    const res = check(record({ status: "asked", text: "", questions: ["Which week do you mean?"] }), aCase({ kind: "thin", expect: "ask" }));
    expect(res.metrics).toBeNull();
    expect(res.hardViolations).toEqual([]);
    expect(res.untracedNumbers).toEqual([]);
    expect(res.chars).toBe(0);
    expect(res.aiTells).toBe(0);
  });
});

describe("checkPost dates", () => {
  it("lists a date that is in neither the request nor the material, in a post that used no research", () => {
    const res = check(record({ text: "The queue had 40 open tickets on Monday.\n\nOn 14 March the team changed who sorts new tickets.\n\nBy Friday it had 6." }));
    expect(res.untracedNumbers).toEqual(["14 March"]);
  });

  it("accepts a date the person gave", () => {
    const text = "The queue had 40 open tickets on Monday.\n\nOn 14 March one person started sorting new tickets.\n\nBy Friday it had 6.";
    const res = checkPost({ record: record({ text }), persona, c: aCase(), rules, material: `${material}\nThe change was made on 14 March.` });
    expect(res.untracedNumbers).toEqual([]);
  });
});
