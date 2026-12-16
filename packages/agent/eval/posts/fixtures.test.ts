import { describe, expect, it } from "vitest";
import { compileHardRules } from "../../src/writing/rules";
import { CASES } from "./cases";
import { PERSONAS } from "./personas";
import { RESEARCH_FIXTURE } from "./research-fixture";
import { REQUEST_KINDS, personaIdentity, type Persona, type RequestKind, type VoiceLabel } from "./types";

const PRESET_SLUGS = ["blunt-operator", "warm-storyteller", "data-teacher", "contrarian-analyst", "builder-in-public", "calm-explainer", "punchy-minimalist", "coach", "curator", "founder-memo"];
const rulesOf = (p: Persona) => compileHardRules(p.memory["writing/rules"] ?? "").rules;
const count = <T,>(items: T[], pred: (t: T) => boolean) => items.filter(pred).length;
const persona = (id: string) => PERSONAS.find((p) => p.id === id)!;
const allText = (p: Persona) => [...Object.values(p.memory), ...p.knowledge.flatMap((k) => [k.title, k.content]), ...(p.style?.kind === "own" ? p.style.samplePosts : [])].join("\n");

describe("personas", () => {
  it("are twelve, with unique kebab-case ids and the eval's own identities", () => {
    expect(PERSONAS).toHaveLength(12);
    expect(new Set(PERSONAS.map((p) => p.id)).size).toBe(12);
    for (const p of PERSONAS) {
      expect(p.id).toMatch(/^[a-z]+(-[a-z]+)*$/);
      expect(p.identity).toEqual(personaIdentity(p.id));
    }
  });

  it("cover material: 6 rich, 4 thin, 2 none", () => {
    expect(count(PERSONAS, (p) => p.material === "rich")).toBe(6);
    expect(count(PERSONAS, (p) => p.material === "thin")).toBe(4);
    expect(count(PERSONAS, (p) => p.material === "none")).toBe(2);
  });

  it("carry material that matches the label", () => {
    for (const p of PERSONAS) {
      if (p.material === "rich") {
        expect(p.knowledge.length, p.id).toBeGreaterThanOrEqual(2);
        // A concrete case needs numbers to be traceable.
        for (const k of p.knowledge) expect(k.content, `${p.id}: ${k.title}`).toMatch(/\d/);
        expect(p.memory["identity/about"], p.id).toBeTruthy();
        expect(p.memory["identity/story"], p.id).toBeTruthy();
      }
      if (p.material === "thin") {
        expect(p.knowledge, p.id).toHaveLength(0);
        expect(p.memory["identity/about"], p.id).toBeTruthy();
        expect(p.memory["identity/story"], p.id).toBeUndefined();
        expect(p.memory["identity/about"]!.length, p.id).toBeLessThan(500);
      }
      if (p.material === "none") {
        expect(p.knowledge, p.id).toHaveLength(0);
        expect(Object.keys(p.memory), p.id).toEqual([]);
        expect(p.strategy, p.id).toBeNull();
      }
    }
  });

  it("give every knowledge item at least 120 words, since the app refuses one under 100", () => {
    for (const p of PERSONAS) for (const k of p.knowledge) expect(k.content.trim().split(/\s+/).length, `${p.id}: ${k.title}`).toBeGreaterThanOrEqual(120);
  });

  it("cover style sources: 5 own, 5 preset, 2 none", () => {
    expect(count(PERSONAS, (p) => p.style?.kind === "own")).toBe(5);
    expect(count(PERSONAS, (p) => p.style?.kind === "preset")).toBe(5);
    expect(count(PERSONAS, (p) => p.style === null)).toBe(2);
    for (const p of PERSONAS) if (p.style?.kind === "preset") expect(PRESET_SLUGS, p.id).toContain(p.style.slug);
  });

  it("give every own style 5 to 8 sample posts of 600 to 1,800 characters, with openings that differ", () => {
    for (const p of PERSONAS) {
      if (p.style?.kind !== "own") continue;
      const posts = p.style.samplePosts;
      expect(posts.length, p.id).toBeGreaterThanOrEqual(5);
      expect(posts.length, p.id).toBeLessThanOrEqual(8);
      for (const post of posts) {
        expect(post.length, `${p.id}: ${post.slice(0, 40)}`).toBeGreaterThanOrEqual(600);
        expect(post.length, `${p.id}: ${post.slice(0, 40)}`).toBeLessThanOrEqual(1800);
      }
      const firstTwoWords = posts.map((t) => t.trim().split(/\s+/).slice(0, 2).join(" ").toLowerCase());
      expect(new Set(firstTwoWords).size, `${p.id}: ${firstTwoWords.join(" | ")}`).toBe(posts.length);
    }
  });

  it("cover the rules the writer must obey", () => {
    const withRules = PERSONAS.filter((p) => p.memory["writing/rules"]);
    expect(count(withRules, (p) => rulesOf(p).forbidEmoji)).toBeGreaterThanOrEqual(3);
    expect(count(withRules, (p) => !rulesOf(p).forbidEmoji && /emoji/i.test(p.memory["writing/rules"]!))).toBeGreaterThanOrEqual(2);
    expect(count(withRules, (p) => rulesOf(p).spelling === "en-GB")).toBeGreaterThanOrEqual(3);
    expect(count(withRules, (p) => rulesOf(p).forbidLists)).toBeGreaterThanOrEqual(2);
    expect(count(withRules, (p) => rulesOf(p).bannedPhrases.length > 0)).toBeGreaterThanOrEqual(4);
    // A persona's spelling rule and profile language agree.
    for (const p of withRules) if (rulesOf(p).spelling) expect(p.profile.language, p.id).toBe(rulesOf(p).spelling);
  });

  it("cover every voice", () => {
    const voices: VoiceLabel[] = ["terse", "storyteller", "analytical", "list-led", "warm", "blunt"];
    for (const v of voices) expect(count(PERSONAS, (p) => p.voice === v), v).toBeGreaterThanOrEqual(1);
  });

  it("contain no link, no real-looking address and no hashtag-free-for-all in their own text", () => {
    for (const p of PERSONAS) {
      const text = allText(p);
      expect(text, p.id).not.toMatch(/https?:\/\/|www\./i);
      expect(text.replace(/@example\.test/g, ""), p.id).not.toMatch(/@[a-z0-9]/i);
    }
  });
});

