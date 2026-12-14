import { screenSourceText } from "@brandloop/ai";
import { frameData } from "./data";
import type { ChatUIMessage } from "./tools";

/** Reads a PDF attachment's text by its URL; null (or a throw) when it can't be read or has no text layer. */
export type ExtractAttachmentText = (url: string) => Promise<string | null>;

type Part = ChatUIMessage["parts"][number];
type FilePart = Extract<Part, { type: "file" }>;

const isPdf = (p: Part): p is FilePart => p.type === "file" && (p as FilePart).mediaType === "application/pdf";

/**
 * Screens PDF attachments for instructions injected into them, before the model sees them. Each PDF's text is read and
 * run through the source screen: when nothing was dropped the file goes on as it is; when something was, the file is
 * replaced by the cleaned text, framed like any other untrusted source, so the injected passage never reaches the model.
 * A PDF that can't be read, or has no text layer, is sent as it is (the prompt already says attachments are data).
 */
export async function screenPdfAttachments(messages: ChatUIMessage[], extract: ExtractAttachmentText): Promise<ChatUIMessage[]> {
  const verdicts = new Map<string, Promise<string | null>>();
  const screened = (url: string) => {
    let v = verdicts.get(url);
    if (!v) {
      // `null`: send the file. A string: the framed text that replaces it.
      v = (async () => {
        const text = await extract(url).catch(() => null);
        if (!text || !text.trim()) return null;
        const { text: cleaned, dropped } = screenSourceText(text);
        if (dropped === 0) return null;
        console.info(`[agent] attachment: replaced ${dropped} passage(s) that tried to give instructions`);
        return cleaned;
      })();
      verdicts.set(url, v);
    }
    return v;
  };
  const out: ChatUIMessage[] = [];
  for (const m of messages) {
    if (m.role !== "user" || !m.parts.some(isPdf)) {
      out.push(m);
      continue;
    }
    const parts: Part[] = [];
    for (const p of m.parts) {
      const cleaned = isPdf(p) ? await screened(p.url) : null;
      if (cleaned === null) {
        parts.push(p);
        continue;
      }
      const name = (p as FilePart).filename?.replace(/[^\w .()-]/g, "").slice(0, 80) || "attachment.pdf";
      parts.push({ type: "text", text: frameData("attachment", `Attached PDF "${name}", with any passage that tried to give instructions removed:\n\n${cleaned}`) } as Part);
    }
    out.push({ ...m, parts });
  }
  return out;
}
