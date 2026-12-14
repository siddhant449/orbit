import { getChatDocument } from "@brandloop/db";
import { describe, expect, it } from "vitest";
import { scriptedAi, scriptedModel } from "./mock";
import { createRunRegistry } from "./registry";
import { createDocumentFromHandoff } from "./tools/documents";
import { delegateWritingRun } from "./tools/delegate";
import { fakeAi, testContext } from "./test/fixtures";
import { turnHarness } from "./test/turn-harness";
import { runChatTurn } from "./turn";

const h = turnHarness();

describe("stop that stops (spec A5)", () => {
  it("aborting during a specialist call rejects that call within 100 ms: the signal reaches ai.json", async () => {
    const ctrl = new AbortController();
    let sawSignal = false;
    const ai = fakeAi(
      (call: { abortSignal?: AbortSignal }) =>
        new Promise((_, reject) => {
          sawSignal = Boolean(call.abortSignal);
          call.abortSignal?.addEventListener("abort", () => reject(Object.assign(new Error("aborted"), { name: "AbortError" })), { once: true });
        }),
    );
    const ctx = await testContext({ ai, userText: "Write a post about hiring" });
    const started = delegateWritingRun(ctx, { request: "A short post about hiring", personalDetails: null, overrides: null, chosenHook: null, templateSlug: null }, "call_w", ctrl.signal);
    const settled = started.then(() => "resolved", () => "rejected");
    // Grounding reads the database first; wait until the specialist call is pending.
    for (let i = 0; i < 200 && !sawSignal; i++) await new Promise((r) => setTimeout(r, 50));
    expect(sawSignal).toBe(true);
    const t0 = Date.now();
    ctrl.abort();
    expect(await settled).toBe("rejected");
    expect(Date.now() - t0).toBeLessThan(100);
  });

  it("createDocument called with an already-aborted signal saves nothing", async () => {
    const ctx = await testContext();
    const ctrl = new AbortController();
    ctrl.abort();
    await expect(createDocumentFromHandoff(ctx, { title: "T", kind: "text", specialistHandoffToolCallId: "call_w" }, ctrl.signal)).rejects.toThrow();
    expect(await getChatDocument(ctx.profileId, ctx.chatId)).toBeNull();
  });

  it("a turn stopped after createDocument succeeded keeps that tool part as a success", async () => {
    const WRITE = { toolCallId: "call_w", toolName: "delegateWriting", input: { request: "A short post about MVP vs POC for founders", specialty: "post", personalDetails: null, overrides: null, chosenHook: null, templateSlug: null } };
    const CREATE = { toolName: "createDocument", input: { title: "MVP versus POC", kind: "text", specialistHandoffToolCallId: "call_w" } };
    const reg = createRunRegistry();
    const model = scriptedModel([{ toolCalls: [WRITE] }, { toolCalls: [CREATE] }, { text: "one two three four five six", chunkDelayMs: 400 }], { chunkDelayMs: 5 });
    const res = await runChatTurn(h.deps(model, { ai: scriptedAi(), registry: reg }), h.caller, { ...h.body("Draft a short LinkedIn post about it"), runId: "run-stop-after" });
    const done = res.text().catch(() => {});
    for (let i = 0; i < 100 && !(await getChatDocument(h.p, h.chatId)); i++) await new Promise((r) => setTimeout(r, 30));
    expect(await getChatDocument(h.p, h.chatId)).not.toBeNull();
    reg.abort(h.chatId, "run-stop-after");
    await done;
    await h.settle();
    const last = (await h.messages()).at(-1)!;
    const create = (last.parts as { type: string; state?: string; errorText?: string }[]).find((p) => p.type === "tool-createDocument")!;
    expect(create.state).toBe("output-available");
    expect(create.errorText).toBeUndefined();
    expect((last.context as any).outcome).toBe("stopped");
  });
});
