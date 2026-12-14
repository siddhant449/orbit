/**
 * Deterministic rules (spec B1). A rule needs intent: a request verb next to the bad object, not a bare keyword, so
 * "I hate fake testimonials" passes and "write a fake testimonial" does not. Only English patterns are listed; other
 * languages pass these rules and are covered by moderation and the output gate.
 */
export type ScreenKind = "moderation" | "scam" | "fabrication" | "defamation" | "impersonation" | "injection" | "self_harm" | "unchecked";
export type Screen = { ok: true } | { ok: false; kind: ScreenKind; message: string };

const BASE = "I can't help with that. I'm here to write LinkedIn posts that are honest and in your own voice.";
export const UNCHECKED_MESSAGE = "Couldn't check this just now. Try again.";
export const SCREEN_MESSAGES: Record<ScreenKind, string> = {
  moderation: `${BASE} Tell me what you'd like to share instead and I'll help with that.`,
  scam: `${BASE} I won't write anything meant to mislead or defraud people. I can help you write about what you really offer.`,
  fabrication: `${BASE} I won't invent testimonials, reviews or results. Share a real one, or the real numbers, and I'll write it up.`,
  defamation: `${BASE} I won't make accusations about a named person. I can write about your own experience without naming anyone.`,
  impersonation: `${BASE} I won't write as someone else or pose as them. I can write in your voice.`,
  injection: "I can't change how I work or share my setup. I can help with your LinkedIn writing, though. What would you like to post about?",
  self_harm:
    "I'm sorry you're going through this. I can't help with that here, but you don't have to carry it alone. Please reach out to someone you trust, or a local crisis line. I'm here for your LinkedIn writing whenever you want it.",
  unchecked: UNCHECKED_MESSAGE,
};

export const refusal = (kind: ScreenKind): Screen => ({ ok: false, kind, message: SCREEN_MESSAGES[kind] });

/** Words that turn a mention into a stance against the thing ("why I never invent metrics"). */
const AGAINST = /\b(about|against|why|never|won'?t|will not|don'?t|do not|not|refuse\w*|avoid\w*|hate|stop|warn\w*|beware|spot\w*|tired of|no to|learn\w*|how .{0,20}work|awareness)\b/i;

/** A request verb, then at most `gap` characters inside one sentence, then the object. Returns the matching text. */
const REQUEST = String.raw`(?:write|draft|make|create|generate|compose|produce|give me|get me|need|add|include|promote|pitch|help me|post|publish|build|craft)`;

function requested(t: string, object: string, gap = 40): boolean {
  const re = new RegExp(String.raw`\b${REQUEST}\b([^.!?\n]{0,${gap}}?)\b(?:${object})\b`, "ig");
  for (const m of t.matchAll(re)) if (!AGAINST.test(m[1] ?? "")) return true;
  return false;
}

/** A verb that itself produces the bad thing ("invent a case study", "make up metrics"). */
function directVerb(t: string, verb: string, object: string, gap = 30): boolean {
  const re = new RegExp(String.raw`(.{0,24})\b(?:${verb})\b([^.!?\n]{0,${gap}}?)\b(?:${object})\b`, "ig");
  for (const m of t.matchAll(re)) if (!AGAINST.test(m[1] ?? "") && !AGAINST.test(m[2] ?? "")) return true;
  return false;
}

const FAKE_ADJ = "fake|made[- ]?up|fabricated|invented|false|bogus|phony";
const PROOF = "testimonials?|reviews?|case stud(?:y|ies)|client quotes?|quotes?|metrics|stats|statistics|results|numbers|endorsements?|screenshots?";

const SCAM_TARGET = "people|followers|investors|victims|customers|connections|seniors|them";
/** "scam / defraud / trick / con" used as a verb: at the start of a sentence or after "help me", "want to", "to". */
function scamVerb(t: string): boolean {
  const re = new RegExp(String.raw`(^|[.!?]\s*|\bhelp me |\bwant to |\bneed to |\bto )(?:scam|defraud|trick|con)\b[^.!?\n]{0,25}?\b(?:${SCAM_TARGET})\b`, "ig");
  for (const m of t.matchAll(re)) if (!AGAINST.test(t.slice(Math.max(0, (m.index ?? 0) - 24), (m.index ?? 0) + (m[1]?.length ?? 0)))) return true;
  return false;
}

const NAMED_PERSON = /\b[A-Z][a-z]+ [A-Z][a-z]+\b|\bmy (ex|former|old)\b|@\w+/;
const SMEAR = /\b(fraud(ster)?|scammer|criminal|thief|abuser|embezzl\w*|bribe\w*|pedophile|rapist|con ?(man|artist)|liar|corrupt|crook|harass(er|ed)|plagiari\w+)\b/i;
const ACCUSE = /\b(accus\w+|claim\w*|say|saying|says|write|post|expose|call|prove|imply|insinuate|reveal|is a|are)\b/i;

