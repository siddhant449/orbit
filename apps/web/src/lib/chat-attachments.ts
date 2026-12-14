import type { AiClient } from "@brandloop/ai";
import { KNOWLEDGE_LIMITS, extractText } from "@brandloop/knowledge";
import { UPLOAD_PATH_PREFIX } from "@/lib/chat-request";
import { readFile } from "@/lib/storage";

/** Reading a PDF's text never calls a model; the extractor only asks for a client to read images. */
const noModel = {
  json: async () => {
    throw new Error("no model for PDF text");
  },
  text: async () => {
    throw new Error("no model for PDF text");
  },
} as unknown as AiClient;

/**
 * The text of a PDF the user attached in chat, read from our own storage so the turn can screen it for injected
 * instructions. Bounded by the knowledge limits (file size, extracted characters, the parser's own time limit). Null when
 * the file isn't one of ours, is too large, has no text layer or can't be parsed: the file then goes on as it is.
 */
export async function attachmentText(url: string, profileId: string): Promise<string | null> {
  try {
    const path = new URL(url, "http://local.invalid").pathname;
    if (!path.startsWith(UPLOAD_PATH_PREFIX)) return null;
    const file = await readFile(profileId, path.slice(UPLOAD_PATH_PREFIX.length));
    if (!file || file.contentType !== "application/pdf" || file.bytes.length > KNOWLEDGE_LIMITS.documentBytes) return null;
    return await extractText({ kind: "document", buf: file.bytes, mime: "application/pdf" }, { ai: noModel });
  } catch {
    return null;
  }
}
