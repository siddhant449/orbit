import { aiErrorUserMessage, AiUnavailableError, bindUsage, createAiClient, StrategySchema, type AiClient } from "@brandloop/ai";
import { assignSources, loadIdeaMaterial, scriptedAi, sourceBadge, type IdeaSource } from "@brandloop/agent";
import { getStrategy, listMemory, prisma, renderCoreSections, renderMemoryIndex } from "@brandloop/db";
import { z } from "zod";
import { getAccount } from "@/lib/account";
import { isMockMode } from "@/lib/chat-deps";
import { clampIdeaCount, weekOf, type IdeasBasis, type IdeasContext, type IdeasResponse, type PreviousIdea } from "@/lib/ideas";
import { generateIdeas, IdeasGenerationError } from "@/lib/ideas-generate";
import { guardAi } from "@/lib/ai-guard";
import { AI_UNAVAILABLE_MESSAGE } from "@/lib/run-job";
import { gateAi, GeneratedTextRefused } from "@/lib/safety";

const RECENT_DRAFTS = 6;
export const IDEAS_BODY_MAX_BYTES = 2048;

/** The profile's strategy, memory and latest drafts, as the ideas prompt reads them. */
export async function loadIdeasContext(
  profileId: string,
  timeZone: string,
  now: Date,
  previous: PreviousIdea[] = [],
): Promise<{ ctx: IdeasContext; basis: IdeasBasis }> {
  const [row, memory, docs] = await Promise.all([
    getStrategy(profileId),
    listMemory(profileId),
    prisma.document.findMany({
      where: { profileId, deletedAt: null },
      orderBy: { updatedAt: "desc" },
      take: RECENT_DRAFTS,
      select: { title: true, versions: { orderBy: { version: "desc" }, take: 1, select: { text: true } } },
    }),
  ]);
  const parsed = row ? StrategySchema.safeParse(row) : null;
  const recentDrafts = docs.flatMap((d) => (d.versions[0] ? [{ title: d.title, text: d.versions[0].text }] : []));
  return {
    ctx: {
      strategy: parsed?.success ? parsed.data : null,
      memoryIndex: renderMemoryIndex(memory),
      coreMemory: renderCoreSections(memory),
      recentDrafts,
      previous,
      weekOf: weekOf(now, timeZone),
    },
    basis: { strategy: Boolean(parsed?.success), memoryFiles: memory.length, recentDrafts: recentDrafts.length },
  };
}

/**
 * The same step as the chat's ideas: each idea gets its own piece of the user's material before anything is written.
 * Sets `ctx.assigned` and returns the sources in slot order.
 */
export async function assignIdeaSources(ctx: IdeasContext, profileId: string, count: number): Promise<IdeaSource[]> {
  const material = await loadIdeaMaterial(profileId);
  const slots = assignSources({ ...material, count, recentTitles: [...material.recentTitles, ...ctx.previous.map((p) => p.title)] });
  ctx.assigned = slots.map((a) => ({
    slot: a.slot,
    badge: sourceBadge(a.source),
    text: material.text.get(`${a.source.kind}:${a.source.ref}`) ?? a.source.ref,
  }));
  return slots.map((a) => a.source);
}

const fail = (status: number, error: string, headers?: HeadersInit) => Response.json({ error }, { status, headers });

const Body = z.object({
  count: z.number().optional(),
  previous: z
    .array(z.object({ title: z.string().max(120), hook: z.string().max(120) }))
    .max(8)
    .optional(),
});

/** Ideas keep a tighter rate than the shared 30 per 10 minutes: 6 generations per profile per 10 minutes. */
export const IDEAS_RATE_LIMIT = 6;

export type IdeasDeps = { ai?: AiClient; now?: () => Date; guard?: typeof guardAi; check?: Parameters<typeof gateAi>[1] };

async function readBody(request: Request): Promise<{ ok: true; value: unknown } | { ok: false }> {
  const declared = Number(request.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > IDEAS_BODY_MAX_BYTES) return { ok: false };
  const text = await request.text();
  if (new TextEncoder().encode(text).length > IDEAS_BODY_MAX_BYTES) return { ok: false };
  try {
    return { ok: true, value: text ? JSON.parse(text) : {} };
  } catch {
    return { ok: true, value: {} };
  }
}

/** POST /api/ideas `{count?, previous?}`: generates this week's ideas on demand. Nothing is stored. */
export async function postIdeasHandler(request: Request, deps: IdeasDeps = {}): Promise<Response> {
  const account = await getAccount();
  const profile = account?.currentProfile;
  if (!profile) return fail(400, "Create a profile first.");

  const raw = await readBody(request);
  if (!raw.ok) return fail(413, "That request is too large.");
  const body = Body.safeParse(raw.value);
  if (!body.success) return fail(400, "Send a count from 3 to 8 and at most 8 previous ideas.");

  // Paused, daily budget and the shared rate, before anything is read or any model is called.
  const denied = await (deps.guard ?? guardAi)(profile.id, account.user?.id, "ideas", { limit: IDEAS_RATE_LIMIT });
  if (denied) return denied;

  const count = clampIdeaCount(body.data.count);
  const now = deps.now?.() ?? new Date();
  const { ctx, basis } = await loadIdeasContext(profile.id, profile.timezone ?? "UTC", now, body.data.previous ?? []);
  await assignIdeaSources(ctx, profile.id, count);

  try {
    // The real client throws AiUnavailableError on first use when no key is set; mock mode never needs one.
    const ai = gateAi(bindUsage(deps.ai ?? (isMockMode() ? scriptedAi() : createAiClient()), { userId: account.user?.id, profileId: profile.id, feature: "ideas" }), deps.check);
    const ideas = await generateIdeas(ai, ctx, count, request.signal);
    const response: IdeasResponse = {
      weekOf: ctx.weekOf,
      generatedAt: now.toISOString(),
      ideas: ideas.map((idea, i) => ({ id: `idea-${i + 1}`, ...idea })),
      basis,
    };
    return Response.json(response);
  } catch (err) {
    if (err instanceof AiUnavailableError) return fail(503, AI_UNAVAILABLE_MESSAGE);
    if (err instanceof GeneratedTextRefused) return fail(422, err.message);
    const down = aiErrorUserMessage(err instanceof IdeasGenerationError ? err.cause : err);
    if (down) return fail(503, down);
    if (err instanceof IdeasGenerationError) {
      console.error(`[ideas] generation failed: ${err.cause instanceof Error ? err.cause.message : err.message}`);
      return fail(502, err.message);
    }
    throw err;
  }
}