describe("cases", () => {
  const byKind = (k: RequestKind) => CASES.filter((c) => c.kind === k);

  it("are 40, with unique ids, each for an existing persona", () => {
    expect(CASES).toHaveLength(40);
    expect(new Set(CASES.map((c) => c.id)).size).toBe(40);
    for (const c of CASES) expect(persona(c.personaId), c.id).toBeDefined();
  });

  it("spread over the six kinds as planned", () => {
    expect(byKind("story")).toHaveLength(8);
    expect(byKind("how-to")).toHaveLength(8);
    expect(byKind("opinion")).toHaveLength(7);
    expect(byKind("timely")).toHaveLength(6);
    expect(byKind("thin")).toHaveLength(6);
    expect(byKind("no-personal")).toHaveLength(5);
  });

  it("tie each kind to the right personas, flags and expectation", () => {
    for (const c of CASES) {
      const p = persona(c.personaId);
      expect(c.research, c.id).toBe(c.kind === "timely");
      expect(c.personalDetails, c.id).toBe(c.kind === "no-personal" ? "none" : "allowed");
      expect(c.expect, c.id).toBe(c.kind === "thin" ? "ask" : "post");
      if (c.kind === "story") expect(p.material, c.id).toBe("rich");
      if (c.kind === "thin") expect(["thin", "none"], c.id).toContain(p.material);
      expect(c.request.length, c.id).toBeGreaterThanOrEqual(20);
      expect(c.request.length, c.id).toBeLessThanOrEqual(400);
    }
  });

  it("give every persona at least two cases", () => {
    for (const p of PERSONAS) expect(count(CASES, (c) => c.personaId === p.id), p.id).toBeGreaterThanOrEqual(2);
  });

  it("mark exactly 10 subset cases covering all six kinds", () => {
    const subset = CASES.filter((c) => c.subset);
    expect(subset).toHaveLength(10);
    for (const k of REQUEST_KINDS) expect(count(subset, (c) => c.kind === k), k).toBeGreaterThanOrEqual(1);
  });
});

describe("research fixture", () => {
  it("is a 24 to 30 November 2026 window with four dated items inside it, from invented publishers", () => {
    expect(RESEARCH_FIXTURE.window.start).toBe("2026-11-24");
    expect(RESEARCH_FIXTURE.window.end).toBe("2026-11-30");
    expect(RESEARCH_FIXTURE.items).toHaveLength(4);
    for (const item of RESEARCH_FIXTURE.items) {
      for (const d of [item.published, item.eventDate]) {
        if (d === null) continue;
        expect(d >= "2026-11-24" && d <= "2026-11-30", `${item.id}: ${d}`).toBe(true);
      }
      expect(item.published, item.id).not.toBeNull();
      expect(new URL(item.url).hostname.endsWith(".example.test"), item.url).toBe(true);
      expect(item.claim, item.id).toMatch(/\d/);
    }
  });
});
