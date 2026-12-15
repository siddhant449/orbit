import { describe, expect, it } from "vitest";
import { dropRetriedInputErrors } from "./tool-runs";

const rejected = (name: string) => ({ type: `tool-${name}`, state: "output-error", errorText: `Invalid input for ${name}: request: Required. Fix the input and call it again.` });
const failed = (name: string) => ({ type: `tool-${name}`, state: "output-error", errorText: "That step didn't work." });
const done = (name: string, output: unknown = { ok: true }) => ({ type: `tool-${name}`, state: "output-available", output });
const step = { type: "step-start" };

describe("dropRetriedInputErrors", () => {
  it("drops a call the server rejected for its input when the same tool then ran", () => {
    const parts = [rejected("delegateWriting"), step, done("delegateWriting"), done("createDocument")];
    expect(dropRetriedInputErrors(parts)).toEqual([step, done("delegateWriting"), done("createDocument")]);
  });

  it("keeps a rejected call that was never retried", () => {
    const parts = [rejected("delegateWriting"), { type: "text", text: "Something went wrong." }];
    expect(dropRetriedInputErrors(parts)).toEqual(parts);
  });

  it("keeps a rejected call when the retry failed too", () => {
    const parts = [rejected("delegateWriting"), failed("delegateWriting")];
    expect(dropRetriedInputErrors(parts)).toEqual(parts);
    const refused = [rejected("delegateWriting"), done("delegateWriting", "Failed: the writer timed out.")];
    expect(dropRetriedInputErrors(refused)).toEqual(refused);
  });

  it("keeps a step that ran and failed, even when a later call of the same tool worked", () => {
    const parts = [failed("searchKB"), done("searchKB")];
    expect(dropRetriedInputErrors(parts)).toEqual(parts);
  });

  it("keeps a rejected call when only a different tool ran afterwards", () => {
    const parts = [rejected("delegateWriting"), done("searchKB")];
    expect(dropRetriedInputErrors(parts)).toEqual(parts);
  });
});
