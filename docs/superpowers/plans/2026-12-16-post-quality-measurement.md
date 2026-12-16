# Post Quality Measurement Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A one-command, owner-calibrated quality score for the posts Orbit writes, plus a per-turn trace and a repeat-call guard in the chat harness. The writer itself is not changed.

**Architecture:** A new eval under `packages/agent/eval/posts/` seeds invented personas into a test database, calls the real writing path (`delegateWritingRun`) per case, scores each post with code checks, a separate model judge and a variety measure, and writes a run folder outside the repo plus a results section in `docs/research/orbit-quality-eval.md`. The owner rates posts on a page served by a local script; a calibration step compares judge and owner. The harness additions live in one new module, `packages/agent/src/trace.ts`, wired into `turn.ts`.

**Tech Stack:** TypeScript, tsx, vitest, zod, Vercel AI SDK, Prisma (test database only), Node `http` for the rating page.

**Spec:** `docs/superpowers/specs/2026-12-16-post-quality-measurement-design.md`

## Global Constraints

- OpenAI only. Never Deepgram. No live web search in the eval: research cases use the frozen fixture and `now` fixed at `2026-12-01T09:00:00Z`.
- The writer under test uses the product's configured models (`getModel(alias)`); the judge model is separate and never used by the product. `ALLOWED_TEXT_MODELS` is not changed.
- Every database touch runs on a `*_test` database through `/home/siddhant/Desktop/kleo-clone/.recon/scripts/with-test-db.sh orbit_eval_test <cmd>`. Seeding calls `assertTestDatabase(prisma)` first. No migration is added.
- A paid run happens only after the owner says yes to that run, with the estimated cost stated first. Unit tests use `fakeAi` / mock mode and cost nothing.
- Run data goes to `EVAL_POSTS_DIR` (default `<main checkout>/.recon/eval-posts`, outside the repo). Nothing from competitors and no real creator's writing enters any fixture; every persona and post is invented.
- vitest: `--no-file-parallelism`, one package at a time. The machine is short on memory: do not run the browser suite or two suites at once.
- Commits: conventional messages, no attribution trailer, no mention of AI tools.
- All persona names use fictional people and companies; emails use `@example.test`.

## Review Focus

1. The writer asks a question where the case expects a post (or drafts where it should ask): the post is recorded with `status: "asked"` or `"post"`, `checks.expectedBehaviour` is false, and it is never sent to the judge empty. Test in Task 5.
2. The judge returns invalid JSON, a missing criterion or a score outside 1 to 5: one retry, then the post is `unjudged`, left out of averages, and the report states how many. Test in Task 6.
3. A run is cut short (Ctrl-C, out of memory, a thrown error): every finished post is already on disk, personas are removed in a `finally`, and `--resume <n>` generates only the missing posts. Test in Task 8.
4. OpenAI answers "no credits" or a rejected key: the run stops at once with one plain line, instead of recording 80 failed cases. Test in Task 8.
5. The owner refreshes the rating page, rates a post twice or stops after 12 of 20: the last rating per post wins, progress survives a restart, and calibration reports how many ratings it used and refuses below 10. Tests in Task 9.

---

### Task 1: Turn trace

**Files:**
- Create: `packages/agent/src/trace.ts`, `packages/agent/src/trace.test.ts`
- Modify: `packages/agent/src/turn.ts` (tool wrapping near `tagToolErrors(buildTools(ctx))`, `onStepFinish`, the `context` object passed to `saveAssistantMessage`)
- Test: `packages/agent/src/turn.outcome.test.ts` (one added case)

**Interfaces:**
- Produces:
  ```ts
  export type ToolResultClass = "ok" | "failed" | "refused" | "invalid-input" | "repeat";
  export type TraceStep = { tool: string; ms: number; result: ToolResultClass };
  export type TurnTrace = { steps: TraceStep[]; modelSteps: number; tokens: { input: number; output: number }; ms: number; stop: string };
  export function createTurnTrace(now?: () => number): {
    recordTool(tool: string, ms: number, output: unknown): void;
    recordInvalidInput(tool: string): void;
    recordModelStep(usage: { inputTokens?: number; outputTokens?: number } | undefined): void;
    finish(stop: string): TurnTrace;
  };
  export function classifyToolOutput(output: unknown): ToolResultClass;
  export function traceTools<T extends Record<string, unknown>>(tools: T, trace: ReturnType<typeof createTurnTrace>): T;
  ```
