import { featureFlags } from "@/lib/features";

/** The connector (ChatGPT/Codex) routes answer 404 while the feature is switched off in lib/features.ts. */
export function connectorOffResponse(flags = featureFlags()): Response | null {
  return flags.connector ? null : new Response("Not found", { status: 404 });
}
