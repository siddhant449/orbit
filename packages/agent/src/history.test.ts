import { describe, expect, it } from "vitest";
import { OMITTED_OUTPUT, trimLongUserMessage, windowHistory } from "./history";
import type { ChatUIMessage } from "./tools";

let n = 0;
const msg = (role: "user" | "assistant", parts: unknown[]): ChatUIMessage =>
  ({ id: `m${++n}`, role, parts }) as ChatUIMessage;
const text = (role: "user" | "assistant", t: string) => msg(role, [{ type: "text", text: t }]);
const toolPart = (output: unknown) => ({
  type: "tool-searchKB",
  toolCallId: `call_${++n}`,
  state: "output-available",
  input: { query: "pricing", limit: 10 },
  output,
});
const alternating = (count: number) =>
  Array.from({ length: count }, (_, i) => text(i % 2 === 0 ? "user" : "assistant", `message ${i}`));

describe("windowHistory", () => {
  it("keeps the last 24 messages and starts at a user message", () => {
    const out = windowHistory(alternating(40));
    expect(out.length).toBeLessThanOrEqual(24);
    expect(out.length).toBeGreaterThanOrEqual(23);
    expect(out[0]!.role).toBe("user");
    expect((out.at(-1)!.parts[0] as { text: string }).text).toBe("message 39");
  });

  it("starts at a user message even when the cut lands on an assistant", () => {
    const msgs = alternating(41); // 24 from the end lands on an assistant message
    const out = windowHistory(msgs);
    expect(out[0]!.role).toBe("user");
    expect(out.length).toBe(23);
  });

  it("omits tool outputs older than the last 6 messages but keeps inputs", () => {
    const old = msg("assistant", [toolPart("old result text")]);
    const msgs = [text("user", "find pricing"), old, ...alternating(8)];
    const out = windowHistory(msgs);
    const part = out[1]!.parts[0] as { output: unknown; input: unknown; state: string };
    expect(part.output).toBe("[output omitted; call the tool again if you need it]");
    expect(OMITTED_OUTPUT).toBe("[output omitted; call the tool again if you need it]");
    expect(part.input).toEqual({ query: "pricing", limit: 10 });
    expect(part.state).toBe("output-available");
    // the caller's messages are not mutated
    expect((old.parts[0] as { output: unknown }).output).toBe("old result text");
  });

  it("keeps recent tool outputs whole when small", () => {
    const out = windowHistory([text("user", "find"), msg("assistant", [toolPart("fresh result")])]);
    expect((out[1]!.parts[0] as { output: unknown }).output).toBe("fresh result");
  });

  it("truncates a recent 10,000-char tool output to 4,000 chars plus a marker", () => {
    const big = "abcdefghij".repeat(1000);
    const out = windowHistory([text("user", "find"), msg("assistant", [toolPart(big)])]);
    const output = (out[1]!.parts[0] as { output: string }).output;
    expect(output.startsWith(big.slice(0, 4000))).toBe(true);
    expect(output.slice(4000)).toMatch(/^\n\[truncated: 6,000 more characters\]$/);
  });

  it("truncates a large object output as JSON", () => {
    const out = windowHistory([text("user", "find"), msg("assistant", [toolPart({ rows: "x".repeat(9000) })])]);
    const output = (out[1]!.parts[0] as { output: string }).output;
    expect(typeof output).toBe("string");
    expect(output.startsWith('{"rows":"xxx')).toBe(true);
    expect(output).toMatch(/\[truncated: [\d,]+ more characters\]$/);
  });

  it("drops reasoning parts", () => {
    const out = windowHistory([
      text("user", "hi"),
      msg("assistant", [{ type: "reasoning", text: "thinking" }, { type: "text", text: "hello" }]),
    ]);
    expect(out[1]!.parts.map((p) => p.type)).toEqual(["text"]);
  });

  it("drops oldest messages to fit 96,000 chars", () => {
    const msgs = Array.from({ length: 10 }, (_, i) => text(i % 2 === 0 ? "user" : "assistant", "y".repeat(20_000)));
    const out = windowHistory(msgs);
    const size = out.reduce((s, m) => s + JSON.stringify(m.parts).length, 0);
    expect(size).toBeLessThanOrEqual(96_000);
    expect(out[0]!.role).toBe("user");
    expect(out.at(-1)).toEqual(msgs.at(-1));
    expect(out.length).toBe(4); // 4 × ~20k fit; a 5th would pass 96k
  });

  it("honours option overrides", () => {
    expect(windowHistory(alternating(10), { maxMessages: 4 })).toHaveLength(4);
  });

  it("returns an empty window for no messages", () => {
    expect(windowHistory([])).toEqual([]);
  });
});

