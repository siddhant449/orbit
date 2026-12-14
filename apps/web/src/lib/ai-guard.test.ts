import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { AI_COST_SCOPE, createUsageLimiter, LIMITS_UNAVAILABLE_MESSAGE, memoryStore, type CounterStore } from "@brandloop/ai";
import { ensureAccount, prisma, setAiControls } from "@brandloop/db";
import { AI_ROUTE_LIMIT, createAiGuard } from "./ai-guard";

const CLERK = "vtest_ai_guard";
let userId: string;
let profileId: string;

beforeAll(async () => {
  await prisma.team.deleteMany({ where: { memberships: { some: { user: { clerkId: CLERK } } } } });
  await prisma.user.deleteMany({ where: { clerkId: CLERK } });
  const acc = await ensureAccount({ clerkId: CLERK, email: `${CLERK}@example.test`, firstName: "Guard" });
  userId = acc.user.id;
  profileId = acc.currentProfile!.id;
  vi.stubEnv("OPENAI_API_KEY", "test-key");
});
afterEach(() => setAiControls(userId, { aiBlocked: false, dailyCapMicroUsd: null }));
afterAll(async () => {
  vi.unstubAllEnvs();
  await prisma.team.deleteMany({ where: { memberships: { some: { user: { clerkId: CLERK } } } } });
  await prisma.user.deleteMany({ where: { clerkId: CLERK } });
  await prisma.$disconnect();
});

const limiter = (store: CounterStore = memoryStore()) => createUsageLimiter({ store, failClosed: false });
const body = async (r: Response | null) => (r ? ((await r.json()) as { error: string; code: string }) : null);

describe("guardAi", () => {
  it("allows a normal call", async () => {
    expect(await createAiGuard(limiter())(profileId, userId, "strategy")).toBeNull();
    expect(AI_ROUTE_LIMIT).toEqual({ limit: 30, windowSec: 600 });
  });

  it("503 when there is no key", async () => {
    vi.stubEnv("OPENAI_API_KEY", "");
    const res = await createAiGuard(limiter())(profileId, userId, "strategy");
    vi.stubEnv("OPENAI_API_KEY", "test-key");
    expect(res?.status).toBe(503);
  });

  it("403 ai_paused when an admin paused the account", async () => {
    await setAiControls(userId, { aiBlocked: true });
    const res = await createAiGuard(limiter())(profileId, userId, "strategy");
    expect(res?.status).toBe(403);
    expect(await body(res)).toMatchObject({ code: "ai_paused" });
  });

  it("429 daily_limit over the cap, with Retry-After", async () => {
    const l = limiter();
    await l.recordCost(AI_COST_SCOPE, profileId, 50_000_000);
    const res = await createAiGuard(l)(profileId, userId, "ideas");
    expect(res?.status).toBe(429);
    expect(await body(res)).toMatchObject({ code: "daily_limit" });
    expect(Number(res!.headers.get("Retry-After"))).toBeGreaterThan(0);
  });

  it("the 31st call in the window is 429 rate_limited with Retry-After; a tighter feature limit applies", async () => {
    const guard = createAiGuard(limiter());
    for (let i = 0; i < 30; i++) expect(await guard(profileId, userId, "strategy")).toBeNull();
    const res = await guard(profileId, userId, "strategy");
    expect(res?.status).toBe(429);
    expect(await body(res)).toMatchObject({ code: "rate_limited" });
    expect(res!.headers.get("Retry-After")).toBeTruthy();

    const tight = createAiGuard(limiter());
    for (let i = 0; i < 6; i++) expect(await tight(profileId, userId, "ideas", { limit: 6 })).toBeNull();
    expect((await tight(profileId, userId, "ideas", { limit: 6 }))?.status).toBe(429);
  });

  it("503 with the unavailable sentence when the counter store is down (production behaviour)", async () => {
    const down: CounterStore = { incr: () => Promise.reject(new Error("x")), get: () => Promise.reject(new Error("x")), addEvent: () => Promise.reject(new Error("x")), events: () => Promise.reject(new Error("x")) };
    const res = await createAiGuard(createUsageLimiter({ store: down, failClosed: true, onError: () => {} }))(profileId, userId, "strategy");
    expect(res?.status).toBe(503);
    expect(await body(res)).toMatchObject({ error: LIMITS_UNAVAILABLE_MESSAGE, code: "limits_unavailable" });
  });

  it("two limiters over one store see each other's counts", async () => {
    const store = memoryStore();
    const a = createAiGuard(limiter(store));
    const b = createAiGuard(limiter(store));
    for (let i = 0; i < 15; i++) expect(await a(profileId, userId, "strategy")).toBeNull();
    for (let i = 0; i < 15; i++) expect(await b(profileId, userId, "strategy")).toBeNull();
    expect((await a(profileId, userId, "strategy"))?.status).toBe(429);
  });
});
