import { describe, expect, it, vi } from "vitest";
import { createModerator } from "./moderation";
import { AI_COST_SCOPE, createUsageLimiter, defaultCounterStore, estimateCostMicroUsd, LIMITS_UNAVAILABLE_MESSAGE, limitMessage, memoryStore, upstashStore } from "./usage-limits";

describe("usage limiter", () => {
  it("allows 20 turns per window and denies the 21st with a wait", async () => {
    let t = Date.parse("2026-10-22T10:00:00Z");
    const lim = createUsageLimiter({ store: memoryStore(() => t), now: () => t });
    for (let i = 0; i < 20; i++) expect((await lim.take("chat", "p1", { limit: 20, windowSec: 600 })).ok).toBe(true);
    const denied = await lim.take("chat", "p1", { limit: 20, windowSec: 600 });
    expect(denied).toMatchObject({ ok: false, kind: "rate" });
    expect((denied as { retryAfterSec: number }).retryAfterSec).toBeLessThanOrEqual(600);
    expect((await lim.take("chat", "p2", { limit: 20, windowSec: 600 })).ok).toBe(true);
    t += 600_000;
    expect((await lim.take("chat", "p1", { limit: 20, windowSec: 600 })).ok).toBe(true);
  });

  it("stops at the daily cost cap and resets at UTC midnight", async () => {
    let t = Date.parse("2026-10-22T23:00:00Z");
    const lim = createUsageLimiter({ store: memoryStore(() => t), now: () => t });
    expect((await lim.checkBudget("chat", "p", 1_000)).ok).toBe(true);
    await lim.recordCost("chat", "p", 1_000);
    expect(await lim.checkBudget("chat", "p", 1_000)).toMatchObject({ ok: false, kind: "daily" });
    t = Date.parse("2026-10-23T00:00:01Z");
    expect((await lim.checkBudget("chat", "p", 1_000)).ok).toBe(true);
  });

  it("fails open and logs when the store throws", async () => {
    const onError = vi.fn();
    const store = { incr: async () => Promise.reject(new Error("down")), get: async () => Promise.reject(new Error("down")), addEvent: async () => Promise.reject(new Error("down")), events: async () => Promise.reject(new Error("down")) };
    const lim = createUsageLimiter({ store, onError });
    expect((await lim.take("chat", "p", { limit: 1, windowSec: 60 })).ok).toBe(true);
    expect((await lim.checkBudget("chat", "p", 1)).ok).toBe(true);
    expect(onError).toHaveBeenCalledTimes(2);
  });

  it("takeDaily counts operations per id per UTC day", async () => {
    const t = Date.parse("2026-10-22T10:00:00Z");
    const lim = createUsageLimiter({ store: memoryStore(() => t), now: () => t });
    expect((await lim.takeDaily("img", "team", 2)).ok).toBe(true);
    expect((await lim.takeDaily("img", "team", 2)).ok).toBe(true);
    expect((await lim.takeDaily("img", "team", 2)).ok).toBe(false);
  });

  it("the Upstash store speaks the REST pipeline", async () => {
    const fetchImpl = vi.fn(async () => ({ ok: true, json: async () => [{ result: 3 }, { result: 1 }] }));
    const store = upstashStore({ url: "https://x.upstash.io/", token: "tok", fetchImpl });
    expect(await store.incr("k", 1, 60)).toBe(3);
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, { body: string; headers: Record<string, string> }];
    expect(url).toBe("https://x.upstash.io/pipeline");
    expect(init.headers.Authorization).toBe("Bearer tok");
    expect(JSON.parse(init.body)).toEqual([["INCRBY", "k", 1], ["EXPIRE", "k", 60, "NX"]]);
  });

  it("estimates cost from tokens and honours an override", () => {
    expect(estimateCostMicroUsd("gpt-6-luna", { inputTokens: 1000, outputTokens: 1000 }, {})).toBeCloseTo(1500);
    expect(estimateCostMicroUsd("gpt-6-luna", { inputTokens: 1000 }, { AI_PRICE_GPT_6_LUNA: "1,2" })).toBe(1000);
  });
});

