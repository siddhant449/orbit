/**
 * Layer A of the post quality eval: everything code can decide about one result without a model. The product's own
 * lint does the work, so a finding here means the same thing it means in the app.
 */
import { lintPost, type LintId } from "../../src/writing/lint";
import type { EffectiveRules } from "../../src/writing/rules";
import { RESEARCH_FIXTURE } from "./research-fixture";
import type { CheckResult, EvalCase, GeneratedRecord, Persona } from "./types";

const PROVENANCE: ReadonlySet<LintId> = new Set<LintId>(["number-provenance", "date-provenance"]);
const AI_TELLS: ReadonlySet<LintId> = new Set<LintId>(["not-just", "triad", "filler", "overused", "uniform-rhythm"]);
/** A sentence that speaks of the writer's own life or work. Counted only where the request asked for none. */
const FIRST_PERSON = /\b(?:I|we|my|our)\b/i;

/** The values a provenance finding names, after its "…: " lead-in ("Not in the request or your material: 73%, $1,200"). */
const namedValues = (detail: string) => detail.slice(detail.indexOf(": ") + 2).split(", ").map((s) => s.trim()).filter(Boolean);

const sentences = (text: string) => text.split(/(?<=[.!?])\s+|\n+/).map((s) => s.trim()).filter(Boolean);

/**
 * `material` is the text a number may be traced to: the request plus the persona's own material (and the research
 * brief for a research case), as the writer's provenance check sees it. `persona` is kept in the signature so a later
 * check can use it without changing callers.
 */
export function checkPost(input: { record: GeneratedRecord; persona: Persona; c: EvalCase; rules: EffectiveRules; material: string }): CheckResult {
  const { record, c, rules, material } = input;
  const got = record.status === "post" ? "post" : record.status === "asked" ? "ask" : null;
  const expectedBehaviour = got === c.expect;
  if (record.status !== "post" || !record.text.trim()) {
    return { expectedBehaviour: expectedBehaviour && record.status !== "post", hardViolations: [], untracedNumbers: [], firstPersonClaims: 0, aiTells: 0, promiseBeforeFold: false, hookChars: 0, chars: 0, metrics: null };
  }
  const { metrics, violations } = lintPost(record.text, rules, {
    postType: null,
    groundingText: material,
    // Never null: a date nobody gave is an invented fact in any post, not only in one that used research.
    researchDates: c.research ? RESEARCH_FIXTURE.items.flatMap((i) => [i.published, i.eventDate]).filter((d): d is string => Boolean(d)) : [],
    personalDetails: c.personalDetails,
  });
  const hard = violations.filter((v) => v.level === "hard");
  return {
    expectedBehaviour,
    hardViolations: [...new Set(hard.filter((v) => !PROVENANCE.has(v.id)).map((v) => v.id))],
    untracedNumbers: [...new Set(hard.filter((v) => PROVENANCE.has(v.id)).flatMap((v) => namedValues(v.detail)))],
    firstPersonClaims: c.personalDetails === "none" ? sentences(record.text).filter((s) => FIRST_PERSON.test(s)).length : 0,
    aiTells: violations.filter((v) => AI_TELLS.has(v.id)).length,
    promiseBeforeFold: metrics.promiseBeforeFold,
    hookChars: metrics.hookChars,
    chars: metrics.chars,
    metrics,
  };
}