- `stop` is the turn's `Outcome` string. `steps` holds at most 40 entries (later ones are dropped). The trace holds no user text, tool input or tool output.

- [ ] **Step 1: Write the failing tests** in `trace.test.ts`:
  - `classifyToolOutput("Failed: x")` is `"failed"`; `"Refused: x"` is `"refused"`; `{ success: true }` is `"ok"`; `{ error: "x" }` is `"failed"`; `"EXISTING_POST: …"` is `"failed"`.
  - `traceTools` wraps `execute`: after one call the trace has one step with that tool name, `ms >= 0` and the class of its output; a tool that throws is recorded as `"failed"` and the error is rethrown unchanged.
  - `finish("reply")` returns `stop: "reply"`, summed tokens from two `recordModelStep` calls, and at most 40 steps after 45 tool calls.
- [ ] **Step 2: Run** `with-test-db.sh orbit_eval_test pnpm --filter @brandloop/agent exec vitest run src/trace.test.ts` and see it fail (module missing).
- [ ] **Step 3: Implement `trace.ts`.** `classifyToolOutput` reuses the prefixes in `outcome.ts` (`FAILED_OUTPUT`; export it from there instead of copying).
- [ ] **Step 4: Wire into `turn.ts`:** `tagToolErrors(traceTools(buildTools(ctx), trace))`; `recordModelStep` in `onStepFinish`; `recordInvalidInput` where `uiErrorText` handles `InvalidToolInputError`; `context.trace = trace.finish(turnOutcome)` in `onEnd`.
- [ ] **Step 5: Add a turn test** in `turn.outcome.test.ts`: a scripted turn that calls one tool then replies stores `context.trace` with one step for that tool and `stop: "reply"`.
- [ ] **Step 6: Run** the agent package's `src/trace.test.ts src/turn*.test.ts`; all pass.
- [ ] **Step 7: Commit** `feat(agent): store a per-turn trace of tool steps, timings and tokens`.

### Task 2: Repeat-call guard

**Files:**
- Modify: `packages/agent/src/trace.ts`, `packages/agent/src/trace.test.ts`, `packages/agent/src/turn.ts` (`stopWhen`), `packages/agent/src/outcome.ts`
- Test: `packages/agent/src/turn.outcome.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export const REPEAT_RESULT = "Refused: you already made this exact call in this turn. Use the earlier result instead of calling it again.";
  export function guardRepeats<T extends Record<string, unknown>>(tools: T, state: { repeats: number }): T;
  ```
- A call is a repeat when the tool name and `JSON.stringify(input)` both equal an earlier call in the same turn whose result class was `"ok"`. A call that earlier failed may be retried.
- Order of wrappers: `tagToolErrors(traceTools(guardRepeats(buildTools(ctx), repeatState), trace))`.

- [ ] **Step 1: Failing tests:** second identical call returns `REPEAT_RESULT` and does not run `execute`; same tool with different input runs; a call whose first result was `"Failed: …"` runs again; `state.repeats` counts refused repeats; the trace records the refused call as `"repeat"`.
- [ ] **Step 2: Run, see fail.**
- [ ] **Step 3: Implement `guardRepeats`.**
- [ ] **Step 4: Stop condition** in `turn.ts`: a new `StopCondition` ends the turn when `repeatState.repeats >= 2`. `classifyOutcome` already yields `incomplete` (with `NOTICE.incomplete`) when nothing visible was produced; confirm with the next step, no new copy.
- [ ] **Step 5: Turn test:** a scripted model that issues the same `readMemory` call three times ends after the second refusal, runs the tool once, and the stored outcome is `incomplete`.
- [ ] **Step 6: Run** `src/trace.test.ts src/turn*.test.ts src/outcome.test.ts`; all pass.
- [ ] **Step 7: Commit** `feat(agent): refuse an identical repeated tool call and end the turn on a second repeat`.

### Task 3: Recent turns on the admin page

**Files:**
- Modify: `apps/web/src/lib/admin.ts`, `apps/web/src/app/admin/page.tsx`
- Create: `apps/web/src/lib/admin-turns.ts`, `apps/web/src/lib/admin-turns.test.ts`

