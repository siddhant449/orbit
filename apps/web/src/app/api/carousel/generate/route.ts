import { auth } from "@clerk/nextjs/server";
import { createAiClient } from "@brandloop/ai";
import { scriptedAi } from "@brandloop/agent";
import { getSelectedVoice } from "@brandloop/db";
import { getAccount } from "@/lib/account";
import { isMockMode } from "@/lib/chat-deps";
import { GENERATE_LIMIT, makeGenerateHandler } from "@/lib/carousel/api";
import { guardAi } from "@/lib/ai-guard";

// Mock mode (`AI_MOCK_MODEL=1`, dev and e2e only) answers with the scripted slides; otherwise OpenAI behind AiClient.
export const POST = makeGenerateHandler({
  // Checked before getAccount, which would redirect a signed-out request to the sign-in page instead of answering 401.
  session: async () => {
    const { userId } = await auth();
    if (!userId) return { signedIn: false };
    return { signedIn: true, profileId: (await getAccount()).currentProfile?.id ?? null };
  },
  ai: () => (isMockMode() ? scriptedAi() : createAiClient()),
  guard: (profileId) => guardAi(profileId, undefined, "writing", { limit: GENERATE_LIMIT.limit, windowSec: GENERATE_LIMIT.windowSec }),
  voice: async (profileId) => {
    const v = await getSelectedVoice(profileId);
    return v ? { name: v.name, guide: v.guide } : null;
  },
});
