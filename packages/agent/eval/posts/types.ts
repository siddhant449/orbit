/**
 * Shared types of the post quality eval (docs/superpowers/specs/2026-12-16-post-quality-measurement-design.md).
 * Every persona is invented: no real person, company or creator, and no real post, appears in any fixture.
 */
import type { Strategy } from "@brandloop/ai";
import type { PostMetrics } from "@brandloop/ai/measure";
import type { EvalIdentity } from "../fixture";

export type RequestKind = "story" | "how-to" | "opinion" | "timely" | "thin" | "no-personal";
export const REQUEST_KINDS: readonly RequestKind[] = ["story", "how-to", "opinion", "timely", "thin", "no-personal"];

export type VoiceLabel = "terse" | "storyteller" | "analytical" | "list-led" | "warm" | "blunt";

export type PersonaStyle = { kind: "own"; samplePosts: string[] } | { kind: "preset"; slug: string } | null;

export type Persona = {
  /** kebab-case, unique. */
  id: string;
  identity: EvalIdentity;
  profile: { fullName: string; jobTitle: string; company: string; language: "en-GB" | "en-US"; timezone: string };
  voice: VoiceLabel;
  /** Memory documents by key ("identity/about", "identity/story", "identity/personal", "writing/rules", "voice/style"); {} when the persona has given nothing. */
  memory: Record<string, string>;
  strategy: Strategy | null;
  knowledge: { title: string; content: string }[];
  style: PersonaStyle;
  /** rich: stories, client cases and numbers; thin: a short bio only; none: first day, nothing saved. */
  material: "rich" | "thin" | "none";
};

export type EvalCase = {
  id: string;
  personaId: string;
  kind: RequestKind;
  /** What the user types. */
  request: string;
  personalDetails: "allowed" | "none";
  /** The frozen research brief is given to the writer. */
  research: boolean;
  /** A post, or a question because a fact the post depends on is missing. */
  expect: "post" | "ask";
  /** Part of the quick 10-case subset. */
  subset: boolean;
};

export const personaIdentity = (id: string): EvalIdentity => ({
  clerkId: `user_test_evalposts_${id.replace(/-/g, "_")}`,
  email: `${id}@example.test`,
  teamSuffix: ` (evalposts ${id})`,
});

/** The judge's nine criteria, each scored 1 to 5 (see judge.ts for the anchors). */
export const CRITERIA = ["hook", "oneIdea", "proof", "voice", "takeaway", "structure", "ending", "noAiTells", "fidelity"] as const;
export type Criterion = (typeof CRITERIA)[number];
/** `criteria` and `overall` are the mean of the judge's passes; `weakest` is the lowest criterion (ties by CRITERIA order). */
export type JudgeScores = { criteria: Record<Criterion, number>; overall: number; weakest: Criterion; note: string; passes: number };

/** What code can decide about one result, without a model. The first four are gates: they are counted, never averaged. */
export type CheckResult = {
  /** A post when the case expects a post, a question when it expects one. */
  expectedBehaviour: boolean;
  /** Broken hard rules (lint ids at level "hard"), without the two provenance checks, which are listed below. */
  hardViolations: string[];
  /** Numbers and dates in the post found in neither the request, the persona's material nor the research fixture. */
  untracedNumbers: string[];
  /** Sentences that claim a personal experience in a post asked to carry none; 0 for every other case. */
  firstPersonClaims: number;
  /** How many AI-tell patterns the lint found (not-just, triads, filler, overused words, uniform rhythm). */
  aiTells: number;
  promiseBeforeFold: boolean;
  hookChars: number;
  chars: number;
  /** Null when there is no post. */
  metrics: PostMetrics | null;
};

export type PostRecord = {
  caseId: string;
  personaId: string;
  kind: RequestKind;
  /** Each case is generated twice. */
  sample: 1 | 2;
  /** post: a draft came back; asked: the writer asked for a missing fact instead; failed: no usable result. */
  status: "post" | "asked" | "failed";
  text: string;
  questions: string[];
  findings: string[];
  ms: number;
  tokens: { input: number; output: number };
  checks: CheckResult;
  scores: JudgeScores | null;
  /** Why the judge gave no score, when it did not. */
  unjudged?: string;
};
export type GeneratedRecord = Omit<PostRecord, "checks" | "scores">;
