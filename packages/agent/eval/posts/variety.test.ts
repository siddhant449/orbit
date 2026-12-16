import { describe, expect, it } from "vitest";
import { openingOverlap, patternOverlap } from "./variety";

const same = Array.from({ length: 5 }, (_, i) => `Most founders get hiring wrong, and it costs them a year of runway.\n\nBody number ${i} goes on about something else entirely.`);
const different = [
  "The queue had 40 open tickets on Monday morning.\n\nBy Friday it had six.",
  "Nobody tells you that a clinic runs on spreadsheets held together by one person.\n\nOurs was called Dana.",
  "Three candidates turned us down in a single week last spring.\n\nEach gave the same reason.",
  "Pricing pages lie by omission, and buyers have learned to read them that way.\n\nHere is what they skip.",
  "A late invoice is rarely about money.\n\nIt is usually about who owns the relationship.",
];

describe("openingOverlap", () => {
  it("is high when every post opens the same way and low when the openings are unrelated", () => {
    expect(openingOverlap(same)).toBeGreaterThan(0.8);
    expect(openingOverlap(different)).toBeLessThan(0.2);
  });

  it("is 0 for fewer than two posts and ignores case and punctuation", () => {
    expect(openingOverlap([])).toBe(0);
    expect(openingOverlap([same[0]!])).toBe(0);
    expect(openingOverlap(["Most founders get hiring wrong, today.", "most founders get hiring wrong today"])).toBe(1);
  });
});

describe("patternOverlap", () => {
  it("is high for posts built from the same sentence shapes and low for posts built differently", () => {
    const formula = (topic: string) => `Most people think ${topic} is easy.\n\nThey are wrong.\n\nHere is what I learned after ten years of doing ${topic} for a living every single day of the week.\n\nIt is not about ${topic}.\n\nIt is about people.`;
    const formulaic = ["hiring", "pricing", "selling", "planning"].map(formula);
    expect(patternOverlap(formulaic)).toBeGreaterThan(0.8);
    expect(patternOverlap(different)).toBeLessThan(0.2);
  });

  it("is 0 for fewer than two posts", () => {
    expect(patternOverlap([different[0]!])).toBe(0);
  });
});
