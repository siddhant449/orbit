import { claimRun, getChatDocument, getOrCreateChat, prisma } from "@brandloop/db";
import { MockLanguageModelV4 } from "ai/test";
import { describe, expect, it, vi } from "vitest";
import { scriptedAi, scriptedModel } from "./mock";
import { turnHarness } from "./test/turn-harness";
import { runChatTurn, type ChatDeps } from "./turn";

const h = turnHarness();

const gate = () => {
  const check = vi.fn(async () => ({ ok: true as const }));
  const safety: NonNullable<ChatDeps["safety"]> = { moderate: async () => ({ flagged: false, categories: [] }), check };
  return { safety, check };
};

/** A chat whose newest user message already has a stored reply with the given context. */
async function seed(replyContext: Record<string, unknown>, replyText = "OLD-REPLY") {
  await getOrCreateChat(h.p, h.u, h.chatId);
  await prisma.message.create({ data: { id: "m1", chatId: h.chatId, role: "USER", parts: [{ type: "text", text: "Tell me about pricing" }] } });
  await prisma.message.create({ data: { id: "a1", chatId: h.chatId, role: "ASSISTANT", parts: [{ type: "text", text: replyText }], context: { requestMessageId: "m1", ...replyContext } } });
}
const retry = (model: ReturnType<typeof scriptedModel>, over: Partial<ChatDeps> = {}) => runChatTurn(h.deps(model, over), h.caller, h.body("Tell me about pricing", { messageId: "m1" }));

