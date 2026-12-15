import { prisma } from "@brandloop/db";

export const HEALTH_TIMEOUT_MS = 5_000;

/** One cheap query, bounded in time so a hung database answers "not ok" instead of hanging the check. */
export async function checkHealth(
  ping: () => Promise<unknown> = () => prisma.$queryRaw`SELECT 1`,
  timeoutMs = HEALTH_TIMEOUT_MS,
): Promise<{ ok: boolean }> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      ping(),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error("timeout")), timeoutMs);
      }),
    ]);
    return { ok: true };
  } catch {
    return { ok: false };
  } finally {
    clearTimeout(timer);
  }
}
