import { describe, expect, it } from "vitest";
import { durationLabel, parseTrace } from "./admin-turns";

const TRACE = {
  steps: [
    { tool: "delegateWriting", ms: 21_400, result: "ok" },
    { tool: "createDocument", ms: 310, result: "failed" },
  ],
  modelSteps: 3,
  tokens: { input: 9_200, output: 640 },
  ms: 31_000,
  stop: "incomplete",
};

describe("parseTrace", () => {
  it("reads a stored trace from a message's context", () => {
    expect(parseTrace({ outcome: "incomplete", trace: TRACE })).toEqual(TRACE);
  });

  it("returns null for a message stored before traces existed", () => {
    expect(parseTrace({ outcome: "reply", plan: {} })).toBeNull();
    expect(parseTrace(null)).toBeNull();
    expect(parseTrace("text")).toBeNull();
  });

  it("returns null for a malformed trace instead of throwing", () => {
    expect(parseTrace({ trace: { steps: "nope", stop: 4 } })).toBeNull();
    expect(parseTrace({ trace: { ...TRACE, steps: [{ tool: "x", ms: "slow", result: "ok" }] } })).toBeNull();
    expect(parseTrace({ trace: { ...TRACE, steps: [{ tool: "x", ms: 1, result: "exploded" }] } })).toBeNull();
  });

  it("drops anything beyond the known fields, so stray text can never reach the page", () => {
    const parsed = parseTrace({ trace: { ...TRACE, userText: "private", steps: [{ tool: "x", ms: 1, result: "ok", input: "private" }] } });
    expect(JSON.stringify(parsed)).not.toContain("private");
  });
});

describe("durationLabel", () => {
  it("shows milliseconds under a second and seconds above", () => {
    expect(durationLabel(310)).toBe("310 ms");
    expect(durationLabel(21_400)).toBe("21.4 s");
    expect(durationLabel(0)).toBe("0 ms");
  });
});
