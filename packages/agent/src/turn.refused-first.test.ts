import { getChat } from "@brandloop/db";
import { describe, expect, it, vi } from "vitest";
import { scriptedModel } from "./mock";
import { turnHarness } from "./test/turn-harness";
import { runChatTurn } from "./turn";

const h = turnHarness();
const clear = { moderate: async () => ({ flagged: false, categories: [] }) };
const limited = { ...clear, check: async () => ({ ok: false as const, kind: "rate" as const, retryAfterSec: 30 }) };
const open = { ...clear, check: async () => ({ ok: true as const }) };

describe("a refused first message leaves no empty chat", () => {
  it("a 429 on a new chat removes the chat the request created, and the same chat id works afterwards", async () => {
    const res = await runChatTurn(h.deps(scriptedModel([{ text: "Hi." }]), { safety: limited }), h.caller, h.body("Hello"));
    expect(res.status).toBe(429);
    expect(await getChat(h.p, h.chatId)).toBeNull();
    // The client keeps its chat id: sending again after the wait must not hit a ghost row.
    const again = await runChatTurn(h.deps(scriptedModel([{ text: "Hi." }]), { safety: open }), h.caller, h.body("Hello"));
    expect(again.status).toBe(200);
    await again.text();
    await h.settle();
    expect(await getChat(h.p, h.chatId)).not.toBeNull();
  });

  it("a 429 on an existing chat leaves the chat and its messages", async () => {
    const first = await runChatTurn(h.deps(scriptedModel([{ text: "Hi." }]), { safety: open }), h.caller, h.body("Hello"));
    await first.text();
    await h.settle();
    const res = await runChatTurn(h.deps(scriptedModel([{ text: "Hi." }]), { safety: limited }), h.caller, h.body("Again"));
    expect(res.status).toBe(429);
    expect(await getChat(h.p, h.chatId)).not.toBeNull();
    expect((await h.messages()).length).toBe(2);
  });

  it("an unexpected setup failure on a new chat removes it too", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const boom = { ...clear, check: async () => { throw new Error("db down"); } };
    const res = await runChatTurn(h.deps(scriptedModel([{ text: "Hi." }]), { safety: boom }), h.caller, h.body("Hello"));
    expect(res.status).toBe(503);
    expect(await getChat(h.p, h.chatId)).toBeNull();
    vi.restoreAllMocks();
  });
});
