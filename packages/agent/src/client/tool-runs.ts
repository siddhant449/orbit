export type ToolGroup<P> = { type: "tool-group"; parts: P[] };

const isTool = (p: { type: string }) => p.type.startsWith("tool-") || p.type === "dynamic-tool";

/**
 * Collapses `min` (default 3) or more consecutive tool parts into one group ("Worked through N steps"). `step-start`
 * markers between tool parts don't break a run; inside a collapsed run they are dropped (they render nothing).
 */
export function collapseToolRuns<P extends { type: string }>(parts: P[], min = 3): (P | ToolGroup<P>)[] {
  const out: (P | ToolGroup<P>)[] = [];
  let i = 0;
  while (i < parts.length) {
    if (!isTool(parts[i]!)) {
      out.push(parts[i]!);
      i++;
      continue;
    }
    // Scan the run: tools and step-starts, ending at the last tool part.
    const tools: P[] = [];
    let j = i;
    let end = i;
    while (j < parts.length && (isTool(parts[j]!) || parts[j]!.type === "step-start")) {
      if (isTool(parts[j]!)) {
        tools.push(parts[j]!);
        end = j;
      }
      j++;
    }
    if (tools.length >= min) out.push({ type: "tool-group", parts: tools });
    else out.push(...parts.slice(i, end + 1));
    i = end + 1;
  }
  return out;
}

type ToolPartState = { type: string; state?: string; errorText?: unknown; output?: unknown };

const INPUT_REJECTED = /^Invalid input for /;
const ranFine = (p: ToolPartState) => p.state === "output-available" && !(typeof p.output === "string" && /^(Failed|Refused):/.test(p.output));

/**
 * Drops a tool call the server rejected for its input (it never ran) when the same tool then ran successfully later in
 * the same message. The model corrected its own call, so there is nothing for the user to act on and showing a failed
 * step beside a finished draft only alarms them. A rejected call that was never retried, or whose retry failed, stays; so
 * does any step that ran and failed. The stored message keeps every part.
 */
export function dropRetriedInputErrors<P extends { type: string }>(parts: P[]): P[] {
  return parts.filter((p, i) => {
    const t = p as ToolPartState;
    if (!isTool(p) || t.state !== "output-error" || typeof t.errorText !== "string" || !INPUT_REJECTED.test(t.errorText)) return true;
    return !parts.slice(i + 1).some((later) => later.type === p.type && ranFine(later as ToolPartState));
  });
}
