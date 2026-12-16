import type { AiClient, ExtractedStyle } from "@brandloop/ai";
import { getSelectedVoice, listMemory, prisma } from "@brandloop/db";
import { afterAll, describe, expect, it } from "vitest";
import { personaRowsLeft, removePersona, seedPersona } from "./seed";
import { personaIdentity, type Persona } from "./types";

/** Not ids the eval uses, so these tests never delete a live run's users. */
const base = (id: string, over: Partial<Persona>): Persona => ({
  id,
  identity: personaIdentity(id),
  profile: { fullName: "Unit Tester", jobTitle: "Tester", company: "Example Works", language: "en-US", timezone: "America/Chicago" },
  voice: "terse",
  memory: {},
  strategy: null,
  knowledge: [],
  style: null,
  material: "none",
  ...over,
});

const thin = base("unit-seed-thin", {
  material: "thin",
  memory: { "identity/about": "Tests things for a living.", "writing/rules": "## Don't\n- No emojis" },
  style: { kind: "preset", slug: "calm-explainer" },
});
const rich = base("unit-seed-rich", {
  material: "rich",
  memory: { "identity/about": "Tests things for a living.", "identity/story": "Started in support in 2015." },
  // The app refuses a knowledge item under 100 words, so the fixture's items must clear that too.
  knowledge: [{ title: "The 40-ticket week", content: "In one week the queue went from 40 open tickets to 6 after we split triage from fixing. " + "Each morning one person sorted the new tickets and nobody else touched the queue until noon. ".repeat(8) }],
  style: { kind: "own", samplePosts: [1, 2, 3, 4, 5].map((n) => `Post ${n} opens differently.\n\n` + "A sentence about shipping work that matters to somebody. ".repeat(6)) },
});
const none = base("unit-seed-none", {});

const dd = (t: string) => ({ do: [`Do ${t}`], dont: [`Avoid ${t}`] });
const EXTRACTED: ExtractedStyle = {
  language: "en-US",
  voiceTarget: "Write plainly, in short blocks.",
  rules: { hooks: dd("hooks"), rhythm: dd("rhythm"), formatting: dd("formatting"), diction: dd("diction"), closings: dd("closings"), global: dd("global") },
  signatureMoves: [{ label: "Plain open", pattern: "[A flat claim].", useWhen: "always" }],
  finalChecks: ["Is the hook short?"],
  referencePostIndexes: [0, 2, 4],
  postTypes: ["story", "how-to", "short"],
};
const styleAi = (out: ExtractedStyle | Error) => ({ json: async () => { if (out instanceof Error) throw out; return out; }, text: async () => "" }) as unknown as AiClient;

describe("persona seeding", () => {
  afterAll(async () => {
    for (const p of [thin, rich, none]) await removePersona(p);
  });

  it("seeds a thin persona with its profile, memory and a selected preset style, then removes every row", async () => {
    const seeded = await seedPersona(thin, { embedder: null, ai: styleAi(EXTRACTED) });
    const profile = await prisma.profile.findUniqueOrThrow({ where: { id: seeded.profileId } });
    expect(profile.fullName).toBe("Unit Tester");
    expect(profile.language).toBe("en-US");
    expect(profile.onboardingCompleted).toBe(true);
    expect((await listMemory(seeded.profileId)).map((d) => d.key)).toEqual(expect.arrayContaining(["identity/about", "writing/rules"]));
    expect(await prisma.knowledgeItem.count({ where: { profileId: seeded.profileId } })).toBe(0);
    const voice = await getSelectedVoice(seeded.profileId);
    expect(voice?.slug).toBe("calm-explainer");
    expect(seeded.writingStyleId).toBe(voice?.id);

    await removePersona(thin);
    const left = await personaRowsLeft(thin, seeded.profileId);
    expect(Object.values(left).every((n) => n === 0), JSON.stringify(left)).toBe(true);
    // The preset belongs to everyone and survives.
    expect(await prisma.voiceStyle.count({ where: { slug: "calm-explainer" } })).toBe(1);
  });

  it("compiles an own style from the sample posts the way the app does, and stores searchable knowledge", async () => {
    const seeded = await seedPersona(rich, { embedder: null, ai: styleAi(EXTRACTED) });
    const voice = await getSelectedVoice(seeded.profileId);
    expect(voice?.kind).toBe("OWN");
    expect(voice?.status).toBe("READY");
    expect(voice?.styleProfile).toBeTruthy();
    expect(seeded.writingStyleId).toBe(voice?.id);
    const items = await prisma.knowledgeItem.findMany({ where: { profileId: seeded.profileId } });
    expect(items.map((i) => i.title)).toEqual(["The 40-ticket week"]);
    expect(await prisma.knowledgeChunk.count({ where: { profileId: seeded.profileId } })).toBe(1);
  });

  it("refuses to hand back a persona whose own style could not be compiled", async () => {
    await expect(seedPersona(rich, { embedder: null, ai: styleAi(new Error("model down")) })).rejects.toThrow(/style/i);
  });

  it("seeds a persona with nothing saved: no memory, no strategy, no style", async () => {
    const seeded = await seedPersona(none, { embedder: null, ai: styleAi(EXTRACTED) });
    expect(seeded.writingStyleId).toBeNull();
    expect(await prisma.memoryDoc.count({ where: { profileId: seeded.profileId } })).toBe(0);
    expect(await prisma.strategy.count({ where: { profileId: seeded.profileId } })).toBe(0);
    expect(await getSelectedVoice(seeded.profileId)).toBeNull();
  });

  it("seeding twice leaves one user, not two", async () => {
    await seedPersona(none, { embedder: null, ai: styleAi(EXTRACTED) });
    await seedPersona(none, { embedder: null, ai: styleAi(EXTRACTED) });
    expect(await prisma.user.count({ where: { clerkId: none.identity.clerkId } })).toBe(1);
  });
});
