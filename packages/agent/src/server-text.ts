import { QUICK_LINKS } from "./client/quick-links";
import type { PickedAngle } from "./tools/options";

const squash = (s: string) => s.replace(/\s+/g, " ").trim();

/**
 * Whether the message text was written by the server's own catalogue, so the user-text keyword rules may be skipped
 * (moderation still runs). This is a server fact, never the request's say-so: `optionPick`, `quickLinkKey` and `uiAction`
 * come from the browser, so each only counts when the text matches what the server knows it to be.
 *
 * - an option pick: the pick resolved against the stored picker AND the text is that option's label (what the client sends);
 * - a quick link: the key is in the catalogue AND the text is that link's prompt;
 * - a UI action: none carries a fixed text today. "use-hook" wraps a hook line the user chose and "Here are my answers:"
 *   carries what the user typed, so the rules apply to both.
 */
export function isServerWrittenText(input: { text: string; pickedAngle: Pick<PickedAngle, "label"> | null; quickLinkKey: string | null }): boolean {
  const text = squash(input.text);
  if (!text) return false;
  if (input.pickedAngle && squash(input.pickedAngle.label) === text) return true;
  const link = input.quickLinkKey ? QUICK_LINKS.find((q) => q.key === input.quickLinkKey) : undefined;
  return Boolean(link && squash(link.prompt) === text);
}
