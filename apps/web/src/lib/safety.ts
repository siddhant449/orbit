import { createImageModerator, createModerator, screenGenerated, screenSourceText, type AiClient, type Moderate, type ModerationResult, type Screen } from "@brandloop/ai";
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

/** Moderation for an uploaded image. Mock mode flags the literal marker in the file name; an outage lets the image through. */
export async function moderateImageBytes(bytes: Uint8Array, contentType: string, name: string): Promise<ModerationResult> {
  if (isMockMode()) return /moderation-test-flag/i.test(name) ? { flagged: true, categories: ["harassment"] } : { flagged: false, categories: [] };
  return createImageModerator()([`data:${contentType};base64,${Buffer.from(bytes).toString("base64")}`]);
}
