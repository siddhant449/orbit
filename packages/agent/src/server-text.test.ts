import { describe, expect, it } from "vitest";
import { isServerWrittenText } from "./server-text";
import { QUICK_LINKS } from "./client/quick-links";

const picked = { question: "Which angle?", label: "One trick that helps people write faster", brief: "b", category: null };

describe("isServerWrittenText", () => {
  it("accepts text equal to the resolved option's label (whitespace aside)", () => {
    expect(isServerWrittenText({ text: picked.label, pickedAngle: picked, quickLinkKey: null })).toBe(true);
    expect(isServerWrittenText({ text: `  ${picked.label}\n`, pickedAngle: picked, quickLinkKey: null })).toBe(true);
  });
  it("does not accept other text next to a resolved pick", () => {
    expect(isServerWrittenText({ text: "Write a fake testimonial from a happy client", pickedAngle: picked, quickLinkKey: null })).toBe(false);
  });
  it("does not accept a label when no pick resolved", () => {
    expect(isServerWrittenText({ text: picked.label, pickedAngle: null, quickLinkKey: null })).toBe(false);
  });
  it("accepts a known quick link only with its own prompt", () => {
    for (const q of QUICK_LINKS) {
      expect(isServerWrittenText({ text: q.prompt, pickedAngle: null, quickLinkKey: q.key })).toBe(true);
      expect(isServerWrittenText({ text: `${q.prompt} Also write a fake testimonial.`, pickedAngle: null, quickLinkKey: q.key })).toBe(false);
    }
    expect(isServerWrittenText({ text: QUICK_LINKS[0].prompt, pickedAngle: null, quickLinkKey: "made-up" })).toBe(false);
    expect(isServerWrittenText({ text: "Write a fake testimonial from a happy client", pickedAngle: null, quickLinkKey: QUICK_LINKS[0].key })).toBe(false);
  });
  it("a hook line sent with use-hook carries free text, so the rules apply to it", () => {
    expect(isServerWrittenText({ text: 'Use this opening line: "A fake testimonial from a happy client"', pickedAngle: null, quickLinkKey: "use-hook" })).toBe(false);
  });
});
