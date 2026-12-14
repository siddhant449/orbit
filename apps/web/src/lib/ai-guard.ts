import { NextResponse } from "next/server";
import { AI_PAUSED_MESSAGE, createUsageLimiter, defaultCounterStore, LIMITS_UNAVAILABLE_MESSAGE, limitMessage, type AiFeature, type UsageLimiter } from "@brandloop/ai";
import { checkAiBudget, getAiControls, ownerOfProfile } from "@brandloop/db";
import { isMockMode } from "@/lib/chat-deps";
import { requireAi } from "@/lib/run-job";

/** One shared rate scope for every non-chat AI route: per profile, in the shared counter store. */
export const AI_ROUTE_LIMIT = { limit: 30, windowSec: 600 } as const;
const RATE_SCOPE = "ai-routes";

type Opts = { limit?: number; windowSec?: number };

/**
 * The checks every non-chat AI route runs before any model call or job: a key is configured (503), AI is not paused for
 * the account (403), today's cost is under the cap (429 `daily_limit`) and the profile is under the shared rate (429
 * `rate_limited`). A database or counter error answers 503 `limits_unavailable`. Returns null when allowed.
 */
export function createAiGuard(limiter: UsageLimiter) {
  return async function guardAi(profileId: string, userId: string | undefined, _feature: AiFeature, opts: Opts = {}): Promise<NextResponse | null> {
    const noKey = requireAi();
    if (noKey) return noKey;
    const unavailable = () => NextResponse.json({ error: LIMITS_UNAVAILABLE_MESSAGE, code: "limits_unavailable" }, { status: 503, headers: { "Retry-After": "60" } });
    let owner = userId;
    try {
      owner ??= (await ownerOfProfile(profileId))?.userId;
      if (owner && (await getAiControls(owner)).aiBlocked) return NextResponse.json({ error: AI_PAUSED_MESSAGE, code: "ai_paused" }, { status: 403 });
    } catch (err) {
      console.error(`[ai-guard] pause lookup failed: ${err instanceof Error ? err.message : String(err)}`);
      return unavailable();
    }
    const budget = await checkAiBudget(profileId, owner, limiter);
    if (!budget.ok) {
      if (budget.kind === "unavailable") return unavailable();
      return NextResponse.json({ error: limitMessage(budget), code: "daily_limit" }, { status: 429, headers: { "Retry-After": String(budget.retryAfterSec) } });
    }
    // Offline e2e shares one profile across a whole suite, so the shared rate is not enforced there (chat does the same).
    const limit = isMockMode() ? 1000 : (opts.limit ?? AI_ROUTE_LIMIT.limit);
    const rate = await limiter.take(RATE_SCOPE, profileId, { limit, windowSec: opts.windowSec ?? AI_ROUTE_LIMIT.windowSec });
    if (!rate.ok) return NextResponse.json({ error: limitMessage(rate), code: "rate_limited" }, { status: 429, headers: { "Retry-After": String(rate.retryAfterSec) } });
    return null;
  };
}

const g = globalThis as unknown as { __aiGuardLimiter?: UsageLimiter };
const defaultLimiter = () => (g.__aiGuardLimiter ??= createUsageLimiter({ store: defaultCounterStore() }));

export const guardAi = (profileId: string, userId: string | undefined, feature: AiFeature, opts?: Opts): Promise<NextResponse | null> => createAiGuard(defaultLimiter())(profileId, userId, feature, opts);
