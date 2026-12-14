import { describe, expect, it, vi } from "vitest";

const failSave = vi.hoisted(() => ({ on: false }));
vi.mock("@brandloop/db", async (orig) => {
  const real = await orig<typeof import("@brandloop/db")>();
  return {
    ...real,
    saveAssistantMessage: async (...args: Parameters<typeof real.saveAssistantMessage>) => {
      if (failSave.on) throw new Error("db down");
      return real.saveAssistantMessage(...args);
    },
  };
});

import { scriptedModel } from "./mock";
import { turnHarness } from "./test/turn-harness";
import { runChatTurn } from "./turn";

const h = turnHarness();

describe("a reply that could not be saved (spec D)", () => {
  it("the stream ends with a data-unsaved part, and the lock is released", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    failSave.on = true;
    try {
      const res = await runChatTurn(h.deps(scriptedModel([{ text: "Hello there." }])), h.caller, h.body("Hi"));
      const sse = await res.text();
      await h.settle();
      expect(sse).toContain('"type":"data-unsaved"');
      expect(sse.lastIndexOf("data-unsaved")).toBeGreaterThan(sse.indexOf("Hello there."));
      expect((await h.messages()).filter((m) => m.role === "assistant")).toHaveLength(0);
    } finally {
      failSave.on = false;
      vi.restoreAllMocks();
    }
  });

  it("a saved reply sends no such part", async () => {
    const res = await runChatTurn(h.deps(scriptedModel([{ text: "Hello there." }])), h.caller, h.body("Hi"));
    const sse = await res.text();
    await h.settle();
    expect(sse).not.toContain("data-unsaved");
    expect((await h.messages()).filter((m) => m.role === "assistant")).toHaveLength(1);
  });
});
