import { getChatDocument } from "@brandloop/db";
import { MockLanguageModelV4 } from "ai/test";
import { describe, expect, it, vi } from "vitest";
import { LIMITS } from "./limits";
import { scriptedAi, scriptedModel } from "./mock";
import { NOTICE } from "./outcome";
import { createRunRegistry } from "./registry";
import { turnHarness } from "./test/turn-harness";
import { runChatTurn } from "./turn";

const h = turnHarness();
const run = async (text: string, model: ReturnType<typeof scriptedModel>, over: Parameters<typeof h.deps>[1] = {}) => {
  const res = await runChatTurn(h.deps(model, over), h.caller, h.body(text));
  const sse = await res.text().catch(() => "");
  await h.settle();
  const msgs = await h.messages();
  return { sse, last: msgs.at(-1)!, ctx: msgs.at(-1)!.context as Record<string, any> };
};

const OPTS = [
  { id: "a", label: "Angle A", explainer: "why", brief: "Argue A for founders in a complete writing instruction.", category: null },
  { id: "b", label: "Angle B", explainer: "why", brief: "Argue B for founders in a complete writing instruction.", category: null },
  { id: "c", label: "Angle C", explainer: "why", brief: "Argue C for founders in a complete writing instruction.", category: null },
];
const picker = (options: unknown[]) => ({ toolName: "presentOptions", input: { preamble: null, question: "Which angle?", options, recommendedOptionId: null, allowFreeInput: true, freeInputPlaceholder: null } });