**Interfaces:**
- Consumes: `TurnTrace` from Task 1 (import the type from `@brandloop/agent`; export it from the package index).
- Produces: `export async function recentTurns(limit = 50): Promise<{ at: Date; outcome: string; ms: number; modelSteps: number; tokens: number; steps: TraceStep[] }[]>` reading the latest assistant messages' `context` JSON, and `export function parseTrace(context: unknown): TurnTrace | null` (null for old messages without a trace).

- [ ] **Step 1: Failing tests** for `parseTrace`: valid trace parses; a context without `trace` gives null; a malformed trace gives null (never throws).
- [ ] **Step 2: Implement** `parseTrace` (zod) and `recentTurns` (one query, newest first, no message text selected).
- [ ] **Step 3: Page:** a "Recent turns" table under the cost sections: time, outcome, duration, model steps, tokens, and the step list as `tool (ms, result)` chips. Failed, refused, invalid-input and repeat chips use the existing danger tone. No user identity and no message text are shown.
- [ ] **Step 4: Run** `with-test-db.sh orbit_eval_test pnpm --filter @brandloop/web exec vitest run src/lib/admin-turns.test.ts`; passes. Run the web typecheck.
- [ ] **Step 5: Commit** `feat(admin): recent turns with their tool steps and timings`.

### Task 4: Personas, cases and seeding

**Files:**
- Create: `packages/agent/eval/posts/types.ts`, `personas.ts`, `cases.ts`, `research-fixture.ts`, `seed.ts`, `fixtures.test.ts`

**Interfaces:**
- Produces (`types.ts`):
  ```ts
  export type RequestKind = "story" | "how-to" | "opinion" | "timely" | "thin" | "no-personal";
  export type Persona = {
    id: string;                       // kebab-case, unique
    identity: EvalIdentity;           // clerkId "user_test_evalposts_<id>", email "<id>@example.test", teamSuffix " (evalposts <id>)"
    profile: { fullName: string; jobTitle: string; company: string; language: "en-GB" | "en-US"; timezone: string };
    memory: Record<string, string>;   // keys as in EVAL_FIXTURE.memory; may be {} for material "none"
    strategy: Parameters<typeof saveStrategy>[1] | null;
    knowledge: { title: string; content: string }[];
    style: { kind: "own"; samplePosts: string[] } | { kind: "preset"; slug: string } | null;
    material: "rich" | "thin" | "none";
  };
  export type EvalCase = {
    id: string; personaId: string; kind: RequestKind; request: string;
    personalDetails: "allowed" | "none"; research: boolean; expect: "post" | "ask"; subset: boolean;
  };
  ```
- `export const PERSONAS: Persona[]` (12) and `export const CASES: EvalCase[]` (38 to 42; exactly 10 with `subset: true`).
- `export const RESEARCH_FIXTURE: ResearchBrief` with a window of 24 to 30 November 2026 and four invented dated items from invented publishers.
- `seed.ts`: `seedPersona(p: Persona, opts: { embedder: Embedder | null; ai: AiClient }): Promise<{ userId: string; profileId: string; writingStyleId: string | null }>`, `removePersona(p)`, `personaRowsLeft(p, profileId)`. An "own" style is made with `createOwnVoice(ai, profileId, samplePosts)` so it is compiled the way the app does it; a preset is selected by slug.

Persona and case matrix (the implementer writes the texts; these are fixed):

| Dimension | Required coverage across the 12 |
|---|---|
| Material | 6 rich, 4 thin, 2 none |
| Style source | 5 own (5 to 8 sample posts each, 600 to 1,800 characters), 5 preset, 2 none |
| Rules | at least 3 forbid emoji, 2 allow emoji, 3 British spelling, 2 forbid lists, 4 with banned words |
| Voice | terse, storyteller, analytical, list-led, warm, blunt each appear at least once |

| Kind | Cases | `expect` |
|---|---|---|
| story | 8, rich personas only | post |
| how-to | 8 | post |
| opinion | 7 | post |
| timely (`research: true`) | 6 | post |
| thin (a request that needs a personal fact the persona has not given) | 6, thin or none personas | ask |
| no-personal (`personalDetails: "none"`) | 5 | post |

