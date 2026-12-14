import { describe, expect, it } from "vitest";
import { fakeAi } from "./test/fixtures";
import { detectRoute, ROUTER_TIMEOUT_MS, routeMessage, type Route } from "./router";

const facts = (userText: string, over: Partial<Parameters<typeof routeMessage>[1]> = {}) => ({
  userText,
  hasPost: false,
  pendingPicker: false,
  pendingQuestions: false,
  lastAssistantLine: "",
  ...over,
});
const valid: Route = { intent: "new-post", bareTopic: true, needsCurrentFacts: false, asksForAngles: false, asksForIdeas: false, language: "es" };

describe("routeMessage", () => {
  it("returns a valid model answer with source router, on the extract model and the router feature", async () => {
    const ai = fakeAi(valid);
    const got = await routeMessage(ai, facts("Escribe un post sobre liderazgo"));
    expect(got).toEqual({ route: valid, source: "router" });
    expect(ai.calls[0]!.model).toBe("extract");
  });

  it("falls back to the detectors within about 1.5 s when the call takes 2 s", async () => {
    const slow = { ...fakeAi(), json: () => new Promise((r) => setTimeout(() => r(valid), 2000)) } as never;
    const t0 = Date.now();
    const got = await routeMessage(slow, facts("give me post ideas for this week"));
    const took = Date.now() - t0;
    expect(got.source).toBe("fallback");
    expect(got.route.intent).toBe("ideas");
    expect(took).toBeGreaterThanOrEqual(ROUTER_TIMEOUT_MS - 50);
    expect(took).toBeLessThan(1900);
  });

  it("falls back on an invalid answer and on an error", async () => {
    expect((await routeMessage(fakeAi({ intent: "nonsense" }), facts("create a post on llm"))).source).toBe("fallback");
    expect((await routeMessage(fakeAi(undefined), facts("create a post on llm"))).source).toBe("fallback");
    const boom = { ...fakeAi(), json: async () => { throw new Error("down"); } } as never;
    const got = await routeMessage(boom, facts("create a post on llm"));
    expect(got).toEqual({ route: detectRoute({ userText: "create a post on llm", hasPost: false }), source: "fallback" });
  });
});

describe("detectRoute reproduces today's detectors", () => {
  const route = (userText: string, hasPost = false) => detectRoute({ userText, hasPost });
  it("angles-intent phrases", () => {
    for (const t of ["give me some angles", "Show me a few different angles for this post.", "suggestions for today's post"]) expect(route(t).asksForAngles, t).toBe(true);
    for (const t of ["create a post on llm", "write a post about hiring", "post on pricing"]) {
      expect(route(t).bareTopic, t).toBe(true);
      expect(route(t).intent, t).toBe("new-post");
    }
    for (const t of ["write a post arguing small teams should skip fine-tuning", "create a post on why llms hallucinate"]) expect(route(t).bareTopic, t).toBe(false);
    expect(route("give me some options for the ending", true).asksForAngles).toBe(false);
    expect(route("give me some different angles for this", true).asksForAngles).toBe(true);
  });
  it("timely phrases", () => {
    expect(route("What happened in AI this week that matters for agencies?").needsCurrentFacts).toBe(true);
    expect(route("MVP vs POC").needsCurrentFacts).toBe(false);
    expect(route("Draft a post about hiring a first engineer").needsCurrentFacts).toBe(false);
  });
  it("ideas and hooks", () => {
    for (const t of ["Give me 5 post ideas for this week", "what should I post", "content ideas please"]) {
      expect(route(t).asksForIdeas, t).toBe(true);
      expect(route(t).intent, t).toBe("ideas");
    }
    expect(route("give me five hook options").intent).toBe("hooks");
    expect(route("Write a post about hiring").asksForIdeas).toBe(false);
  });
});