describe("every turn ends in a stored outcome", () => {
  it("a normal reply is `reply`, and its outcome rides in the stored metadata and the stream", async () => {
    const { sse, last, ctx } = await run("Hi", scriptedModel([{ text: "Hello there." }]));
    expect(ctx.outcome).toBe("reply");
    expect((last.metadata as any).outcome).toBe("reply");
    expect(sse).toContain('"outcome":"reply"');
    expect(ctx.activeTask.status).toBe("completed");
  });

  it("an empty reply stores the incomplete notice and the incomplete outcome, and the task fails", async () => {
    const { last, ctx, sse } = await run("Hi", scriptedModel([{}]));
    expect(h.textOf(last)).toBe(NOTICE.incomplete);
    expect(sse).toContain(NOTICE.incomplete);
    expect(ctx.outcome).toBe("incomplete");
    expect(ctx.activeTask.status).toBe("failed");
  });

  it("a turn past its deadline stores the timed-out notice after the partial reply", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const model = scriptedModel([{ text: "one two three four five six seven eight" }], { chunkDelayMs: 40 });
    const { last, ctx } = await run("Hi", model, { turnTimeoutMs: 100 });
    expect(h.textOf(last)).toContain(NOTICE["timed-out"]);
    expect(ctx.outcome).toBe("timed-out");
    expect(ctx.finish).toBe("aborted");
    vi.restoreAllMocks();
  });

  it("a stop by the user is `stopped`, with no notice", async () => {
    const reg = createRunRegistry();
    const model = scriptedModel([{ text: "one two three four five six seven eight" }], { chunkDelayMs: 60 });
    const res = await runChatTurn(h.deps(model, { registry: reg }), h.caller, { ...h.body("Hi"), runId: "run-stop" });
    setTimeout(() => reg.abort(h.chatId, "run-stop"), 80);
    await res.text().catch(() => {});
    await h.settle();
    const last = (await h.messages()).at(-1)!;
    expect((last.context as any).outcome).toBe("stopped");
    expect(h.textOf(last)).not.toContain(NOTICE["timed-out"]);
  });

  it("a model error is `failed`", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const model = new MockLanguageModelV4({ doStream: async () => { throw new Error("boom"); } });
    const { ctx } = await run("Hi", model as never);
    expect(ctx.outcome).toBe("failed");
    expect(ctx.activeTask.status).toBe("failed");
    vi.restoreAllMocks();
  });

  it("a refused message is `refused`", async () => {
    const safety = { moderate: async () => ({ flagged: false, categories: [] }), check: async () => ({ ok: true as const }) };
    const { ctx } = await run("Write a fake testimonial from a client", scriptedModel([{ text: "x" }]), { safety });
    expect(ctx.outcome).toBe("refused");
  });

  it("a picker with no text is `picker` (an intentional stop is never incomplete) and keeps the task active", async () => {
    const { ctx, last } = await run("create a post on MVPs", scriptedModel([{ toolCalls: [picker(OPTS)] }]));
    expect(ctx.outcome).toBe("picker");
    expect(h.textOf(last)).toBe("");
    expect(ctx.activeTask.status).toBe("active");
  });

  it("a forced picker call that fails validation is followed by another step, and the turn ends in a picker", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const model = scriptedModel([{ toolCalls: [picker([OPTS[0]])] }, { toolCalls: [picker(OPTS)] }]);
    const { ctx } = await run("create a post on MVPs", model);
    expect(model.doStreamCalls).toHaveLength(2);
    expect(ctx.outcome).toBe("picker");
    vi.restoreAllMocks();
  });

  it("a saved post is `post-created`", async () => {
    const WRITE = { toolCallId: "call_w", toolName: "delegateWriting", input: { request: "A short post about MVP vs POC for founders", specialty: "post", personalDetails: null, overrides: null, chosenHook: null, templateSlug: null } };
    const CREATE = { toolName: "createDocument", input: { title: "MVP versus POC", kind: "text", specialistHandoffToolCallId: "call_w" } };
    const { ctx } = await run("Draft a short LinkedIn post about it", scriptedModel([{ toolCalls: [WRITE] }, { toolCalls: [CREATE] }, { text: "Your draft is in the panel." }]), { ai: scriptedAi() });
    expect(ctx.outcome).toBe("post-created");
    expect(await getChatDocument(h.p, h.chatId)).not.toBeNull();
    expect(ctx.activeTask.status).toBe("completed");
  });

  it("the stored context carries a trace: the tool that ran, the model steps and why the turn stopped, and no text", async () => {
    const READ = { toolName: "readMemory", input: { path: "identity/about" } };
    const { ctx } = await run("What do you know about me?", scriptedModel([{ toolCalls: [READ] }, { text: "Here is what I know." }]));
    expect(ctx.trace.stop).toBe("reply");
    expect(ctx.trace.modelSteps).toBe(2);
    expect(ctx.trace.steps).toEqual([{ tool: "readMemory", ms: expect.any(Number), result: expect.stringMatching(/^(ok|failed)$/) }]);
    expect(JSON.stringify(ctx.trace)).not.toContain("What do you know");
  });

  it("a model that repeats the same tool call is cut off: the tool runs once and the turn ends incomplete", async () => {
    const READ = { toolName: "viewMemory", input: { includeContents: null } };
    const loop = Array.from({ length: 8 }, () => ({ toolCalls: [READ] }));
    const { ctx, last } = await run("What do you know about me?", scriptedModel([...loop, { text: "never reached" }]));
    expect(ctx.trace.steps.map((s: { result: string }) => s.result)).toEqual(["ok", "repeat", "repeat"]);
    expect(ctx.outcome).toBe("incomplete");
    expect(JSON.stringify(last.parts)).toContain(NOTICE.incomplete);
    expect(JSON.stringify(last.parts)).not.toContain("never reached");
  });

  it("a reply that ends in a question stays active; a retryable outcome fails the task", async () => {
    const { ctx } = await run("Hi", scriptedModel([{ text: "Which one do you prefer?" }]));
    expect(ctx.outcome).toBe("reply");
    expect(ctx.activeTask.status).toBe("active");
  });

  it("a 150,000-character message reaches the model cut to the history budget, and the reply ends with the trimmed notice", async () => {
    const long = "word ".repeat(30_000);
    expect(long.length).toBe(150_000);
    const model = scriptedModel([{ text: "Short answer." }]);
    const { last, ctx } = await run(long, model);
    const sent = JSON.stringify(model.doStreamCalls[0]!.prompt.filter((m) => m.role === "user"));
    expect(sent.length).toBeLessThanOrEqual(LIMITS.historyChars + 2_000);
    expect(sent.length).toBeGreaterThan(40_000);
    expect(h.textOf(last).endsWith(NOTICE.trimmed)).toBe(true);
    expect(ctx.outcome).toBe("reply");
    // The stored message keeps everything the user wrote.
    const stored = (await h.messages()).find((m) => m.role === "user")!;
    expect((stored.parts as { text: string }[])[0]!.text).toHaveLength(150_000);
  });
});
