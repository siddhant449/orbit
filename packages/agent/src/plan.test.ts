import { describe, expect, it } from "vitest";
import { asksForSources, resolveTurnPlan, type Stage } from "./plan";
import { detectRoute, type Route } from "./router";

const ALL = [
  "viewMemory", "readMemory", "searchMemory", "saveMemory", "searchKB", "readKB", "presentOptions",
  "delegateWriting", "createDocument", "delegateEditing", "updateDocument", "proposeDocumentEdits", "getPostVersions",
  "generateHooks", "generateIdeas", "analyzePost", "searchTemplates", "readTemplate", "researchTopic",
];
const route = (over: Partial<Route> = {}): Route => ({ intent: "other", bareTopic: false, needsCurrentFacts: false, asksForAngles: false, asksForIdeas: false, language: "en", ...over });
type Facts = Parameters<typeof resolveTurnPlan>[0];
const plan = (over: Partial<Facts> = {}) =>
  resolveTurnPlan({ verdictOk: true, route: route(), pickedAngle: false, answersMessage: false, hasPost: false, webSearchEnabled: true, hasResearchProvider: true, uiAction: false, allTools: ALL, ...over });

describe("resolveTurnPlan, one row per stage", () => {
  const rows: { name: string; facts: Partial<Facts>; stage: Stage; firstTool: "researchTopic" | "presentOptions" | null; has?: string[]; lacks?: string[] }[] = [
    { name: "refused", facts: { verdictOk: false, route: null }, stage: "refused", firstTool: null, lacks: ALL },
    { name: "picked, no post", facts: { pickedAngle: true }, stage: "picked", firstTool: null, has: ["delegateWriting", "createDocument"], lacks: ["generateIdeas"] },
    { name: "answers", facts: { answersMessage: true, route: null }, stage: "answers", firstTool: null, has: ["delegateWriting"] },
    { name: "bare new post", facts: { route: route({ intent: "new-post", bareTopic: true }) }, stage: "new-post-bare", firstTool: "presentOptions", has: ["delegateWriting"] },
    { name: "bare new post, current facts, web on, provider", facts: { route: route({ intent: "new-post", bareTopic: true, needsCurrentFacts: true }) }, stage: "new-post-bare", firstTool: "researchTopic", has: ["researchTopic"] },
    { name: "directed new post", facts: { route: route({ intent: "new-post" }) }, stage: "new-post-directed", firstTool: null, has: ["delegateWriting"] },
    { name: "ideas", facts: { route: route({ intent: "ideas", asksForIdeas: true }) }, stage: "ideas", firstTool: null, has: ["generateIdeas"], lacks: ["searchTemplates"] },
    { name: "post open", facts: { hasPost: true, route: route({ intent: "edit-post" }) }, stage: "post-open", firstTool: null, has: ["updateDocument"], lacks: ["createDocument"] },
    { name: "chat", facts: { route: route({ intent: "question" }) }, stage: "chat", firstTool: null },
  ];
  it.each(rows)("$name", ({ facts, stage, firstTool, has = [], lacks = [] }) => {
    const p = plan(facts);
    expect(p.stage).toBe(stage);
    expect(p.firstTool).toBe(firstTool);
    for (const n of has) expect(p.activeTools).toContain(n);
    for (const n of lacks) expect(p.activeTools).not.toContain(n);
  });

  it("puts the angles after research: anglesStep 1; without research 0; none otherwise", () => {
    expect(plan({ route: route({ intent: "new-post", bareTopic: true, needsCurrentFacts: true }) }).anglesStep).toBe(1);
    expect(plan({ route: route({ intent: "new-post", bareTopic: true }) }).anglesStep).toBe(0);
    expect(plan({ route: route({ intent: "new-post" }) }).anglesStep).toBeNull();
  });
  it("research is not required without web search or a provider", () => {
    const r = route({ intent: "new-post", bareTopic: true, needsCurrentFacts: true });
    expect(plan({ route: r, webSearchEnabled: false, allTools: ALL.filter((n) => n !== "researchTopic") }).firstTool).toBe("presentOptions");
    expect(plan({ route: r, hasResearchProvider: false }).researchRequired).toBe(false);
  });
  it("an explicit ask for angles on an open post opens the panel", () => {
    const p = plan({ hasPost: true, route: route({ intent: "edit-post", asksForAngles: true }) });
    expect(p.stage).toBe("post-open");
    expect(p.firstTool).toBe("presentOptions");
  });

  it("server facts win: an edit route with no post is a new-post stage with no edit tools", () => {
    const p = plan({ route: route({ intent: "edit-post" }) });
    expect(p.stage).toBe("new-post-directed");
    for (const n of ["updateDocument", "proposeDocumentEdits", "delegateEditing"]) expect(p.activeTools).not.toContain(n);
  });
  it("server facts win: a picked angle is `picked` whatever the route says", () => {
    expect(plan({ pickedAngle: true, route: route({ intent: "ideas", asksForIdeas: true }) }).stage).toBe("picked");
    expect(plan({ pickedAngle: true, route: route({ intent: "new-post", bareTopic: true }) }).firstTool).toBeNull();
  });
  it("review focus 1: a Spanish bare post request is a bare new post", () => {
    const p = plan({ route: route({ intent: "new-post", bareTopic: true, language: "es" }) });
    expect(p.stage).toBe("new-post-bare");
    expect(p.firstTool).toBe("presentOptions");
  });
  it("records where the route came from", () => {
    expect(plan({ route: route() }).routeSource).toBe("router");
    expect(plan({ route: route(), routeSource: "fallback" }).routeSource).toBe("fallback");
    expect(plan({ route: route(), routeSource: "facts", uiAction: true }).routeSource).toBe("facts");
  });
});

