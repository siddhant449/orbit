import { prisma, upsertMemory } from "@brandloop/db";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { PRESET_VOICES } from "../../../db/prisma/presets";
import type { TurnContext } from "../context";
import type { HandoffEnvelope, PostWriting } from "../specialists/envelope";
import { cleanup, fakeAi, testContext } from "../test/fixtures";
import { renderBlocks, type WriterBlock } from "../writing/render";
import { delegateWritingRun } from "./delegate";

let ctx: TurnContext;
beforeEach(async () => {
  await cleanup();
  ctx = await testContext();
});
afterAll(cleanup);

const BLOCKS: WriterBlock[] = [
  { kind: "hook", lines: ["Your first hire is a bet on you."] },
  { kind: "bullets", lines: ["Three things to settle first:", "The problem they own", "What you will decide", "How you will know"] },
  { kind: "close", lines: ["Write the role down before you write the ad."] },
];

const model = (over: Record<string, unknown> = {}, blocks: WriterBlock[] = BLOCKS) => ({
  summary: "A post.",
  findings: [],
  recommendation: "Create it.",
  missingInput: [],
  confidence: "medium",
  parentAction: "create-document",
  payload: { readiness: "ready", title: "First hire", postType: "framework", blocks, facts: [], missingFacts: [], clarifyingQuestion: null, ...over },
});

/** A fake client that answers the claims reviewer with "nothing unsupported" and everything else with `other`. */
const reviewedAi = (other: unknown) => fakeAi((c: { system: string }) => (c.system.includes("You check a LinkedIn post for claims") ? { claims: [] } : other));

const run = async (input: Partial<Parameters<typeof delegateWritingRun>[1]> = {}) =>
  (await delegateWritingRun(ctx, { request: "Write a post about hiring a first engineer for founders.", ...input }, "call_w")) as HandoffEnvelope<PostWriting>;

describe("delegateWriting (writer v2)", () => {
  it("renders the draft and the hook from the blocks on the server", async () => {
    ctx.ai = fakeAi(model());
    const out = await run();
    expect(out.payload.draft).toBe(renderBlocks(BLOCKS, { bullet: "-", numbered: true }));
    expect(out.payload.draft).toContain("Three things to settle first:\n- The problem they own\n- What you will decide");
    expect(out.payload.hook).toBe("Your first hire is a bet on you.");
    expect(out.payload.postType).toBe("framework");
    expect(ctx.handoffs.get("call_w")).toBe(out);
  });

  it("ignores a model override the user did not ask for, and honours one they did", async () => {
    await upsertMemory(ctx.profileId, "writing/rules", "- No emojis", "USER");
    const ai = reviewedAi(model());
    ctx.ai = ai;
    ctx.userText = "draft it";
    await run({ overrides: { allowEmoji: true, allowHashtags: null, allowDashes: null, allowPostscript: null, allowLinks: null } });
    expect(ai.calls[0]!.prompt).toContain("No emoji.");
    expect(ai.calls[0]!.prompt).not.toMatch(/this turn the user asked to allow/i);
    ctx.userText = "draft it and add a couple of emojis this time";
    await run({ overrides: { allowEmoji: true, allowHashtags: null, allowDashes: null, allowPostscript: null, allowLinks: null } });
    const writes = ai.calls.filter((c) => !c.system.includes("You check a LinkedIn post"));
    expect(writes[1]!.prompt).toMatch(/this turn the user asked to allow: emoji/i);
    expect(writes[1]!.prompt).not.toContain("No emoji.");
  });

  it("flags an unsupported number and a first-person claim in the findings", async () => {
    ctx.ai = fakeAi(model({}, [{ kind: "hook", lines: ["We cut churn by 37%."] }, { kind: "prose", lines: ["I hired my first engineer last spring."] }]));
    const out = await run({ personalDetails: "none" });
    const findings = out.findings.join("\n");
    expect(findings).toMatch(/Rule check \(hard\).*37%/);
    expect(findings).toMatch(/personal experience/i);
  });

  it("accepts numbers the user's message supplies", async () => {
    ctx.ai = reviewedAi(model({}, [{ kind: "hook", lines: ["Churn fell by 37%."] }, { kind: "prose", lines: ["It took 90 days."] }]));
    // The user's own message is the material; the orchestrator's request is not.
    ctx.userTexts = ["Write a post about how churn fell by 37% in 90 days after the onboarding rewrite."];
    const out = await run({ request: "Write a post about how churn fell by 37% in 90 days after the onboarding rewrite." });
    expect(out.findings.join("\n")).not.toMatch(/Not in the request/);
  });

  it("passes needs-user-input and the missing facts through", async () => {
    ctx.ai = fakeAi(model({ readiness: "needs-user-input", missingFacts: ["Who was the hire?", "When?"], clarifyingQuestion: "Who was the hire?" }, []));
    const out = await run();
    expect(out.payload.readiness).toBe("needs-user-input");
    expect(out.payload.missingFacts).toEqual(["Who was the hire?", "When?"]);
  });

  it("gives the writer the compiled style and records its profile version", async () => {
    const profile = structuredClone(PRESET_VOICES[0]!.profile);
    profile.signatureMoves.push({ label: "Postscript nudge", pattern: "P.S. [one-line offer]", useWhen: "closing" });
    const style = await prisma.voiceStyle.create({
      data: { profileId: ctx.profileId, kind: "OWN", name: "Mine", guide: "g", styleProfile: profile as never, profileVersion: 2 },
    });
    await upsertMemory(ctx.profileId, "writing/rules", "- Never add a P.S.", "USER");
    const ai = fakeAi(model());
    ctx.ai = ai;
    ctx.selections.writingStyleId = style.id;
    const out = await run();
    expect(out.sourceRevisions.style).toEqual({ voiceStyleId: style.id, profileVersion: 2 });
    const prompt = ai.calls[0]!.prompt;
    expect(prompt).toContain("<style>");
    expect(prompt).toContain(profile.voiceTarget.slice(0, 40));
    expect(prompt).not.toContain("Postscript nudge");
    expect(out.findings.join("\n")).toMatch(/Style rule left out: Postscript nudge/);
  });

  it("returns EXISTING_POST without a model call when the chat already has a post", async () => {
    const ai = fakeAi(model());
    ctx.ai = ai;
    ctx.documentRef.current = { id: "d", title: "T", version: 1, text: "x" };
    expect(await delegateWritingRun(ctx, { request: "Write a post about hiring a first engineer." }, "c")).toMatch(/EXISTING_POST|already/i);
    expect(ai.calls).toHaveLength(0);
  });

  it("polishes the draft: an emoji and a long block are gone, with one model repair, and the envelope says so", async () => {
    await upsertMemory(ctx.profileId, "writing/rules", "- No emojis\n- No walls of text (>3 lines)", "USER");
    const wall = Array.from({ length: 26 }, () => "words").join(" ") + " and a few more words to fill the phone screen";
    const dirty: WriterBlock[] = [{ kind: "hook", lines: ["Hire for the problem \u{1F680}"] }, { kind: "prose", lines: [wall] }, { kind: "close", lines: ["Write the role first."] }];
    const split: WriterBlock[] = [
      { kind: "hook", lines: ["Hire for the problem \u{1F680}"] },
      { kind: "prose", lines: ["words ".repeat(12).trim()] },
      { kind: "prose", lines: ["words ".repeat(12).trim()] },
      { kind: "close", lines: ["Write the role first."] },
    ];
    const ai = fakeAi((call: { system: string }) => (call.system.includes("You repair one LinkedIn post") ? { blocks: split } : model({}, dirty)));
    ctx.ai = ai;
    const out = await run();
    expect(out.payload.draft).not.toMatch(/\u{1F680}/u);
    expect(out.payload.draft.split("\n\n")[1]).toBe("words ".repeat(12).trim());
    expect(out.payload.hook).toBe("Hire for the problem");
    expect(out.findings[0]).toMatch(/^Polished: fixed 2 layout issues$/);
    expect(ai.calls.filter((c) => c.system.includes("You repair"))).toHaveLength(1);
  });

  it("makes no repair call when the draft is clean", async () => {
    const ai = reviewedAi(model());
    ctx.ai = ai;
    const out = await run();
    expect(ai.calls).toHaveLength(2); // the writer and the claims review
    expect(ai.calls.some((c) => c.system.includes("You repair"))).toBe(false);
    expect(out.findings.some((f) => f.startsWith("Polished"))).toBe(false);
  });
});

