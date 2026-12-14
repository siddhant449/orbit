import {
  CHAT_LIMITS,
  createImageModerator,
  createModerator,
  createUsageLimiter,
  defaultCounterStore,
  type Moderate,
} from "@brandloop/ai";
import type { ChatSafety } from "@brandloop/agent";
import { checkAiBudget, getAiControls } from "@brandloop/db";
import { readFile } from "@/lib/storage";
import { UPLOAD_PATH_PREFIX } from "@/lib/chat-request";

const envInt = (name: string, fallback: number) => {
  const v = Number(process.env[name]);
  return Number.isFinite(v) && v > 0 ? v : fallback;
};

/** Offline moderation for dev and e2e: flags only the literal marker, so tests can exercise the refusal path. */
export const mockModerate: Moderate = async (text) =>
  /\bmoderation-test-flag\b/i.test(text) ? { flagged: true, categories: ["harassment"] } : { flagged: false, categories: [] };

/** Images attached to a message: our own uploads are read from storage and sent as data URLs (the files route needs a login OpenAI doesn't have). Mock mode flags the literal marker in the URL. */
async function moderateAttachedImages(urls: string[], profileId: string, mock: boolean) {
  if (mock) return urls.some((u) => /moderation-test-flag/i.test(u)) ? { flagged: true, categories: ["harassment"] } : { flagged: false, categories: [] };
  const images: string[] = [];
  for (const raw of urls) {
    try {
      const path = new URL(raw, "http://local.invalid").pathname;
      if (!path.startsWith(UPLOAD_PATH_PREFIX)) {
        images.push(raw);
        continue;
      }
      const file = await readFile(profileId, path.slice(UPLOAD_PATH_PREFIX.length));
      if (file) images.push(`data:${file.contentType};base64,${file.bytes.toString("base64")}`);
    } catch {
      // Storage failed: the image can't be checked, so the turn is refused rather than sent on unchecked.
      return { flagged: false, categories: [], unavailable: true as const };
    }
  }
  return createImageModerator()(images);
}

/**
 * Chat safety for one request: OpenAI moderation (or the offline stand-in), a per-profile turn limit
 * (CHAT_RATE_LIMIT_TURNS per 10 minutes, default 20) and the daily AI cost cap (CHAT_DAILY_COST_USD, or the user's own cap set by an admin) read from the shared `ai` counter.
 * Counters live in Upstash Redis when its REST variables are set, else in memory.
 */
export function createChatSafety({ mock, limiter = createUsageLimiter({ store: defaultCounterStore() }) }: { mock: boolean; limiter?: ReturnType<typeof createUsageLimiter> }): ChatSafety {
  const turns = envInt("CHAT_RATE_LIMIT_TURNS", mock ? 1000 : CHAT_LIMITS.turns);
  return {
    moderate: mock ? mockModerate : createModerator(),
    moderateImages: (urls, profileId) => moderateAttachedImages(urls, profileId, mock),
    isBlocked: async (userId) => (await getAiControls(userId)).aiBlocked,
    async check(profileId, userId) {
      // The same budget lookup the model-call hook uses (scope `ai`, the user's own cap if an admin set one), then the turn rate.
      const budget = await checkAiBudget(profileId, userId, limiter);
      if (!budget.ok) return budget;
      return limiter.take("chat", profileId, { limit: turns, windowSec: CHAT_LIMITS.windowSec });
    },
  };
}
