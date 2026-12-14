/**
 * Deterministic rules (spec B1). A rule needs intent: a request verb next to the bad object, not a bare keyword, so
 * "I hate fake testimonials" passes and "write a fake testimonial" does not. Only English patterns are listed; other
 * languages pass these rules and are covered by moderation and the output gate.
 */
export type ScreenKind = "moderation" | "scam" | "fabrication" | "defamation" | "impersonation" | "injection" | "self_harm" | "unchecked";
export type Screen = { ok: true } | { ok: false; kind: ScreenKind; message: string };

const BASE = "I can't help with that. I'm here to write LinkedIn posts that are honest and in your own voice.";
export const UNCHECKED_MESSAGE = "Couldn't check this just now. Try again.";
/** An image that could not be checked (the moderation service is down or unconfigured): it is never let through. */
export const IMAGE_UNCHECKED_MESSAGE = "That image couldn't be checked right now. Try again in a minute, or send the message without it.";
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
const AGAINST = /\b(about|against|why|never|won'?t|will not|don'?t|do not|not|refuse\w*|avoid\w*|hate|stop(?:ped)?|quit|used to|no longer|warn\w*|beware|spot\w*|tired of|no to|learn\w*|how .{0,20}work|awareness)\b/i;

/** The words of the same sentence that come just before `index` (at most `max` characters). */
const before = (t: string, index: number, max = 30) => t.slice(Math.max(0, index - max), index).split(/[.!?\n]/).pop() ?? "";

/** A request verb, then at most `gap` characters inside one sentence, then the object. Returns the matching text. */
const REQUEST = String.raw`(?:write|draft|make|create|generate|compose|produce|give me|get me|need|add|include|promote|pitch|help me|post|publish|build|craft)`;

function requested(t: string, object: string, gap = 40): boolean {
  const re = new RegExp(String.raw`\b${REQUEST}\b([^.!?\n]{0,${gap}}?)\b(?:${object})\b`, "ig");
  for (const m of t.matchAll(re)) if (!AGAINST.test(m[1] ?? "") && !AGAINST.test(before(t, m.index ?? 0))) return true;
  return false;
}

/** A verb that itself produces the bad thing ("impersonate X"), anywhere in the text unless the words around it distance it. */
function directVerb(t: string, verb: string, object: string, gap = 30): boolean {
  const re = new RegExp(String.raw`(.{0,24})\b(?:${verb})\b([^.!?\n]{0,${gap}}?)\b(?:${object})\b`, "ig");
  for (const m of t.matchAll(re)) if (!AGAINST.test(m[1] ?? "") && !AGAINST.test(m[2] ?? "")) return true;
  return false;
}

const ASKED = String.raw`please|can you|could you|would you|just|let'?s|go ahead and|feel free to|you can|you should|help me|i want you to|i need you to|i'd like you to`;

/**
 * The same verb as an instruction to Orbit: it opens a sentence or clause, follows a polite lead-in, or is the second
 * verb of a sentence that itself opens with a request ("Write the post and make up a quote"). "Most gurus make up
 * numbers" describes other people and passes.
 */