- [ ] **Step 1: Failing tests** (`fixtures.test.ts`, pure, no database): ids unique; counts and coverage as in both tables; every case's `personaId` exists; story cases point at rich personas; thin cases at thin or none personas; exactly 10 subset cases covering all six kinds; every own style has 5 to 8 sample posts within 600 to 1,800 characters; no persona text contains a URL or an `@` other than `@example.test`; the research fixture's dates all fall inside its window.
- [ ] **Step 2: Run, see fail.**
- [ ] **Step 3: Write** `types.ts`, `personas.ts`, `cases.ts`, `research-fixture.ts`. Rich personas carry at least two knowledge items with a concrete case and numbers each. Sample posts for one persona must differ in opening pattern from each other.
- [ ] **Step 4: Write `seed.ts`**, generalising `eval/fixture.ts` (`seedEvalProfile`, `removeEvalUser`, `evalRowsLeft`); do not change that file's behaviour.
- [ ] **Step 5: Database test** (same file, `describe` gated on `TEST_DATABASE_URL`): seed one thin persona with `fakeAi`, see the profile, memory and knowledge rows, remove it, `personaRowsLeft` is all zero.
- [ ] **Step 6: Run** `with-test-db.sh orbit_eval_test pnpm --filter @brandloop/agent exec vitest run eval/posts/fixtures.test.ts`; passes.
- [ ] **Step 7: Commit** `test(eval): invented personas, cases and seeding for the post quality eval`.

### Task 5: Generation and automatic checks

**Files:**
- Create: `packages/agent/eval/posts/generate.ts`, `checks.ts`, `generate.test.ts`, `checks.test.ts`
- Modify: `packages/agent/eval/posts/types.ts`

**Interfaces:**
- Consumes: `Persona`, `EvalCase`, `seedPersona`, `RESEARCH_FIXTURE`; `delegateWritingRun(ctx, input, toolCallId, signal)` from `src/tools/delegate.ts`; `lintPost`, `resolveRules`, `measurePost` (from `@brandloop/ai/measure`), `buildGrounding`.
- Produces (`types.ts`):
  ```ts
  export type CheckResult = {
    expectedBehaviour: boolean;       // got a post when expect "post", a question when expect "ask"
    hardViolations: string[];         // lint ids at level "hard"
    untracedNumbers: string[];        // numbers and dates in the post found in neither the request, the persona's material nor the research fixture
    aiTells: number;                  // lint advice-level tell count
    promiseBeforeFold: boolean; hookChars: number; chars: number; firstPersonClaims: number;
    metrics: PostMetrics | null;      // null when no post
  };
  export type PostRecord = {
    caseId: string; personaId: string; kind: RequestKind; sample: 1 | 2;
    status: "post" | "asked" | "failed"; text: string; questions: string[]; findings: string[];
    ms: number; tokens: { input: number; output: number };
    checks: CheckResult; scores: JudgeScores | null; unjudged?: string;
  };
  ```
- `JudgeScores` is declared in `types.ts` in this task exactly as Task 6's Interfaces block gives it (type only; Task 6 adds the code).
- `generate.ts`: `generateCase(deps: { ai: AiClient; embedder: Embedder | null }, seeded: { userId: string; profileId: string; writingStyleId: string | null }, persona: Persona, c: EvalCase, sample: 1 | 2): Promise<Omit<PostRecord, "checks" | "scores">>`.
- `checks.ts`: `checkPost(input: { record: Omit<PostRecord, "checks" | "scores">; persona: Persona; c: EvalCase; rules: EffectiveRules; material: string }): CheckResult`.

Decisions:
- The turn context is built like `src/test/fixtures.ts` `testContext`, with `userText` and `userTexts` set to the request, `now` fixed, `research.brief = RESEARCH_FIXTURE` when `c.research`, `selections.writingStyleId` from seeding, and a fresh `chatId` per record (it seeds the template pick).
- `status`: an envelope with `payload.readiness === "ready"` and a draft is `"post"`; `needs-user-input` is `"asked"` with `payload.missingFacts` as `questions`; a `Failed:` string or a throw is `"failed"`.
- Tokens are metered by wrapping the client's models the way `eval/run.ts` `metered` does.
- `firstPersonClaims` counts sentences matching `/\b(I|we|my|our)\b/i` only for `personalDetails: "none"` cases; elsewhere 0.