describe("production fail-closed", () => {
  const down = { incr: async () => Promise.reject(new Error("down")), get: async () => Promise.reject(new Error("down")), addEvent: async () => Promise.reject(new Error("down")), events: async () => Promise.reject(new Error("down")) };

  it("budget and daily limits deny when the store errors, rate limits stay open", async () => {
    const lim = createUsageLimiter({ store: down, failClosed: true, onError: () => {} });
    expect(await lim.checkBudget("chat", "p", 1)).toMatchObject({ ok: false, kind: "unavailable" });
    expect(await lim.takeDaily("img", "t", 1)).toMatchObject({ ok: false, kind: "unavailable" });
    expect((await lim.take("chat", "p", { limit: 1, windowSec: 60 })).ok).toBe(true);
  });

  it("production without Upstash variables logs loudly and refuses the budget", async () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    const store = defaultCounterStore({ NODE_ENV: "production" });
    expect(err).toHaveBeenCalledWith(expect.stringContaining("UPSTASH_REDIS_REST_URL"));
    const lim = createUsageLimiter({ store, failClosed: true, onError: () => {} });
    expect((await lim.checkBudget("chat", "p", 1)).ok).toBe(false);
    err.mockRestore();
  });

  it("development with no Upstash variables uses memory and allows", async () => {
    const lim = createUsageLimiter({ store: defaultCounterStore({ NODE_ENV: "development" }), failClosed: false });
    expect((await lim.checkBudget("chat", "p", 1)).ok).toBe(true);
  });
});

describe("moderation client", () => {
  const ok = (body: unknown) => (async () => ({ ok: true, status: 200, json: async () => body })) as unknown as typeof fetch;
  it("returns flagged categories", async () => {
    const m = createModerator({ apiKey: "k", fetchImpl: ok({ results: [{ flagged: true, categories: { hate: true, violence: false } }] }) });
    expect(await m("x")).toEqual({ flagged: true, categories: ["hate"] });
  });
  it("fails open on an HTTP error, a throw or a missing key", async () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await createModerator({ apiKey: "k", fetchImpl: (async () => ({ ok: false, status: 500 })) as unknown as typeof fetch })("x")).flagged).toBe(false);
    expect((await createModerator({ apiKey: "k", fetchImpl: (async () => Promise.reject(new Error("net"))) as unknown as typeof fetch })("x")).flagged).toBe(false);
    expect((await createModerator({ apiKey: "" })("x")).flagged).toBe(false);
    expect(err).toHaveBeenCalledTimes(3);
    err.mockRestore();
  });
});

describe("event log (sliding windows)", () => {
  it("memoryStore keeps timestamps, filters by since and expires", async () => {
    let t = 1_000_000;
    const s = memoryStore(() => t);
    await s.addEvent("k", 1000, 10);
    await s.addEvent("k", 3000, 10);
    await s.addEvent("k", 2000, 10);
    expect(await s.events("k", 0)).toEqual([1000, 2000, 3000]);
    expect(await s.events("k", 2000)).toEqual([2000, 3000]);
    t += 11_000;
    expect(await s.events("k", 0)).toEqual([]);
  });

  it("upstashStore sends ZADD/EXPIRE and ZREMRANGEBYSCORE/ZRANGE and parses scores", async () => {
    const sent: unknown[][][] = [];
    const fetchImpl = async (_u: string, init: { body: string }) => {
      const cmds = JSON.parse(init.body) as unknown[][];
      sent.push(cmds);
      return { ok: true, json: async () => (cmds[0]![0] === "ZADD" ? [{ result: 1 }, { result: 1 }] : [{ result: 0 }, { result: ["a", "3000", "b", "1000"] }]) };
    };
    const s = upstashStore({ url: "https://r.example", token: "tok", fetchImpl });
    await s.addEvent("pub:rate:p1", 5000, 90);
    expect(sent[0]![0]![0]).toBe("ZADD");
    expect(sent[0]![0]!.slice(1, 3)).toEqual(["pub:rate:p1", 5000]);
    expect(sent[0]![1]).toEqual(["EXPIRE", "pub:rate:p1", 90]);
    expect(await s.events("pub:rate:p1", 2000)).toEqual([1000, 3000]);
    expect(sent[1]).toEqual([["ZREMRANGEBYSCORE", "pub:rate:p1", "-inf", "(2000"], ["ZRANGE", "pub:rate:p1", 0, -1, "WITHSCORES"]]);
  });
});

describe("store outage wording", () => {
  it("an unavailable result reads as the briefly-unavailable sentence, not the daily limit", async () => {
    expect(LIMITS_UNAVAILABLE_MESSAGE).toBe("Orbit's usage check is briefly unavailable. Try again in a minute.");
    expect(AI_COST_SCOPE).toBe("ai");
    const down = { incr: async () => Promise.reject(new Error("down")), get: async () => Promise.reject(new Error("down")), addEvent: async () => Promise.reject(new Error("down")), events: async () => Promise.reject(new Error("down")) };
    const r = await createUsageLimiter({ store: down, failClosed: true, onError: () => {} }).checkBudget("ai", "p", 1);
    if (r.ok) throw new Error("expected a denial");
    expect(limitMessage(r)).toBe(LIMITS_UNAVAILABLE_MESSAGE);
    expect(limitMessage({ ok: false, kind: "daily", retryAfterSec: 60 })).toContain("today's AI usage limit");
  });
});
