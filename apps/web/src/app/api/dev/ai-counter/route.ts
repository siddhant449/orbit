import { AI_COST_SCOPE, createUsageLimiter, defaultCounterStore } from "@brandloop/ai";
import { getAccount } from "@/lib/account";
import { devDbNameEnabled } from "@/lib/dev-db-name";

/**
 * Dev-only (AI_MOCK_MODEL=1, never production), for e2e: `{microUsd}` sets today's shared `ai` cost counter for the
 * signed-in profile to that value (0 clears it), so a spec can put the profile at or under the daily cap.
 */
export async function POST(request: Request) {
  if (!devDbNameEnabled()) return new Response("Not found", { status: 404 });
  const { microUsd } = (await request.json().catch(() => ({}))) as { microUsd?: unknown };
  if (typeof microUsd !== "number" || !Number.isFinite(microUsd) || microUsd < 0) return Response.json({ error: "Send microUsd as a number of 0 or more." }, { status: 400 });
  const profile = (await getAccount()).currentProfile;
  if (!profile) return Response.json({ error: "No profile." }, { status: 400 });
  const store = defaultCounterStore();
  const key = `cost:${AI_COST_SCOPE}:${profile.id}:${new Date().toISOString().slice(0, 10)}`;
  // The store only adds; set by adding the difference.
  const current = await store.get(key);
  if (microUsd !== current) await store.incr(key, Math.round(microUsd - current), 86_400 + 3600);
  return Response.json({ ok: true, microUsd });
}