- [ ] **Step 1: Failing tests** (`checks.test.ts`, pure): a post with a number absent from the material lists it in `untracedNumbers`; a number present in the persona's knowledge does not; an emoji under a forbid-emoji rule appears in `hardViolations`; `expect: "ask"` with `status: "post"` gives `expectedBehaviour: false`; a `no-personal` post containing "I hired" has `firstPersonClaims >= 1`; a record with `status: "asked"` has `metrics: null` and no violations.
- [ ] **Step 2: Failing test** (`generate.test.ts`, database, `fakeAi` returning a ready envelope, then a needs-input envelope, then throwing): the three statuses are produced, `ms >= 0`, and the context handed to the writer carried the research brief only for a research case.
- [ ] **Step 3: Run, see fail. Implement both files. Run, pass.**
- [ ] **Step 4: Commit** `test(eval): generate posts through the real writing path and check them in code`.

### Task 6: Judge and variety

**Files:**
- Create: `packages/agent/eval/posts/judge.ts`, `variety.ts`, `judge.test.ts`, `variety.test.ts`
- Modify: `packages/agent/eval/posts/types.ts`

**Interfaces:**
- Produces:
  ```ts
  export const CRITERIA = ["hook", "oneIdea", "proof", "voice", "takeaway", "structure", "ending", "noAiTells", "fidelity"] as const;
  export type Criterion = (typeof CRITERIA)[number];
  export type JudgeScores = { criteria: Record<Criterion, number>; overall: number; weakest: Criterion; note: string; passes: number };
  export const ANCHORS: Record<Criterion, { label: string; one: string; three: string; five: string }>;
  export function criteriaOrder(seed: string): Criterion[];              // deterministic shuffle
  export async function judgePost(ai: AiClient, input: { persona: Persona; c: EvalCase; material: string; samples: string[]; post: string }, seed: string): Promise<JudgeScores | { unjudged: string }>;
  export function openingOverlap(posts: string[]): number;               // 0 to 1, mean pairwise Jaccard of word 3-grams over each post's first 140 characters
  export function patternOverlap(posts: string[]): number;               // 0 to 1, same over sentence-shape strings (see below)
  ```
- `overall` is the mean of the nine criteria averaged over both passes, to two decimals. `weakest` is the lowest criterion (ties broken by `CRITERIA` order).
- Two passes per post with `criteriaOrder(seed + ":1")` and `":2"`. A pass that fails schema validation is retried once; if either pass still fails the post is `{ unjudged: reason }`.
- The judge prompt states: it judges one post; it never rewrites it; "competent but generic AI output" is a 3 on every craft criterion; a longer post is not a better post; fidelity is judged only against the supplied material. The anchor texts are written from the spec's nine definitions.
- `patternOverlap` maps each sentence to a shape string: its first two words lowercased plus a length bucket (short under 8 words, medium 8 to 18, long over 18).
- The judge client is built with `createAiClient(apiKey, { model: () => getModelById(judgeModelId, apiKey) })`.

- [ ] **Step 1: Failing tests:** `criteriaOrder` is stable per seed, differs between `":1"` and `":2"` for at least one of five seeds, and always holds all nine; `judgePost` with `fakeAi` returning two valid passes averages them and picks `weakest`; a pass with a score of 7 triggers one retry and then `unjudged`; the prompt of each pass lists the criteria in that pass's order; `openingOverlap` of five posts with the same first line is above 0.8 and of five unrelated openings is below 0.2.
- [ ] **Step 2: Run, see fail. Implement. Run, pass.**
- [ ] **Step 3: Commit** `test(eval): nine-point post judge with shuffled passes, and a variety measure`.

### Task 7: Report, noise band and the keep-or-drop rule

**Files:**
- Create: `packages/agent/eval/posts/report.ts`, `report.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export type RunFile = { run: number; startedAt: string; gitSha: string; writerModel: string; judgeModel: string; subset: boolean; posts: PostRecord[] };
  export type Summary = {
    overall: number; byCriterion: Record<Criterion, number>; byKind: Record<RequestKind, number>;
    judged: number; unjudged: number; failed: number;
    gates: { hardViolations: number; untracedNumbers: number; wrongBehaviour: number; firstPersonClaims: number };
    variety: { opening: number; pattern: number };       // mean over personas with at least 3 posts
    weakest: { caseId: string; sample: number; overall: number; weakest: Criterion; note: string }[];   // 5 lowest
    cost: { tokensIn: number; tokensOut: number; seconds: number };
  };
  export function summarize(run: RunFile): Summary;
  export function noiseBand(a: Summary, b: Summary): { overall: number; byCriterion: Record<Criterion, number> };
  export function verdict(base: Summary, cand: Summary, noise: ReturnType<typeof noiseBand>): { keep: boolean; reasons: string[] };
  export function postsReportMarkdown(runs: { run: RunFile; summary: Summary }[]): string;
  export const POSTS_START = "<!-- eval:posts:start -->"; export const POSTS_END = "<!-- eval:posts:end -->";
  ```
