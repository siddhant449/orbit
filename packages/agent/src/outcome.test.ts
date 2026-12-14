import { describe, expect, it } from "vitest";
import { classifyOutcome, NOTICE, RETRYABLE, type OutcomeInput } from "./outcome";

const base: OutcomeInput = { finish: "stop", timedOut: false, refused: false, parts: [], finishReason: "stop", stepLimitHit: false };
const text = (t: string) => ({ type: "text", text: t, state: "done" }) as never;
const tool = (name: string, output: unknown, state = "output-available") => ({ type: `tool-${name}`, toolCallId: `c-${name}`, state, input: {}, output }) as never;
const picker = { shown: true, question: "Which angle?", options: [{ id: "a", label: "A" }, { id: "b", label: "B" }] };
const out = (over: Partial<OutcomeInput>) => classifyOutcome({ ...base, ...over });

describe("classifyOutcome", () => {
  it("reply: non-empty text", () => expect(out({ parts: [text("Hello.")] })).toBe("reply"));
  it("picker: a presentOptions result with a valid output", () => expect(out({ parts: [tool("presentOptions", picker)] })).toBe("picker"));
  it("picker: an intentional stop with a picker and no text is a picker, not incomplete", () => {
    expect(out({ parts: [tool("generateIdeas", picker)], finishReason: "tool-calls" })).toBe("picker");
  });
  it("a picker call that failed validation is not a picker", () => {
    expect(out({ parts: [tool("presentOptions", undefined, "output-error")], finishReason: "tool-calls" })).toBe("incomplete");
    expect(out({ parts: [tool("presentOptions", { shown: true, question: "q", options: [{ id: "a" }] })] })).toBe("incomplete");
  });
  it("questions: the writer needs input", () => {
    expect(out({ parts: [tool("delegateWriting", { payload: { readiness: "needs-user-input", missingFacts: ["Who?"] } }), text("A couple of details only you know.")] })).toBe("questions");
  });
  it("post-created and post-edited", () => {
    expect(out({ parts: [tool("createDocument", { success: true, postContent: "x" }), text("Here's your first draft.")] })).toBe("post-created");
    expect(out({ parts: [tool("updateDocument", { success: true, contentChanged: true })] })).toBe("post-edited");
  });
  it("a failed save is not a created post", () => {
    expect(out({ parts: [tool("createDocument", "Failed: nope"), text("Sorry.")] })).toBe("reply");
  });
  it("refused: the input was refused, or the reply was retracted", () => expect(out({ refused: true, parts: [text("I can't help with that.")] })).toBe("refused"));
  it("stopped and timed-out", () => {
    expect(out({ finish: "aborted" })).toBe("stopped");
    expect(out({ finish: "aborted", timedOut: true })).toBe("timed-out");
  });
  it("failed", () => expect(out({ finish: "error", parts: [text("partial")] })).toBe("failed"));
  it("incomplete: finished with no text and no visible result", () => {
    expect(out({ parts: [] })).toBe("incomplete");
    expect(out({ parts: [text("   ")] })).toBe("incomplete");
  });
  it("incomplete: finishReason length with no visible result", () => expect(out({ finishReason: "length", parts: [] })).toBe("incomplete"));
  it("step limit hit with a created post is post-created; with nothing visible it is incomplete", () => {
    expect(out({ stepLimitHit: true, parts: [tool("createDocument", { success: true, postContent: "x" })] })).toBe("post-created");
    expect(out({ stepLimitHit: true, parts: [tool("searchKB", "found")] })).toBe("incomplete");
  });
  it("a card with no text is a visible result", () => expect(out({ parts: [tool("generateHooks", { hooks: [{ text: "x" }] })] })).toBe("reply"));
});

describe("notices and retry", () => {
  it("keeps the fixed copy", () => {
    expect(NOTICE.incomplete).toBe("I didn't manage to finish that. Try again, or tell me a bit more about what you want.");
    expect(NOTICE["timed-out"]).toBe("That took too long, so I stopped. Your post is saved as far as it got. Try again.");
    expect(NOTICE.trimmed).toBe("Your message was very long, so I read only the first part.");
  });
  it("retries only failed, stopped, timed-out and incomplete", () => {
    expect([...RETRYABLE].sort()).toEqual(["failed", "incomplete", "stopped", "timed-out"]);
  });
});
