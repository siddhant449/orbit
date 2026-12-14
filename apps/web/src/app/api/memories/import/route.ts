import { NextResponse } from "next/server";
import { importMemories } from "@brandloop/db";
import { getAccount } from "@/lib/account";
import { guardAi } from "@/lib/ai-guard";
import { startJob } from "@/lib/run-job";
import { checkSource } from "@/lib/safety";

export async function POST(request: Request) {
  const { currentProfile } = await getAccount();
  if (!currentProfile) return NextResponse.json({ error: "Create a profile first" }, { status: 400 });

  const body = (await request.json().catch(() => null)) as { text?: unknown } | null;
  const raw = typeof body?.text === "string" ? body.text.trim() : "";
  // Pasted text is source material: a passage that tries to give instructions is replaced before any model reads it.
  const text = checkSource(raw);
  if (!raw) return NextResponse.json({ error: "Paste something to import" }, { status: 400 });
  if (raw.length > 50_000) {
    return NextResponse.json({ error: "That's too long. Keep it under 50,000 characters." }, { status: 400 });
  }

  const unavailable = await guardAi(currentProfile.id, undefined, "memory-learning");
  if (unavailable) return unavailable;

  const { jobId } = await startJob("MEMORY_IMPORT", currentProfile.id, { length: text.length }, (ai) =>
    importMemories(ai, currentProfile.id, text),
  );
  return NextResponse.json({ jobId }, { status: 202 });
}