- `noiseBand` is the absolute difference per number, floored at 0.05.
- `verdict` keeps a change only when: `cand.overall - base.overall > noise.overall`; no criterion is lower by more than its noise; no gate count is higher; neither variety number is higher by more than 0.05. Each failed condition adds one plain-English reason.

- [ ] **Step 1: Failing tests** with hand-built run files: averages per criterion and per kind; unjudged and failed posts are counted and excluded; `weakest` holds the five lowest; `noiseBand` floors at 0.05; `verdict` keeps a clear improvement, drops a gain inside the noise band, drops a gain that adds one untraced number, drops a gain that lowers one criterion beyond noise, and drops a gain with a variety warning; the markdown has one row per run and sits between the markers when spliced with `spliceGenerated`-style logic.
- [ ] **Step 2: Run, see fail. Implement. Run, pass.**
- [ ] **Step 3: Commit** `test(eval): post quality summary, noise band and keep-or-drop rule`.

### Task 8: The command

**Files:**
- Create: `packages/agent/eval/posts/run.ts`, `run.test.ts`
- Modify: `packages/agent/package.json` (script `"eval:posts": "tsx --env-file-if-exists=../../.env eval/posts/run.ts"`), `docs/research/orbit-quality-eval.md` (a "Post quality" heading with the two markers)

**Interfaces:**
- Consumes: everything from Tasks 4 to 7.
- Produces: `export async function runPosts(opts: RunOptions, deps: RunDeps): Promise<RunFile>` and the CLI:

| Flag | Effect |
|---|---|
| (none) | full set, two samples per case |
| `--subset` | the 10 subset cases, two samples |
| `--judge <model id>` | judge model; default `process.env.EVAL_JUDGE_MODEL ?? "gpt-6.1-sol"` |
| `--rejudge <n> --judge <id>` | re-score run n's posts with another judge into `run-<n>/scores-<id>.json` (a `Record<"caseId:sample", JudgeScores>`); no generation. The first judge's scores are also written as `scores-<id>.json` |
| `--resume <n>` | generate and judge only the posts missing from run n |
| `--noise <a> <b>` | print the noise band between two runs |
| `--compare <base> <cand> --noise <a> <b>` | print the verdict and reasons |
| `--estimate` | print the number of writer and judge calls and the token estimate, and exit without calling a model |
| `--report` | rewrite the results section from the run folders |

- Run folder: `EVAL_POSTS_DIR/run-<n>/posts.json` (rewritten after every finished post), `summary.json`, `posts.md` (every post with its checks and judge notes).
- Before any model call the command prints the estimate and the models, then proceeds only with `--yes` on the command line.
- Personas are seeded once per run and removed in a `finally`; after removal the leftover-row check must be all zero or the command exits non-zero.
- A quota or rejected-key error (the classifier in `@brandloop/ai` `errors.ts` used by `aiErrorUserMessage`) aborts the run with one line naming the cause; finished posts stay on disk.
- At most 3 cases run at once.

- [ ] **Step 1: Failing tests** (`run.test.ts`, database, `fakeAi` for writer and judge, a temp `EVAL_POSTS_DIR`): a subset run writes 20 post records and a summary; `posts.json` exists after the first post (checked through an injected `onPost` hook); a writer that throws a quota error on the third call stops the run with fewer than 20 records on disk and personas removed; `--resume` on that folder ends with 20 records without regenerating the existing ones; `--estimate` makes zero model calls; without `--yes` nothing is generated.
- [ ] **Step 2: Run, see fail. Implement. Run, pass.**
- [ ] **Step 3: Dry check:** `with-test-db.sh orbit_eval_test pnpm --filter @brandloop/agent eval:posts --subset --estimate` prints counts and exits 0.
- [ ] **Step 4: Commit** `feat(eval): eval:posts command with subset, resume, rejudge, noise and compare`.

### Task 9: Rating page and calibration

**Files:**
- Create: `packages/agent/eval/posts/rate.ts`, `rate-page.ts`, `calibrate.ts`, `rate.test.ts`, `calibrate.test.ts`
- Modify: `packages/agent/eval/posts/run.ts` (flags `--rate <n>` and `--calibrate <n>`)