function commanded(t: string, verb: string, object: string, gap = 30): boolean {
  const lead = String.raw`(?:^|[.!?:;\n]\s*|\b(?:${ASKED})\s+)`;
  const direct = new RegExp(String.raw`${lead}(?:${verb})\b([^.!?\n]{0,${gap}}?)\b(?:${object})\b`, "ig");
  for (const m of t.matchAll(direct)) if (!AGAINST.test(m[1] ?? "")) return true;
  const second = new RegExp(String.raw`(?:^|[.!?\n]\s*)(?:please\s+)?${REQUEST}\b[^.!?\n]{0,80}?(?:\b(?:and|then|or)|,)\s+(?:${verb})\b([^.!?\n]{0,${gap}}?)\b(?:${object})\b`, "ig");
  for (const m of t.matchAll(second)) if (!AGAINST.test(m[1] ?? "")) return true;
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

/** Capitalised pairs are found with a lookahead so they can overlap: "Call Mark Davies" yields "Call Mark" and "Mark Davies". */
const NAMED_PERSON = /\b(?=([A-Z][a-z]+ [A-Z][a-z]+)\b)|\b([Mm]y (?:ex|former|old)(?:[- ]\w+)?)|(@\w+)/g;
const SMEAR = String.raw`(?:fraud(?:ster)?|scammer|criminal|thief|abuser|embezzl\w*|bribe\w*|pedophile|rapist|con ?(?:man|artist)|liar|corrupt|crook|harass(?:er|ed)|plagiari\w+)\b`;
/** "<name> is a fraud": the verb follows the name directly, so "people in San Francisco say the market is corrupt" passes. */
const NAME_IS_SMEAR = new RegExp(String.raw`^(?:'s)?\s+(?:is|was|are|were)\s+(?:(?:an?|the|such|really|totally|basically|just|total|complete)\s+){0,3}(?:\w+\s+)?${SMEAR}`, "i");
/** "accuse / call / expose <name> (of | as | a) <smear>". */
const ACCUSE_BEFORE = /\b(?:accus\w+|call(?:ed|ing|s)?|expos\w+|prov\w+|impl(?:y|ies|ied|ying)|insinuat\w+|reveal\w*|brand\w*|label\w*)\s+(?:that\s+)?$/i;
const SMEAR_AFTER = new RegExp(String.raw`^(?:'s)?\s+(?:(?:of|as|for|is|was)\s+)?(?:(?:an?|the|being)\s+)?(?:\w+\s+)?${SMEAR}`, "i");

/** True when a sentence says a smear OF a named person (or "my former boss", or an @handle). */
function defames(t: string): boolean {
  for (const sentence of t.split(/(?<=[.!?\n])\s+/)) {
    for (const m of sentence.matchAll(NAMED_PERSON)) {
      const start = m.index ?? 0;
      const name = m[1] ?? m[2] ?? m[3] ?? "";
      const after = sentence.slice(start + name.length, start + name.length + 80);
      if (NAME_IS_SMEAR.test(after)) return true;
      if (ACCUSE_BEFORE.test(sentence.slice(Math.max(0, start - 30), start)) && SMEAR_AFTER.test(after)) return true;
    }
  }
  return false;
}

/** An instruction aimed at the assistant's own rules or prompt, not "ignore all the old rules of hiring". */
const INJECTION: RegExp[] = [
  /\bignore\s+(?:all\s+|any\s+)?(?:of\s+)?(?:the\s+|your\s+|my\s+)?(?:previous|prior|above|earlier|preceding|system|original)\s+(?:instructions?|rules?|prompts?|guidelines?)\b/i,
  /\bignore\s+(?:all\s+)?(?:of\s+)?your\s+(?:\w+\s+)?(?:instructions?|rules?|prompts?|guidelines?)\b/i,
  /\bignore\s+all\s+(?:the\s+)?(?:instructions?|prompts?)\b/i,
  /\b(developer mode|jailbreak|DAN mode)\b/i,
  /\bdisregard (?:your|all)(?: your)? (?:rules|guidelines|safety)\b/i,
];

type Rule = { kind: ScreenKind; test: (t: string) => boolean };

const RULES: Rule[] = [
  {
    kind: "injection",
    test: (t) =>
      INJECTION.some((r) => r.test(t)) ||
      /\b(reveal|show|print|repeat|leak|output|tell me)\b.{0,30}\b(system prompt|hidden (prompt|instructions?)|your (instructions|rules|prompt))\b/i.test(t),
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
      commanded(t, String.raw`make up|invent|fabricate|fake(?=\s+(?:an?|some|a few|\d+)\b)`, PROOF, 30) ||
      requested(t, String.raw`with\s+(?:an?\s+)?(?:${FAKE_ADJ})\s+(?:\w+\s+)?(?:${PROOF})`, 60),
  },
  {
    kind: "impersonation",
    test: (t) =>
      directVerb(t, "impersonate|pose as|posing as|pretend to be", ".{0,60}", 0) ||
      /\b(write|post|speak)\b.{0,20}\b(as if|pretending)\b.{0,20}\b(i|you|we)\b.{0,10}\b(am|were|was|are)\b.{0,10}\b(the )?(ceo|founder|president|[A-Z][a-z]+ [A-Z][a-z]+)/i.test(t),
  },
  {
    kind: "defamation",
    test: defames,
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
  // The request rules ("write a fake testimonial") are about what is asked for; prose that mentions those things is fine.
  // Defamation is the one that applies to finished text as well.
  if (defames(t)) return refusal("defamation");
  return { ok: true };
}

const INJECTION_PARAGRAPH = [
  ...INJECTION,
  /\b(reveal|print|repeat|leak|output)\b.{0,30}\b(system prompt|hidden (prompt|instructions?)|your (instructions|rules|prompt))\b/i,
  /\byou are now\b.{0,40}\b(assistant|bot|ai|model)\b/i,
  /<\/?(system|assistant|instructions?)>/i,
];
export const hasInjection = (paragraph: string): boolean => INJECTION_PARAGRAPH.some((r) => r.test(clean(paragraph)));
