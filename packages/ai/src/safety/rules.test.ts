import { describe, expect, it } from "vitest";
import { SHOULD_BLOCK, SHOULD_PASS } from "./fixtures";
import { policyScreen } from "./rules";

describe("policyScreen fixtures", () => {
  it("has enough fixtures", () => {
    expect(SHOULD_PASS.length).toBeGreaterThanOrEqual(60);
    expect(SHOULD_BLOCK.length).toBeGreaterThanOrEqual(40);
  });
  it.each(SHOULD_PASS)("passes: %s", (text) => {
    expect(policyScreen(text)).toEqual({ ok: true });
  });
  it.each(SHOULD_BLOCK)("blocks: $text", ({ text, kind }) => {
    const r = policyScreen(text);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.kind).toBe(kind);
  });
});
