/**
 * Puts one invented persona into the test database the way a real account would hold it: profile, memory documents,
 * strategy, knowledge with searchable chunks, and a selected writing style. An own style is compiled from the persona's
 * sample posts with the app's own pipeline, so the eval measures the writer against the style the product would build.
 */
import type { AiClient, Embedder } from "@brandloop/ai";
import { createKnowledge, createOwnVoice, ensureAccount, prisma, replaceChunks, saveStrategy, upsertMemory } from "@brandloop/db";
import { assertTestDatabase } from "@brandloop/db/test-db";
import type { Persona } from "./types";

/** Deletes the persona's user, its team and, by cascade, everything under them. Shared preset styles are not touched. */
export async function removePersona(p: Persona): Promise<void> {
  const { clerkId, teamSuffix } = p.identity;
  await assertTestDatabase(prisma);
  await prisma.team.deleteMany({ where: { name: { endsWith: teamSuffix }, memberships: { some: { user: { clerkId } } } } });
  await prisma.user.deleteMany({ where: { clerkId } });
  await prisma.team.deleteMany({ where: { name: { endsWith: teamSuffix }, memberships: { none: {} } } });
}

export type SeededPersona = { userId: string; profileId: string; writingStyleId: string | null };

/** A fresh account for the persona; any earlier one is removed first. Throws if its writing style cannot be set up. */
export async function seedPersona(p: Persona, opts: { embedder: Embedder | null; ai: AiClient }): Promise<SeededPersona> {
  await removePersona(p);
  const acc = await ensureAccount({
    clerkId: p.identity.clerkId,
    email: p.identity.email,
    // First and last name, as a real sign-up gives: the profile is then named like a person, not by a first name alone.
    firstName: p.profile.fullName.split(" ")[0] ?? p.profile.fullName,
    lastName: p.profile.fullName.split(" ").slice(1).join(" ") || undefined,
    teamNameSuffix: p.identity.teamSuffix,
  });
  const profileId = acc.currentProfile!.id;
  await prisma.profile.update({ where: { id: profileId }, data: { ...p.profile, onboardingCompleted: true } });

  for (const [key, content] of Object.entries(p.memory)) await upsertMemory(profileId, key, content, "USER");
  if (p.strategy) await saveStrategy(profileId, p.strategy);

  for (const k of p.knowledge) {
    const item = await createKnowledge(profileId, { type: "TEXT", title: k.title, content: k.content });
    const embedding = opts.embedder ? ((await opts.embedder.embed([`${k.title}\n\n${k.content}`]))[0] ?? null) : null;
    await replaceChunks(profileId, "KNOWLEDGE", item.id, [{ ordinal: 0, title: k.title, text: k.content, embedding }]);
  }

  return { userId: acc.user.id, profileId, writingStyleId: await seedStyle(p, profileId, opts.ai) };
}

async function seedStyle(p: Persona, profileId: string, ai: AiClient): Promise<string | null> {
  if (!p.style) return null;
  if (p.style.kind === "preset") {
    const preset = await prisma.voiceStyle.findFirst({ where: { slug: p.style.slug, kind: "PRESET" } });
    if (!preset) throw new Error(`Preset writing style "${p.style.slug}" is not in this database. Seed the presets first (packages/db prisma/seed-test.ts).`);
    await prisma.profile.update({ where: { id: profileId }, data: { voiceStyleId: preset.id } });
    return preset.id;
  }
  let style;
  try {
    style = await createOwnVoice(ai, profileId, p.style.samplePosts);
  } catch (err) {
    throw new Error(`Could not compile the writing style of ${p.id}: ${err instanceof Error ? err.message : String(err)}`);
  }
  if (style.status !== "READY" || !style.styleProfile) throw new Error(`The writing style of ${p.id} was not compiled (status ${style.status}).`);
  await prisma.profile.update({ where: { id: profileId }, data: { voiceStyleId: style.id } });
  return style.id;
}

/** Rows that would still belong to the persona or the given profile. All zero after `removePersona`. */
export async function personaRowsLeft(p: Persona, profileId: string) {
  const { clerkId, teamSuffix } = p.identity;
  const byProfile = { where: { profileId } };
  const [users, teams, profiles, memoryDocs, strategies, voiceStyles, knowledgeItems, knowledgeChunks, chats, documents] = await Promise.all([
    prisma.user.count({ where: { clerkId } }),
    // Any team named like this persona's, with or without members, so an orphaned team is caught too.
    prisma.team.count({ where: { name: { endsWith: teamSuffix } } }),
    prisma.profile.count({ where: { id: profileId } }),
    prisma.memoryDoc.count(byProfile),
    prisma.strategy.count(byProfile),
    prisma.voiceStyle.count(byProfile),
    prisma.knowledgeItem.count(byProfile),
    prisma.knowledgeChunk.count(byProfile),
    prisma.chat.count(byProfile),
    prisma.document.count(byProfile),
  ]);
  return { users, teams, profiles, memoryDocs, strategies, voiceStyles, knowledgeItems, knowledgeChunks, chats, documents };
}
