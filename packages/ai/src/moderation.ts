/**
 * OpenAI moderation (omni-moderation-latest) over plain fetch. Never throws: when the API is down or the key is missing the
 * check fails open and logs, so chat keeps working. Tests inject `moderate` instead of calling this.
 */
export type ModerationResult = { flagged: boolean; categories: string[]; unavailable?: true };
export type Moderate = (text: string) => Promise<ModerationResult>;

const CLEAR: ModerationResult = { flagged: false, categories: [] };
const UNAVAILABLE: ModerationResult = { flagged: false, categories: [], unavailable: true };

export function createModerator({ apiKey = process.env.OPENAI_API_KEY, fetchImpl, model = "omni-moderation-latest", timeoutMs = 4000 }: { apiKey?: string | undefined; fetchImpl?: typeof fetch; model?: string; timeoutMs?: number } = {}): Moderate {
  return async (text) => {
    if (!apiKey) {
      // No key means nothing can be checked. Typed input still passes (screenUserText); generated text is refused (screenGenerated).
      console.error("[moderation] no OPENAI_API_KEY, the check is unavailable");
      return UNAVAILABLE;
    }
    if (!text.trim()) return CLEAR;
    try {
      const res = await (fetchImpl ?? fetch)("https://api.openai.com/v1/moderations", {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({ model, input: text.slice(0, 30_000) }),
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!res.ok) throw new Error(`moderation answered ${res.status}`);
      const body = (await res.json()) as { results?: { flagged?: boolean; categories?: Record<string, boolean> }[] };
      const r = body.results?.[0];
      if (!r) throw new Error("moderation returned no result");
      return { flagged: r.flagged === true, categories: Object.entries(r.categories ?? {}).filter(([, v]) => v).map(([k]) => k) };
    } catch (err) {
      console.error(`[moderation] unavailable, letting the message through: ${err instanceof Error ? err.message : String(err)}`);
      return UNAVAILABLE;
    }
  };
}

/** Moderation for images (data URLs or public URLs), same failure behaviour as `createModerator`. */
export function createImageModerator({ apiKey = process.env.OPENAI_API_KEY, fetchImpl, model = "omni-moderation-latest", timeoutMs = 8000 }: { apiKey?: string | undefined; fetchImpl?: typeof fetch; model?: string; timeoutMs?: number } = {}): (imageUrls: string[]) => Promise<ModerationResult> {
  return async (imageUrls) => {
    if (imageUrls.length === 0) return CLEAR;
    if (!apiKey) return UNAVAILABLE;
    try {
      const res = await (fetchImpl ?? fetch)("https://api.openai.com/v1/moderations", {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({ model, input: imageUrls.map((url) => ({ type: "image_url", image_url: { url } })) }),
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!res.ok) throw new Error(`moderation answered ${res.status}`);
      const body = (await res.json()) as { results?: { flagged?: boolean; categories?: Record<string, boolean> }[] };
      const results = body.results ?? [];
      if (results.length === 0) throw new Error("moderation returned no result");
      const categories = [...new Set(results.flatMap((r) => Object.entries(r.categories ?? {}).filter(([, v]) => v).map(([k]) => k)))];
      return { flagged: results.some((r) => r.flagged === true), categories };
    } catch (err) {
      console.error(`[moderation] image check unavailable: ${err instanceof Error ? err.message : String(err)}`);
      return UNAVAILABLE;
    }
  };
}
