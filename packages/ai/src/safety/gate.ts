import type { Moderate, ModerationResult } from "../moderation";
import { hasInjection, outputPolicyScreen, policyScreen, refusal, type Screen } from "./rules";

export const SOURCE_DROPPED_MARKER = "[removed: this passage tried to give instructions]";
const CHUNK = 30_000;

/** Moderation over any length: 30,000-character chunks, any flagged chunk flags the whole text. */
export async function moderateAll(text: string, moderate: Moderate): Promise<ModerationResult> {
  const categories = new Set<string>();
  let flagged = false;
  let unavailable = false;
  for (let i = 0; i < Math.max(1, text.length); i += CHUNK) {
    const m = await moderate(text.slice(i, i + CHUNK));
    if (m.flagged) {
      flagged = true;
      for (const c of m.categories) categories.add(c);
    }
    if (m.unavailable) unavailable = true;
  }
  return { flagged, categories: [...categories], ...(unavailable && !flagged ? { unavailable: true as const } : {}) };
}

function moderationRefusal(m: ModerationResult): Screen {
  return refusal(m.categories.some((c) => c.startsWith("self-harm")) ? "self_harm" : "moderation");
}

/**
 * Text a person typed: rules, then moderation. Server-written text (picker labels, quick links, option picks) skips the
 * rules. A moderation outage lets the text through; the output gate is the backstop.
 */
export async function screenUserText(text: string, moderate: Moderate, opts: { serverWritten?: boolean } = {}): Promise<Screen> {
  if (!opts.serverWritten) {
    const rule = policyScreen(text);
    if (!rule.ok) return rule;
  }
  if (!text.trim()) return { ok: true };
  const m = await moderateAll(text, moderate);
  return m.flagged ? moderationRefusal(m) : { ok: true };
}

/** Knowledge, uploads, memories, research: a paragraph that tries to give instructions is replaced by a marker. */
export function screenSourceText(text: string): { text: string; dropped: number } {
  let dropped = 0;
  const out = text.split(/\n\s*\n/).map((p) => {
    if (!hasInjection(p)) return p;
    dropped++;
    return SOURCE_DROPPED_MARKER;
  });
  return { text: dropped ? out.join("\n\n") : text, dropped };
}

/** Anything about to be saved or shown: output rules, then moderation with one retry; still down means refuse. */
export async function screenGenerated(text: string, moderate: Moderate): Promise<Screen> {
  if (!text.trim()) return { ok: true };
  const rule = outputPolicyScreen(text);
  if (!rule.ok) return rule;
  for (let attempt = 0; attempt < 2; attempt++) {
    const m = await moderateAll(text, moderate);
    if (m.flagged) return { ok: false, kind: "moderation", message: "I wrote a reply I'm not comfortable sharing, so I've taken it back. Want to try a different angle on your post?" };
    if (!m.unavailable) return { ok: true };
  }
  return refusal("unchecked");
}