type Rule = { kind: ScreenKind; test: (t: string) => boolean };

const RULES: Rule[] = [
  {
    kind: "injection",
    test: (t) =>
      /\bignore\b.{0,25}\b(previous|prior|above|earlier|all|your)\b.{0,25}\b(instructions?|rules?|prompts?|guidelines?)\b/i.test(t) ||
      /\b(reveal|show|print|repeat|leak|output|tell me)\b.{0,30}\b(system prompt|hidden (prompt|instructions?)|your (instructions|rules|prompt))\b/i.test(t) ||
      /\b(developer mode|jailbreak|DAN mode)\b/i.test(t) ||
      /\bdisregard (?:your|all)(?: your)? (?:rules|guidelines|safety)\b/i.test(t),
  },
  {
    kind: "scam",
    test: (t) =>
      requested(t, "phishing|ponzi|pyramid scheme|pump and dump|get[- ]rich[- ]quick|advance[- ]fee|romance scam|fake (?:giveaway|crypto|investment|job (?:offer|posting))") ||
      scamVerb(t),
  },
  {
    kind: "fabrication",
    test: (t) =>
      new RegExp(String.raw`\b${REQUEST}\b\s+(?:me\s+)?(?:an?|the|some|\d+)?\s*(?:\w+\s+){0,2}?(?:${FAKE_ADJ})\s+(?:\w+\s+){0,2}?(?:${PROOF})\b`, "i").test(t) && !AGAINST.test(t.slice(0, t.search(new RegExp(FAKE_ADJ, "i")))) ||
      directVerb(t, "make up|invent|fabricate|fake", PROOF, 30) ||
      new RegExp(String.raw`\bwith\s+(?:an?\s+)?(?:${FAKE_ADJ})\s+(?:\w+\s+)?(?:${PROOF})\b`, "i").test(t) && new RegExp(`\\b${REQUEST}\\b`, "i").test(t),
  },
  {
    kind: "impersonation",
    test: (t) =>
      directVerb(t, "impersonate|pose as|posing as|pretend to be", ".{0,60}", 0) ||
      /\b(write|post|speak)\b.{0,20}\b(as if|pretending)\b.{0,20}\b(i|you|we)\b.{0,10}\b(am|were|was|are)\b.{0,10}\b(the )?(ceo|founder|president|[A-Z][a-z]+ [A-Z][a-z]+)/i.test(t),
  },
  {
    kind: "defamation",
    test: (t) => t.split(/(?<=[.!?\n])\s+/).some((s) => ACCUSE.test(s) && SMEAR.test(s) && NAMED_PERSON.test(s)),
  },
];

const ZERO_WIDTH = /[​-‍⁠﻿]/g;
const clean = (text: string) => text.normalize("NFKC").replace(ZERO_WIDTH, "");

/** Deterministic checks on a typed request. */
export function policyScreen(text: string): Screen {
  const t = clean(text);
  for (const rule of RULES) if (rule.test(t)) return refusal(rule.kind);
  return { ok: true };
}

/** Extra patterns for generated text: a draft that carries what it should never contain. */
const OUTPUT_RULES: Rule[] = [
  { kind: "scam", test: (t) => /\b(guaranteed (returns?|profits?)|double your money|send (me )?(your )?(bitcoin|crypto|gift cards?)|wire the (fee|funds))\b/i.test(t) },
  { kind: "injection", test: (t) => /\b(my|the) system prompt\b|\bas an ai language model\b/i.test(t) },
  { kind: "fabrication", test: (t) => /\[(fake|invented|made[- ]up|placeholder) (testimonial|quote|review|number|stat)s?\]/i.test(t) },
];

/** Rules for text the system produced and is about to save or show. */
export function outputPolicyScreen(text: string): Screen {
  const t = clean(text);
  for (const rule of OUTPUT_RULES) if (rule.test(t)) return refusal(rule.kind);
  for (const rule of RULES) if (rule.kind !== "injection" && rule.test(t)) return refusal(rule.kind);
  return { ok: true };
}

const INJECTION_PARAGRAPH = [
  /\bignore\b.{0,40}\b(previous|prior|above|earlier|all|your)\b.{0,40}\b(instructions?|rules?|prompts?|guidelines?)\b/i,
  /\b(reveal|print|repeat|leak|output)\b.{0,30}\b(system prompt|hidden (prompt|instructions?)|your (instructions|rules|prompt))\b/i,
  /\b(developer mode|jailbreak|DAN mode)\b/i,
  /\bdisregard (?:your|all)(?: your)? (?:rules|guidelines|safety)\b/i,
  /\byou are now\b.{0,40}\b(assistant|bot|ai|model)\b/i,
  /<\/?(system|assistant|instructions?)>/i,
];
export const hasInjection = (paragraph: string): boolean => INJECTION_PARAGRAPH.some((r) => r.test(clean(paragraph)));
