import { describe, expect, it } from "vitest";
import { fakeAi } from "../test/fixtures";
import { changedSentences, claimsMaterial, reviewClaims } from "./claims";
import type { Grounding } from "./grounding";

const g = (over: Partial<Grounding> = {}) =>
  ({ writingRules: "", identity: "", strategy: "", knowledge: [], research: null, ...over }) as Grounding;

describe("reviewClaims", () => {
  it("is supported when the model lists no unsupported claim", async () => {
    const ai = fakeAi({ claims: [{ text: "3 customers", kind: "number", supported: true }] });
    expect(await reviewClaims(ai, { text: "We had 3 customers.", material: "We had 3 customers." })).toEqual({ status: "supported" });
    expect(ai.calls).toHaveLength(1);
    expect(ai.calls[0]!.model).toBe("extract");
  });

  it("passes the unsupported claims through", async () => {
    const ai = fakeAi({ claims: [{ text: "said Dana", kind: "quote", supported: false }, { text: "40", kind: "number", supported: true }] });
    expect(await reviewClaims(ai, { text: "x", material: "y" })).toEqual({ status: "unsupported", claims: [{ text: "said Dana", kind: "quote" }] });
  });

  it("is unavailable after two failed calls", async () => {
    const ai = fakeAi(() => {
      throw new Error("down");
    });
    expect(await reviewClaims(ai, { text: "x", material: "y" })).toEqual({ status: "unavailable" });
    expect(ai.calls).toHaveLength(2);
  });

  it("retries once and uses the second answer", async () => {
    let n = 0;
    const ai = fakeAi(() => {
      if (++n === 1) throw new Error("blip");
      return { claims: [] };
    });
    expect(await reviewClaims(ai, { text: "x", material: "y" })).toEqual({ status: "supported" });
  });

  it("puts the material in the prompt, and nothing the caller kept out of it", async () => {
    const ai = fakeAi({ claims: [] });
    const orchestratorRequest = "ORCHESTRATOR-ONLY-BRIEF 99 percent";
    await reviewClaims(ai, { text: "The post.", material: claimsMaterial(g(), ["We grew from 3 to 40 customers"]) });
    expect(ai.calls[0]!.prompt).toContain("3 to 40 customers");
    expect(ai.calls[0]!.prompt).not.toContain(orchestratorRequest);
  });
});

describe("claimsMaterial", () => {
  it("keeps the user's own facts from an earlier message", () => {
    const m = claimsMaterial(g(), ["We grew from 3 to 40 customers last year", "now write the post"]);
    expect(m).toContain("3 to 40 customers");
  });
  it("adds knowledge, memory and the research brief", () => {
    const m = claimsMaterial(g({ identity: "IDENT", strategy: "STRAT", writingRules: "RULES", knowledge: [{ id: "k", title: "t", text: "KNOW" }], research: "BRIEF" }), []);
    for (const s of ["IDENT", "STRAT", "RULES", "KNOW", "BRIEF"]) expect(m).toContain(s);
  });
});

describe("changedSentences", () => {
  it("returns only new or changed sentences", () => {
    expect(changedSentences("One. Two. Three.", "One. Two changed. Three. Four.")).toEqual(["Two changed.", "Four."]);
  });
});
