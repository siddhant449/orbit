import { prisma } from "@brandloop/db";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { TurnContext } from "../context";
import { CLAIMS_NOT_CHECKED_LINE } from "../specialists/claims";
import type { HandoffEnvelope, PostWriting } from "../specialists/envelope";
import { cleanup, fakeAi, testContext } from "../test/fixtures";
import type { WriterBlock } from "../writing/render";
import { delegateTools, delegateWritingRun } from "./delegate";

let ctx: TurnContext;
beforeEach(async () => {
  await cleanup();
  ctx = await testContext({ userTexts: ["I want to write about our launch"] });
});
afterAll(async () => {
  await cleanup();
  await prisma.$disconnect();
});

const BAD: WriterBlock[] = [
  { kind: "hook", lines: ["We launched something we are proud of."] },
  { kind: "prose", lines: ['"Orbit doubled our pipeline," said Dana Reyes.'] },
  { kind: "close", lines: ["More soon."] },
];
const GOOD: WriterBlock[] = [
  { kind: "hook", lines: ["We launched something we are proud of."] },
  { kind: "prose", lines: ["The team worked hard on it."] },
  { kind: "close", lines: ["More soon."] },
];
const writer = (blocks: WriterBlock[]) => ({
  summary: "A post.",
  findings: [],
  recommendation: "Create it.",
  missingInput: [],
  confidence: "medium",
  parentAction: "create-document",
  payload: { readiness: "ready", title: "Launch", postType: "story", blocks, facts: [], missingFacts: [], suggestions: [], clarifyingQuestion: null },
});
type Call = { system: string };
const isReview = (c: Call) => c.system.includes("You check a LinkedIn post for claims");
const isRepair = (c: Call) => c.system.includes("You repair one LinkedIn post");
const review = (supported: boolean) => ({ claims: [{ text: 'said Dana Reyes', kind: "quote", supported }] });

const run = async () =>
  (await delegateWritingRun(ctx, { request: "Write a post about our product launch for founders." }, "call_w")) as HandoffEnvelope<PostWriting>;

describe("delegateWriting claims reviewer", () => {
  it("a supported draft is ready after one review", async () => {
    const ai = fakeAi((c: Call) => (isReview(c) ? { claims: [] } : writer(GOOD)));
    ctx.ai = ai;
    const out = await run();
    expect(out.payload.readiness).toBe("ready");
    expect(ai.calls.filter(isReview)).toHaveLength(1);
    expect(ai.calls.filter(isRepair)).toHaveLength(0);
  });

  it("repairs an unsupported claim once, reviews again, and is ready", async () => {
    let reviews = 0;
    const ai = fakeAi((c: Call) => (isReview(c) ? (++reviews === 1 ? review(false) : { claims: [] }) : isRepair(c) ? { blocks: GOOD } : writer(BAD)));
    ctx.ai = ai;
    const out = await run();
    expect(out.payload.readiness).toBe("ready");
    expect(out.payload.draft).not.toContain("Dana Reyes");
    expect(ai.calls.filter(isRepair)).toHaveLength(1);
    expect(ai.calls.filter(isReview)).toHaveLength(2);
  });

  it("still unsupported after the repair: needs-user-input, no draft, nothing saved", async () => {
    const ai = fakeAi((c: Call) => (isReview(c) ? review(false) : isRepair(c) ? { blocks: BAD } : writer(BAD)));
    ctx.ai = ai;
    const out = await run();
    expect(out.payload.readiness).toBe("needs-user-input");
    expect(out.payload.draft).toBe("");
    expect(out.payload.missingFacts?.join(" ")).toContain("said Dana Reyes");
    expect(out.parentAction).toBe("ask-user");
    const { createDocumentFromHandoff } = await import("./documents");
    const { getChatDocument } = await import("@brandloop/db");
    const created = await createDocumentFromHandoff(ctx, { title: "T", kind: "text", specialistHandoffToolCallId: "call_w" });
    expect(created).toMatchObject({ status: "needs-user-input" });
    expect(await getChatDocument(ctx.profileId, ctx.chatId)).toBeNull();
  });

  it("reviewer unavailable with a clean lint: ready, and the findings say the claims were not fully checked", async () => {
    const ai = fakeAi((c: Call) => {
      if (isReview(c)) throw new Error("down");
      return writer(GOOD);
    });
    ctx.ai = ai;
    const out = await run();
    expect(out.payload.readiness).toBe("ready");
    expect(out.findings).toContain(CLAIMS_NOT_CHECKED_LINE);
  });

  it("reviewer unavailable with an unsupported number: needs-user-input", async () => {
    const ai = fakeAi((c: Call) => {
      if (isReview(c)) throw new Error("down");
      return writer([{ kind: "hook", lines: ["We cut churn by 37%."] }, { kind: "close", lines: ["More soon."] }]);
    });
    ctx.ai = ai;
    const out = await run();
    expect(out.payload.readiness).toBe("needs-user-input");
    expect(out.payload.draft).toBe("");
  });
});

describe("delegate tool inputs", () => {
  const writing = { request: "Write a LinkedIn post about what our launch taught us about pricing.", personalDetails: null, overrides: null, chosenHook: null, templateSlug: null };

  it("delegateWriting needs no `specialty`: there is only one kind of writer, so a call without it is valid", () => {
    const schema = delegateTools(ctx).delegateWriting.inputSchema as unknown as { safeParse(v: unknown): { success: boolean } };
    expect(schema.safeParse(writing).success).toBe(true);
    // Older callers and saved transcripts still send it; it is ignored, not rejected.
    expect(schema.safeParse({ ...writing, specialty: "post" }).success).toBe(true);
    expect(schema.safeParse({ ...writing, specialty: "linkedin-post" }).success).toBe(true);
  });

  it("delegateEditing needs no `specialty` either", () => {
    const schema = delegateTools(ctx).delegateEditing.inputSchema as unknown as { shape: Record<string, unknown> };
    expect(Object.keys(schema.shape)).not.toContain("specialty");
  });
});
