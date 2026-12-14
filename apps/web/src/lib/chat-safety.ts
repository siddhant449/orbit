import {
  CHAT_LIMITS,
  createModerator,
  createUsageLimiter,
  defaultCounterStore,
  type Moderate,
} from "@brandloop/ai";
import type { ChatSafety } from "@brandloop/agent";
import { checkAiBudget, getAiControls } from "@brandloop/db";

const envInt = (name: string, fallback: number) => {
  const v = Number(process.env[name]);
  return Number.isFinite(v) && v > 0 ? v : fallback;
};

/** Offline moderation for dev and e2e: flags only the literal marker, so tests can exercise the refusal path. */
export const mockModerate: Moderate = async (text) =>
  /\bmoderation-test-flag\b/i.test(text) ? { flagged: true, categories: ["harassment"] } : { flagged: false, categories: [] };

/**
 * Chat safety for one request: OpenAI moderation (or the offline stand-in), a per-profile turn limit
 * (CHAT_RATE_LIMIT_TURNS per 10 minutes, default 20) and the daily AI cost cap (CHAT_DAILY_COST_USD, or the user's own cap set by an admin) read from the shared `ai` counter.
 * Counters live in Upstash Redis when its REST variables are set, else in memory.
 */
export function createChatSafety({ mock, limiter = createUsageLimiter({ store: defaultCounterStore() }) }: { mock: boolean; limiter?: ReturnType<typeof createUsageLimiter> }): ChatSafety {
  const turns = envInt("CHAT_RATE_LIMIT_TURNS", mock ? 1000 : CHAT_LIMITS.turns);
  return {
    moderate: mock ? mockModerate : createModerator(),
    isBlocked: async (userId) => (await getAiControls(userId)).aiBlocked,
    async check(profileId, userId) {
      // The same budget lookup the model-call hook uses (scope `ai`, the user's own cap if an admin set one), then the turn rate.
      const budget = await checkAiBudget(profileId, userId, limiter);
      if (!budget.ok) return budget;
      return limiter.take("chat", profileId, { limit: turns, windowSec: CHAT_LIMITS.windowSec });
    },
  };
}