const BRIEF = {
  window: { start: "2026-10-19", end: "2026-10-22", label: "19-22 Oct" },
  topic: "AI news",
  provider: "fake",
  searchCount: 3,
  reused: false,
  exclusions: [],
  items: [
    { id: "r1", published: "2026-10-21", eventDate: null, claim: "Northwind released a cheaper model.", url: "https://northwind.example/models", publisher: "Northwind", role: "primary" as const },
    { id: "r2", published: "2026-10-20", eventDate: null, claim: "Harbor changed pricing.", url: "https://harbor.example/pricing", publisher: "Harbor", role: "primary" as const },
  ],
};
const RBLOCKS: WriterBlock[] = [
  { kind: "hook", lines: ["Small teams got a cheaper model."] },
  { kind: "prose", lines: ["On 21 October, Northwind released a cheaper model."] },
];

describe("delegateWriting with research (W9)", () => {
  it("shows the writer only the brief, appends a Sources line for cited items and leaves uncited ones out", async () => {
    ctx.research.brief = BRIEF;
    const ai = fakeAi(model({ facts: [{ text: "Northwind released a model on 21 October.", source: "research", ref: "r1" }] }, RBLOCKS));
    ctx.ai = ai;
    const out = await run({ request: "Write a short news post from the research." });
    expect(ai.calls[0]!.prompt).toContain("<research>");
    expect(ai.calls[0]!.prompt).toContain("r1 [21 Oct]");
    expect(out.payload.draft).toMatch(/\n\nSources: Northwind \(21 Oct\) https:\/\/northwind\.example\/models$/);
    expect(out.payload.draft).not.toContain("harbor.example");
    expect(out.findings.join("\n")).not.toMatch(/date that matches no research item/i);
  });

  it("adds no Sources line when the post cites no research item", async () => {
    ctx.research.brief = BRIEF;
    ctx.ai = fakeAi(model({}, RBLOCKS));
    const out = await run({ request: "Write a short news post from the research." });
    expect(out.payload.draft).not.toContain("Sources:");
  });

  it("flags a date no research item has", async () => {
    ctx.research.brief = BRIEF;
    ctx.ai = fakeAi(model({}, [{ kind: "hook", lines: ["Big news."] }, { kind: "prose", lines: ["On 3 October, Northwind released a cheaper model."] }]));
    const out = await run({ request: "Write a short news post from the research." });
    expect(out.findings.join("\n")).toMatch(/date that matches no research item/i);
  });

  it("writes no Sources line without research", async () => {
    ctx.ai = fakeAi(model());
    expect((await run()).payload.draft).not.toContain("Sources:");
  });
});
