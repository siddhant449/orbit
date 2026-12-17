import { createNotification, listEndingChallenges } from "@brandloop/db";
import { featureFlags, type FeatureId } from "@/lib/features";

/** The daily run's challenge step: "Your challenge ends in 3 days", once per challenge (the dedupeKey is the enrollment). */
/** Does nothing while the challenge is switched off in lib/features.ts. */
export async function challengeEndingHook({ now, flags = featureFlags() }: { now: Date; flags?: Record<FeatureId, boolean> }): Promise<void> {
  if (!flags.challenge) return;
  for (const c of await listEndingChallenges(now, 3)) {
    await createNotification(c.profileId, {
      kind: "CHALLENGE_ENDING",
      title: "Your challenge ends in 3 days",
      href: "/challenge",
      dedupeKey: `challenge-ending:${c.enrollmentId}`,
    });
  }
}