describe("windowHistory pickers", () => {
  const picker = (id: string) => ({
    type: "tool-generateIdeas",
    toolCallId: id,
    state: "output-available",
    input: { count: 5 },
    output: { shown: true, question: "Which idea?", options: [{ id: "idea-1", label: "One", explainer: "e" }, { id: "idea-2", label: "Two", explainer: "e" }], briefs: { "idea-1": { brief: "SECRET".repeat(900), category: null } } },
  });
  it("keeps the newest picker's options even when far back, and never carries its briefs", () => {
    const msgs = [text("user", "ideas"), msg("assistant", [picker("p1")]), ...alternating(10).map((m, i) => text(i % 2 === 0 ? "user" : "assistant", `later ${i}`))];
    const out = windowHistory(msgs, { fullToolOutputs: 2 });
    const part = out[1]!.parts[0] as { output: { question?: string; briefs?: unknown } };
    expect(part.output.question).toBe("Which idea?");
    expect(JSON.stringify(part.output)).not.toContain("SECRET");
  });
  it("omits an older picker once a newer one exists", () => {
    const msgs = [text("user", "a"), msg("assistant", [picker("p1")]), text("user", "b"), msg("assistant", [picker("p2")]), ...alternating(8)];
    const out = windowHistory(msgs, { fullToolOutputs: 2 });
    expect((out[1]!.parts[0] as { output: unknown }).output).toBe(OMITTED_OUTPUT);
    expect((out[3]!.parts[0] as { output: { question?: string } }).output.question).toBe("Which idea?");
  });
});

describe("trimLongUserMessage (spec A8)", () => {
  it("cuts the newest user message to the history budget and says so", () => {
    const long = text("user", "word ".repeat(40_000));
    const { messages, trimmed } = trimLongUserMessage([text("user", "earlier"), text("assistant", "ok"), long], long.id, { maxChars: 96_000 });
    expect(trimmed).toBe(true);
    const out = messages.at(-1)!;
    expect(JSON.stringify(out.parts).length).toBeLessThanOrEqual(96_000);
    expect(JSON.stringify(out.parts).length).toBeGreaterThan(80_000);
    expect((out.parts[0] as { text: string }).text.startsWith("word word")).toBe(true);
    expect(windowHistory(messages).at(-1)!.id).toBe(long.id);
  });
  it("leaves a message inside the budget alone, and never touches the input", () => {
    const short = text("user", "hello");
    const input = [short];
    const { messages, trimmed } = trimLongUserMessage(input, short.id, { maxChars: 96_000 });
    expect(trimmed).toBe(false);
    expect(messages).toEqual(input);
    const big = text("user", "x".repeat(200_000));
    trimLongUserMessage([big], big.id, { maxChars: 96_000 });
    expect((big.parts[0] as { text: string }).text).toHaveLength(200_000);
  });
  it("keeps non-text parts and shortens the text parts only", () => {
    const m = msg("user", [{ type: "file", mediaType: "image/png", url: "https://x.test/a.png" }, { type: "text", text: "y".repeat(150_000) }]);
    const { messages } = trimLongUserMessage([m], m.id, { maxChars: 96_000 });
    const parts = messages[0]!.parts as { type: string; url?: string; text?: string }[];
    expect(parts[0]!.url).toBe("https://x.test/a.png");
    expect(JSON.stringify(parts).length).toBeLessThanOrEqual(96_000);
  });
});