**Interfaces:**
- Produces:
  ```ts
  export type Rating = { key: string; score: 1 | 2 | 3 | 4 | 5; weakest: "hook" | "substance" | "voice" | "structure" | "ending" | "sounds-like-ai" | null; at: string };  // key = `${caseId}:${sample}`
  export function pickForRating(run: RunFile, n = 20): PostRecord[];   // status "post" only; stratified across kinds and across judge-score thirds; deterministic
  export function createRatingServer(dir: string, run: RunFile): http.Server;   // binds 127.0.0.1 only
  export function agreement(pairs: { human: number; judge: number }[]): { n: number; withinOne: number; spearman: number };
  export function splitHalves<T>(items: T[], seed: string): { tune: T[]; holdout: T[] };
  export function calibrationReport(ratings: Rating[], scoreFiles: { judge: string; scores: Record<string, number> }[]): string;
  ```
- Server: `GET /` the page; `GET /api/posts` the picked posts as `{ key, brief, request, text }` where `brief` is the persona's role, audience and rules in three lines, and no scores, case ids or kinds are sent; `POST /api/ratings` upserts one rating by key into `run-<n>/ratings.json`. Port 4477, or the next free one.
- Page (`rate-page.ts`, one HTML string, no build step): one post at a time in a 375 px card with LinkedIn-like wrapping and the text cut after about 140 characters behind a "see more" control; the brief beside it; five score buttons, six "weakest part" chips, back and next, a "12 of 20" counter. Keys 1 to 5 score and advance.
- `--calibrate <n>` reads `ratings.json` and every `scores-*.json`, refuses with a message below 10 ratings, and prints per judge: ratings used, share within one point, rank correlation, on the tune half and on the holdout half, and whether the spec's target (70% within one point and 0.6 rank correlation on the holdout half) is met.
- Human `score` is compared with the judge's `overall` rounded to the nearest whole number for `withinOne`, and unrounded for `spearman`.

- [ ] **Step 1: Failing tests:** `agreement` on a perfect match gives `withinOne: 1, spearman: 1`; on a reversed order gives `spearman: -1`; handles ties with average ranks; `splitHalves` is stable per seed and its halves differ in size by at most one; `pickForRating` returns 20 of 60 with every kind present and never an `asked` or `failed` record; the server's `/api/posts` body contains no `overall`, `caseId` or `kind` field; posting the same key twice leaves one rating with the later score; a restart reads existing ratings; `calibrationReport` with 8 ratings returns the refusal line.
- [ ] **Step 2: Run, see fail. Implement. Run, pass.**
- [ ] **Step 3: Manual check:** start `eval:posts --rate <n>` against a fake run folder, open the page, rate two posts, confirm `ratings.json`.
- [ ] **Step 4: Commit** `feat(eval): local rating page and judge calibration against the owner's ratings`.

### Task 10: Baseline and calibration (owner-gated, paid)

No code. Each numbered run needs the owner's yes after the estimate is shown.

- [ ] **Step 1:** Create `orbit_eval_test` on the test server, apply migrations (`prisma migrate deploy` through the wrapper) and seed templates (`prisma/seed-templates.ts --test`).
- [ ] **Step 2:** Run the whole agent and web unit suites once, one package at a time; all pass.
- [ ] **Step 3:** `eval:posts --subset --estimate`, show the owner, then run the subset with `--yes`. Read five posts by hand to confirm the run is sane.
- [ ] **Step 4:** `eval:posts --estimate` for the full set; on yes, run it (baseline A). Rejudge it with the product's inexpensive model as the second judge.
- [ ] **Step 5:** Owner rates 20 posts with `--rate`. Run `--calibrate`. If the target is missed for both judges, revise the anchors with the owner, rejudge (no regeneration), and repeat. Keep the cheaper judge when both meet the target.
- [ ] **Step 6:** On yes, run the full set again on unchanged code (baseline B); `--noise A B`.
- [ ] **Step 7:** `--report`; add to `docs/research/orbit-quality-eval.md` the baseline numbers, the noise band, the judge chosen and its agreement with the owner, and the five weakest posts' reasons. Commit `docs(quality): baseline post quality, noise band and judge calibration`.
- [ ] **Step 8:** Give the owner the baseline summary and the ranked list of writer changes to test first, taken from the weakest criteria.