/** The old per-turn tool gating table, now the plan's activeTools. */
describe("tool gating table", () => {
  const gate = (over: { doc?: boolean; picked?: boolean; text?: string }) => {
    const userText = over.text ?? "hello";
    return plan({ hasPost: Boolean(over.doc), pickedAngle: Boolean(over.picked), route: detectRoute({ userText, hasPost: Boolean(over.doc) }), wantsSources: asksForSources(userText) }).activeTools;
  };
  const dropped = (names: string[]) => ALL.filter((n) => !names.includes(n)).sort();
  it("open post: no new drafts or templates, edit tools stay", () => {
    expect(dropped(gate({ doc: true }))).toEqual(["createDocument", "delegateWriting", "readTemplate", "researchTopic", "searchTemplates"]);
  });
  it("no post: edit tools go, drafting tools stay", () => {
    const names = gate({});
    expect(dropped(names)).toEqual(["delegateEditing", "getPostVersions", "proposeDocumentEdits", "researchTopic", "updateDocument"]);
    for (const n of ["delegateWriting", "createDocument", "searchTemplates"]) expect(names).toContain(n);
  });
  it("picked angle without a post: write now, but pickers and research stay", () => {
    const names = gate({ picked: true });
    expect(dropped(names)).toEqual(["analyzePost", "delegateEditing", "generateHooks", "generateIdeas", "getPostVersions", "proposeDocumentEdits", "readTemplate", "searchTemplates", "updateDocument"]);
    for (const keep of ["delegateWriting", "createDocument", "searchKB", "readMemory", "researchTopic", "presentOptions"]) expect(names).toContain(keep);
  });
  it("picked angle with a post open: the edit path is whole", () => {
    for (const keep of ["updateDocument", "presentOptions", "generateHooks"]) expect(gate({ doc: true, picked: true })).toContain(keep);
  });
  it("an ideas request drops templates only", () => {
    expect(dropped(gate({ text: "give me post ideas for this week" }))).toEqual(["delegateEditing", "getPostVersions", "proposeDocumentEdits", "readTemplate", "searchTemplates", "updateDocument"]);
  });
  it("a personal sprint prompt does not offer research", () => {
    const text = "Day 1 of my 30-day sprint: The origin story. Help me write this post. Why you do this work at all. If you need details only I would know, ask me one or two short questions first, then draft it.";
    expect(gate({ text })).not.toContain("researchTopic");
  });
  it("keeps research for timely asks, explicit source asks and picked angles", () => {
    expect(gate({ text: "what changed in AI this week" })).toContain("researchTopic");
    expect(gate({ text: "find stats on remote work" })).toContain("researchTopic");
    expect(gate({ picked: true })).toContain("researchTopic");
  });
  it("never removes the always-needed memory and KB tools", () => {
    for (const s of [gate({}), gate({ doc: true }), gate({ picked: true })]) for (const n of ["viewMemory", "readMemory", "searchMemory", "saveMemory", "searchKB", "readKB"]) expect(s).toContain(n);
  });
});