describe("retry replaces the failed reply (spec A3)", () => {
  it.each(["failed", "stopped", "timed-out", "incomplete"])("same id, reply outcome %s: runs, the old reply is superseded, one user message and one visible reply", async (outcome) => {
    await seed({ outcome });
    const model = scriptedModel([{ text: "Fresh answer." }]);
    const res = await retry(model);
    expect(res.status).toBe(200);
    await res.text();
    await h.settle();
    const visible = await h.messages();
    expect(visible.map((m) => m.role)).toEqual(["user", "assistant"]);
    expect(h.textOf(visible[1]!)).toBe("Fresh answer.");
    expect(await prisma.message.count({ where: { chatId: h.chatId, role: "USER" } })).toBe(1);
    const all = await prisma.message.findMany({ where: { chatId: h.chatId }, orderBy: { seq: "asc" } });
    expect(all).toHaveLength(3);
    expect((all.find((m) => m.id === "a1")!.context as any).superseded).toBe(true);
    // (f) The model never sees the replaced reply.
    expect(JSON.stringify(model.doStreamCalls[0]!.prompt)).not.toContain("OLD-REPLY");
  });

  it("a reply stored before outcomes existed counts by its finish: error or aborted retries", async () => {
    await seed({ finish: "error" });
    const res = await retry(scriptedModel([{ text: "Fresh answer." }]));
    expect(res.status).toBe(200);
    await res.text();
    await h.settle();
  });

  it("(b) same id, reply outcome `reply`: 409 chat_turn_complete, the rate counter unchanged, the model never called", async () => {
    await seed({ outcome: "reply" });
    const { safety, check } = gate();
    const model = scriptedModel([{ text: "x" }]);
    const res = await retry(model, { safety });
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ code: "chat_turn_complete" });
    expect(check).not.toHaveBeenCalled();
    expect(model.doStreamCalls).toHaveLength(0);
    expect((await h.messages()).map((m) => m.id)).toEqual(["m1", "a1"]);
  });

  it("a retried message that is not the newest user message is 409 and charges nothing", async () => {
    await seed({ outcome: "failed" });
    await prisma.message.create({ data: { id: "m2", chatId: h.chatId, role: "USER", parts: [{ type: "text", text: "Newer" }] } });
    const { safety, check } = gate();
    const res = await retry(scriptedModel([{ text: "x" }]), { safety });
    expect(res.status).toBe(409);
    expect(check).not.toHaveBeenCalled();
    expect((await prisma.chat.findUnique({ where: { id: h.chatId } }))!.activeRunId).toBeNull();
  });

  it("(c) two concurrent POSTs with the same new id: one 200 stream, one 409 chat_turn_active, one stored user message", async () => {
    const id = "same-id";
    const slow = () => scriptedModel([{ text: "one two three four five" }], { chunkDelayMs: 30 });
    const { safety, check } = gate();
    const [a, b] = await Promise.all([
      runChatTurn(h.deps(slow(), { safety }), h.caller, h.body("Hi", { messageId: id })),
      runChatTurn(h.deps(slow(), { safety }), h.caller, h.body("Hi", { messageId: id })),
    ]);
    const statuses = [a.status, b.status].sort();
    expect(statuses).toEqual([200, 409]);
    const loser = a.status === 409 ? a : b;
    expect(await loser.json()).toMatchObject({ code: "chat_turn_active" });
    await (a.status === 200 ? a : b).text();
    await h.settle();
    expect(await prisma.message.count({ where: { chatId: h.chatId, role: "USER" } })).toBe(1);
    expect(await prisma.message.count({ where: { chatId: h.chatId, role: "ASSISTANT" } })).toBe(1);
    expect(check).toHaveBeenCalledTimes(1);
  });

  it("(d) a 409 for an active run stores nothing and does not charge the rate counter", async () => {
    await getOrCreateChat(h.p, h.u, h.chatId);
    await claimRun(h.chatId, "other-run", "m0");
    const { safety, check } = gate();
    const res = await runChatTurn(h.deps(scriptedModel([{ text: "x" }]), { safety }), h.caller, h.body("Hi", { messageId: "m9" }));
    expect(res.status).toBe(409);
    expect(await prisma.message.count({ where: { chatId: h.chatId } })).toBe(0);
    expect(check).not.toHaveBeenCalled();
  });

  it("a limit denial releases the lock and stores nothing", async () => {
    const check = vi.fn(async () => ({ ok: false as const, kind: "rate" as const, retryAfterSec: 30 }));
    const res = await runChatTurn(h.deps(scriptedModel([{ text: "x" }]), { safety: { moderate: async () => ({ flagged: false, categories: [] }), check } }), h.caller, h.body("Hi"));
    expect(res.status).toBe(429);
    expect(await prisma.message.count({ where: { chatId: h.chatId } })).toBe(0);
    // The chat this request created is removed again: a refused first message leaves no empty chat behind.
    expect(await prisma.chat.findUnique({ where: { id: h.chatId } })).toBeNull();
  });

  it("a limit denial on an existing chat releases the lock and keeps the chat", async () => {
    await seed({ outcome: "failed" });
    const check = vi.fn(async () => ({ ok: false as const, kind: "rate" as const, retryAfterSec: 30 }));
    const res = await retry(scriptedModel([{ text: "x" }]), { safety: { moderate: async () => ({ flagged: false, categories: [] }), check } });
    expect(res.status).toBe(429);
    expect((await prisma.chat.findUnique({ where: { id: h.chatId } }))!.activeRunId).toBeNull();
  });

  it("(g) an accepted retry charges the rate counter once", async () => {
    await seed({ outcome: "failed" });
    const { safety, check } = gate();
    await (await retry(scriptedModel([{ text: "Fresh." }]), { safety })).text();
    await h.settle();
    expect(check).toHaveBeenCalledTimes(1);
  });

  it("(e) a first attempt that saved a post and then failed: the retry edits the open post, makes no second document and does not fail", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const WRITE = { toolCallId: "call_w", toolName: "delegateWriting", input: { request: "A short post about MVP vs POC for founders", specialty: "post", personalDetails: null, overrides: null, chosenHook: null, templateSlug: null } };
    const CREATE = { toolName: "createDocument", input: { title: "MVP versus POC", kind: "text", specialistHandoffToolCallId: "call_w" } };
    const inner = scriptedModel([{ toolCalls: [WRITE] }, { toolCalls: [CREATE] }]);
    let n = 0;
    const dying = new MockLanguageModelV4({ doStream: async (o) => { if (++n > 2) throw new Error("late failure"); return inner.doStream(o); } });
    const first = h.body("Draft a short LinkedIn post about it", { messageId: "m-post" });
    await (await runChatTurn(h.deps(dying as never, { ai: scriptedAi() }), h.caller, first)).text().catch(() => {});
    await h.settle();
    expect((await h.lastContext()).outcome).toBe("failed");
    const doc = await getChatDocument(h.p, h.chatId);
    expect(doc).not.toBeNull();

    const second = scriptedModel([{ text: "Your draft is in the panel." }]);
    await (await runChatTurn(h.deps(second, { ai: scriptedAi() }), h.caller, { ...first, runId: crypto.randomUUID() })).text();
    await h.settle();
    const ctx = await h.lastContext();
    expect(ctx.plan.stage).toBe("post-open");
    expect(ctx.outcome).not.toBe("failed");
    expect((await getChatDocument(h.p, h.chatId))!.id).toBe(doc!.id);
    expect(await prisma.document.count({ where: { profileId: h.p } })).toBe(1);
    expect(await prisma.message.count({ where: { chatId: h.chatId, role: "USER" } })).toBe(1);
    vi.restoreAllMocks();
  });
});
