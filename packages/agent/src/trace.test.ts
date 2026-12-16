import { describe, expect, it } from "vitest";
import { classifyToolOutput, createTurnTrace, guardRepeats, REPEAT_RESULT, traceTools } from "./trace";

describe("classifyToolOutput", () => {
  it("reads our failure and refusal prefixes, error objects and successes", () => {
    expect(classifyToolOutput("Failed: x")).toBe("failed");
    expect(classifyToolOutput("Refused: x")).toBe("refused");
    expect(classifyToolOutput({ success: true })).toBe("ok");
    expect(classifyToolOutput({ error: "x" })).toBe("failed");
    expect(classifyToolOutput("EXISTING_POST: one post per chat")).toBe("failed");
    expect(classifyToolOutput("Here is the memory.")).toBe("ok");
  });
});

describe("traceTools", () => {
  it("records one step per call with the tool name, a duration and the class of its output", async () => {
    const trace = createTurnTrace();
    const tools = traceTools({ readMemory: { description: "d", execute: async () => "Failed: nope" } }, trace);
    await tools.readMemory.execute();
    const out = trace.finish("reply");
    expect(out.steps).toHaveLength(1);
    expect(out.steps[0]).toMatchObject({ tool: "readMemory", result: "failed" });
    expect(out.steps[0]!.ms).toBeGreaterThanOrEqual(0);
  });

  it("records a throwing tool as failed and rethrows the same error", async () => {
    const trace = createTurnTrace();
    const boom = new Error("boom");
    const tools = traceTools({ x: { execute: async () => { throw boom; } } }, trace);
    await expect(tools.x.execute()).rejects.toBe(boom);
    expect(trace.finish("failed").steps).toEqual([expect.objectContaining({ tool: "x", result: "failed" })]);
  });

  it("leaves a tool without an execute function untouched", () => {
    const trace = createTurnTrace();
    const tool = { description: "provider tool" };
    expect(traceTools({ t: tool }, trace).t).toBe(tool);
  });
});

describe("createTurnTrace", () => {
  it("sums tokens over model steps, counts them, and keeps the stop reason and total time", () => {
    let t = 1_000;
    const trace = createTurnTrace(() => t);
    trace.recordModelStep({ inputTokens: 100, outputTokens: 20 });
    trace.recordModelStep({ inputTokens: 50, outputTokens: 5 });
    trace.recordModelStep(undefined);
    t = 4_500;
    const out = trace.finish("reply");
    expect(out).toMatchObject({ stop: "reply", modelSteps: 3, tokens: { input: 150, output: 25 }, ms: 3_500 });
  });

  it("keeps at most 40 steps", () => {
    const trace = createTurnTrace();
    for (let i = 0; i < 45; i++) trace.recordTool("t", 1, "ok");
    expect(trace.finish("reply").steps).toHaveLength(40);
  });

  it("records an invalid tool input as its own class, with no duration", () => {
    const trace = createTurnTrace();
    trace.recordInvalidInput("delegateWriting");
    expect(trace.finish("reply").steps).toEqual([{ tool: "delegateWriting", ms: 0, result: "invalid-input" }]);
  });

  it("holds nothing but tool names, numbers and classes", async () => {
    const trace = createTurnTrace();
    const tools = traceTools({ save: { execute: async (_input: unknown) => ({ success: true, secret: "the user's text" }) } }, trace);
    await tools.save.execute({ text: "private words" });
    expect(JSON.stringify(trace.finish("reply"))).not.toMatch(/private words|the user's text/);
  });
});

describe("guardRepeats", () => {
  const counted = (result: unknown = { success: true }) => {
    let runs = 0;
    return { tool: { execute: async (_input: unknown) => (runs++, result) }, runs: () => runs };
  };

  it("refuses a second identical call without running the tool, and counts it", async () => {
    const c = counted();
    const state = { repeats: 0 };
    const tools = guardRepeats({ readMemory: c.tool }, state);
    expect(await tools.readMemory.execute({ path: "identity/about" })).toEqual({ success: true });
    expect(await tools.readMemory.execute({ path: "identity/about" })).toBe(REPEAT_RESULT);
    expect(c.runs()).toBe(1);
    expect(state.repeats).toBe(1);
  });

  it("runs the same tool again when the input differs", async () => {
    const c = counted();
    const state = { repeats: 0 };
    const tools = guardRepeats({ readMemory: c.tool }, state);
    await tools.readMemory.execute({ path: "identity/about" });
    await tools.readMemory.execute({ path: "identity/story" });
    expect(c.runs()).toBe(2);
    expect(state.repeats).toBe(0);
  });

  it("lets a call that failed the first time be retried", async () => {
    const c = counted("Failed: something went wrong running readMemory.");
    const state = { repeats: 0 };
    const tools = guardRepeats({ readMemory: c.tool }, state);
    await tools.readMemory.execute({ path: "x" });
    await tools.readMemory.execute({ path: "x" });
    expect(c.runs()).toBe(2);
    expect(state.repeats).toBe(0);
  });

  it("allows the same read again after a different call succeeded in between", async () => {
    const read = counted();
    const write = counted();
    const state = { repeats: 0 };
    const tools = guardRepeats({ readMemory: read.tool, updateMemory: write.tool }, state);
    await tools.readMemory.execute({ path: "x" });
    await tools.updateMemory.execute({ path: "x", content: "new" });
    await tools.readMemory.execute({ path: "x" });
    expect(read.runs()).toBe(2);
    expect(state.repeats).toBe(0);
  });

  it("refuses the same call issued twice at once", async () => {
    const c = counted();
    const state = { repeats: 0 };
    const tools = guardRepeats({ generateHooks: c.tool }, state);
    const [a, b] = await Promise.all([tools.generateHooks.execute({ topic: "t" }), tools.generateHooks.execute({ topic: "t" })]);
    expect([a, b]).toContain(REPEAT_RESULT);
    expect(c.runs()).toBe(1);
  });

  it("is recorded in the trace as a repeat when traced on the outside", async () => {
    const c = counted();
    const trace = createTurnTrace();
    const tools = traceTools(guardRepeats({ readMemory: c.tool }, { repeats: 0 }), trace);
    await tools.readMemory.execute({ path: "x" });
    await tools.readMemory.execute({ path: "x" });
    expect(trace.finish("incomplete").steps.map((s) => s.result)).toEqual(["ok", "repeat"]);
  });
});

describe("guardRepeats counting", () => {
  const ok = () => ({ execute: async (_input: unknown) => ({ success: true }) });

  it("counts refusals per call: two different calls refused once each are not a loop, one call refused twice is", async () => {
    const state = { repeats: 0 };
    const tools = guardRepeats({ searchKB: ok(), readKB: ok() }, state);
    // The model sometimes sends the same call twice in one step.
    await Promise.all([tools.searchKB.execute({ q: "pricing" }), tools.searchKB.execute({ q: "pricing" })]);
    await Promise.all([tools.readKB.execute({ id: "k1" }), tools.readKB.execute({ id: "k1" })]);
    expect(state.repeats).toBe(1);
    await tools.readKB.execute({ id: "k1" });
    expect(state.repeats).toBe(2);
  });
});
