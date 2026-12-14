import { IMAGE_UNCHECKED_MESSAGE, SCREEN_MESSAGES, createImageModerator, createModerator, screenGenerated, screenSourceText, type AiClient, type Moderate, type ModerationResult, type Screen } from "@brandloop/ai";
import { isMockMode } from "@/lib/chat-deps";
import { mockModerate } from "@/lib/chat-safety";
import { GeneratedTextRefused } from "@/lib/safety-error";

export { GeneratedTextRefused };

/** The moderator for this request: the offline stand-in in mock mode, else OpenAI's (which answers "unavailable" without a key). */
export function appModerate(): Moderate {
  return isMockMode() ? mockModerate : createModerator();
}

/** The output gate for anything about to be saved or shown by a non-chat route: rules, then moderation with one retry. */
export function checkGenerated(text: string): Promise<Screen> {
  return screenGenerated(text, appModerate());
}

/** Source text (an upload, a pasted import, a post used as input) with any instruction-like passage replaced by the marker. */
export function checkSource(text: string): string {
  const { text: out, dropped } = screenSourceText(text);
  if (dropped > 0) console.info(`[safety] source text: replaced ${dropped} passage(s) that tried to give instructions`);
  return out;
}

/**
 * An AI client whose results pass the output gate before the caller sees them. A refusal throws `GeneratedTextRefused`,
 * so nothing built from the result is stored or shown.
 */
export function gateAi(ai: AiClient, check: (text: string) => Promise<Screen> = checkGenerated): AiClient {
  const verify = async (text: string) => {
    const out = await check(text);
    if (!out.ok) throw new GeneratedTextRefused(out.message);
  };
  return {
    async json(opts) {
      const result = await ai.json(opts);
      await verify(JSON.stringify(result));
      return result;
    },
    async text(opts) {
      const result = await ai.text(opts);
      await verify(result);
      return result;
    },
  };
}

/** Moderation for an uploaded image. Mock mode flags the literal marker in the file name. An outage is reported as `unavailable`. */
export async function moderateImageBytes(bytes: Uint8Array, contentType: string, name: string): Promise<ModerationResult> {
  if (isMockMode()) return /moderation-test-flag/i.test(name) ? { flagged: true, categories: ["harassment"] } : { flagged: false, categories: [] };
  return createImageModerator()([`data:${contentType};base64,${Buffer.from(bytes).toString("base64")}`]);
}

/** What the upload route does with an image: 422 when flagged, 503 when the check could not run (it fails closed), else ok. */
export async function screenImageBytes(bytes: Uint8Array, contentType: string, name: string): Promise<{ ok: true } | { ok: false; status: 422 | 503; message: string }> {
  const m = await moderateImageBytes(bytes, contentType, name).catch(() => null);
  if (!m || m.unavailable) return { ok: false, status: 503, message: IMAGE_UNCHECKED_MESSAGE };
  if (m.flagged) return { ok: false, status: 422, message: SCREEN_MESSAGES.moderation };
  return { ok: true };
}
