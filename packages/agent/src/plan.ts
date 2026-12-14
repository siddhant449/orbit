import type { Route } from "./router";

export type Stage = "refused" | "picked" | "answers" | "new-post-bare" | "new-post-directed" | "ideas" | "post-open" | "chat";

export type TurnPlan = {
  stage: Stage;
  /** The tool the server forces as the first step, or null. */
  firstTool: "researchTopic" | "presentOptions" | null;
  /** The step at which the angles panel is forced (1 when research runs first), or null when no panel is due. */
  anglesStep: 0 | 1 | null;
  /** The tools sent to the model this turn: fixed for the whole turn so the tool list stays a stable cached prefix. */
  activeTools: string[];
  researchRequired: boolean;
  routeSource: "router" | "fallback" | "facts";
};

export type PlanFacts = {
  /** False when the input gate refused the message. */
  verdictOk: boolean;
  /** What the router (or, for a pick, quick link or answers, the detectors) made of the message. Null: nothing known. */
  route: Route | null;
  pickedAngle: boolean;
  answersMessage: boolean;
  hasPost: boolean;
  webSearchEnabled: boolean;
  hasResearchProvider: boolean;
  uiAction: boolean;
  allTools: readonly string[];
  /** Where `route` came from. Default: "router" when there is a route, else "facts". */
  routeSource?: TurnPlan["routeSource"];
  /** The user names research outright (sources, stats, a look-up): keeps `researchTopic` on offer. */
  wantsSources?: boolean;
};

/** The user names research outright: sources, stats, data, a look-up or a search. Kept tight on purpose. */
const RESEARCH_ASK = /\b(?:research|sources?|statistics|stats|data|look(?:ing)? up|look it up|search(?:ing)? (?:for|the web|online)|web search|find (?:me )?(?:some )?(?:stats|statistics|data|sources|numbers|studies|examples)|studies|citations?)\b/i;
export const asksForSources = (text: string): boolean => RESEARCH_ASK.test(text);

const EDIT_TOOLS = ["updateDocument", "proposeDocumentEdits", "getPostVersions", "delegateEditing"];
const NEW_POST_TOOLS = ["delegateWriting", "createDocument", "searchTemplates", "readTemplate"];
const PICKED_DROPS = ["generateIdeas", "generateHooks", "analyzePost", "searchTemplates", "readTemplate"];

/**
 * Per-turn tool gating (token cut). A tool is dropped only when no legitimate flow of this turn can need it.
 *
 * | Server fact (turn start)             | Dropped                                                               |
 * |--------------------------------------|-----------------------------------------------------------------------|
 * | A post is open in this chat          | delegateWriting, createDocument, searchTemplates, readTemplate (one post per chat; edits go through updateDocument) |
 * | No post is open                      | updateDocument, proposeDocumentEdits, getPostVersions, delegateEditing (all need a post) |
 * | An angle or idea was picked (no post)| generateIdeas, generateHooks, analyzePost, searchTemplates, readTemplate (the pick means "write now") |
 * | Ideas request (no post, no pick)     | searchTemplates, readTemplate (ideas never take a template)           |
 * | Not timely, no research ask, no pick, no ideas | researchTopic                                               |
 */
function gatedToolNames(f: { hasPost: boolean; pickedAngle: boolean; ideas: boolean; needsCurrentFacts: boolean; wantsSources: boolean }, all: readonly string[]): string[] {
  const drop = new Set<string>();
  if (f.hasPost) {
    for (const n of NEW_POST_TOOLS) drop.add(n);
  } else {
    for (const n of EDIT_TOOLS) drop.add(n);
    if (f.pickedAngle) for (const n of PICKED_DROPS) drop.add(n);
    else if (f.ideas) for (const n of ["searchTemplates", "readTemplate"]) drop.add(n);
  }
  if (!f.pickedAngle && !f.ideas && !f.needsCurrentFacts && !f.wantsSources) drop.add("researchTopic");
  return all.filter((n) => !drop.has(n));
}

/**
 * The one decision a turn is built from (spec A1). Server facts always win over the route: a picked option is `picked`
 * whatever the router says, and with no post open there are no edit tools whatever the router says. The route only chooses
 * among the stages the facts leave open.
 */
export function resolveTurnPlan(f: PlanFacts): TurnPlan {
  const routeSource = f.routeSource ?? (f.route ? "router" : "facts");
  if (!f.verdictOk) return { stage: "refused", firstTool: null, anglesStep: null, activeTools: [], researchRequired: false, routeSource };

  const route = f.route;
  const intent = route?.intent ?? "other";
  const ideas = intent === "ideas" || Boolean(route?.asksForIdeas);
  const needsCurrentFacts = Boolean(route?.needsCurrentFacts);
  // An angles panel is due for an explicit ask, or for a new post on a bare topic; never after a pick, an answer, or for ideas or hooks.
  const anglesWanted =
    !f.pickedAngle && !f.answersMessage && !ideas && intent !== "hooks" &&
    (f.hasPost ? Boolean(route?.asksForAngles) : Boolean(route?.asksForAngles) || (Boolean(route?.bareTopic) && intent === "new-post"));

  let stage: Stage;
  if (f.pickedAngle) stage = "picked";
  else if (f.answersMessage) stage = "answers";
  else if (f.hasPost) stage = "post-open";
  else if (ideas) stage = "ideas";
  else if (anglesWanted) stage = "new-post-bare";
  else if (intent === "new-post" || intent === "edit-post") stage = "new-post-directed";
  else stage = "chat";

  const activeTools = gatedToolNames({ hasPost: f.hasPost, pickedAngle: f.pickedAngle, ideas, needsCurrentFacts, wantsSources: Boolean(f.wantsSources) }, f.allTools);
  const hasResearchTool = activeTools.includes("researchTopic");
  // Research first when the web is on, a provider exists and the request is about current events. An angle pick is not.
  const researchRequired = f.hasResearchProvider && f.webSearchEnabled && !f.pickedAngle && needsCurrentFacts;
  const researchFirst = researchRequired && hasResearchTool;
  const anglesPanel = anglesWanted && activeTools.includes("presentOptions");
  const anglesStep = anglesPanel ? (researchFirst ? 1 : 0) : null;
  const firstTool = researchFirst ? "researchTopic" : anglesPanel ? "presentOptions" : null;
  return { stage, firstTool, anglesStep, activeTools, researchRequired, routeSource };
}
