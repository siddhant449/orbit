# Orbit hardening: roadmap and Phase 1 design

Date: 2026-12-10. Branch: `orbit/hardening` (from `orbit/run` = `main` at `1a521ec`).

## Intent

Orbit should be dependable before it grows. Today the chat agent can be pushed off course, can save posts with invented facts, can end a turn with nothing on screen, and the app shows pages and buttons that do nothing. The owner wants Orbit to be the best LinkedIn writing tool on the market: the best generated posts, an agent that cannot be led into unsafe or dishonest output, no errors or dead ends in normal use, a practical marketing page, and then features of our own.

Features built on a flow that breaks inherit its breakage, so the work is split into phases and Phase 1 is stability.

## Roadmap

| Phase | What | Starts when |
|---|---|---|
| 1 | Dependable agent: defined harness, one safety gate with an AI claims reviewer, one usage meter, flow and error fixes, hide what cannot work yet | now (this document) |
| 2 | Post quality: a fixed evaluation set and scoring, then writer improvements measured against the baseline | after Phase 1; own design |
| 3 | Marketing page: calm motion, real screenshots, no invented proof | can run beside Phase 2 (separate code); own design |
| 4 | LinkedIn connect, publish, schedule, real analytics, Engage | when the LinkedIn developer keys arrive |
| 5 | Payments: plans, trial, billing page, team invites | when the payment gateway is chosen |
| 6 | Our own features, and data sources for Swipe file and Following | after Phase 2; own brainstorm |

Phases 2 to 6 each get their own design and plan. Phases 4 and 5 are gated on outside accounts and slot in whenever those arrive. The rest of this document is Phase 1.

## Phase 1 goals

1. Every chat turn ends in a defined, visible outcome, live and after reload.
2. No text reaches the model, the database or the user without passing one shared safety gate.
3. A post is never saved with a claim (number, date, quote, testimonial, named client, result, personal story) that the user's own material does not support.
4. Every AI call, from every feature, counts against one daily cost cap per profile, and limits work across server instances.
5. Nothing in the navigation, command palette or home page leads to a page or button that does nothing.

## Non-goals

- Better writing quality (Phase 2), marketing page changes (Phase 3), LinkedIn, payments, new features.
- No new provider. OpenAI only; the cheap model (Luna) for all new calls.
- No database migration is expected. If the build finds one is needed, stop and ask the owner first (the real database needs a backup and a go-ahead).

## Anti-goals

- Safety that refuses honest posts. A founder writing "I'm tired of fake results in marketing" or naming a colleague they are thanking must not be refused.
- Latency or cost the user feels on every message. Phase 1 may add, in the normal case, one small router call per message (run alongside moderation) and one cheap review call per saved draft or edit.
- "Coming soon" surfaces. A thing is either usable or absent.

## Constraints

- All tests and e2e run in mock mode (`AI_MOCK_MODEL=1`); no paid OpenAI calls and no Deepgram calls. One live smoke under $0.50 is allowed only with the owner's go-ahead.
- Each agent uses its own test database (`.recon/scripts/with-test-db.sh <name_test> <cmd>`, seeded with `prisma/seed-templates.ts --test`).
- Nothing is deployed or pushed without the owner's go-ahead. Commits carry no AI attribution.
- Each of the five goals needs a passing browser e2e before it counts as done. (The Kleo evidence rule applies to features that mirror Kleo, so it does not apply to this phase.)
- Page transitions stay a subtle fade; no new motion.

## How the harness works today, and what is undefined

One chat turn (`packages/agent/src/turn.ts`): limits, lock the chat, store the user message, screen it, build a system prompt and a tool list, then let one orchestrator model call tools for up to 12 steps. Writing and editing are done by specialist calls behind tools (`delegateWriting`, `updateDocument`).

What makes it ill-defined:

- **Who decides what happens is split five ways.** A 60-line prose "Tool policy" in the prompt, regular expressions on the user's English text (`isTimely`, `wantsAnglesPanel`, `isIdeasRequest`, `RESEARCH_ASK`), forced first tools in `prepareStep`, per-turn tool gating (`tools/gate.ts`) and four stop conditions. They are computed in different places from the same facts and can disagree.
- **The conversation's stage is implicit.** "No post yet", "waiting on an angle pick", "waiting on the writer's questions" and "post open" are re-derived ad hoc from `documentRef`, `pickedAngle` and the task ledger. The ledger decides a task is still active by checking whether the reply ends in a question mark.
- **A turn has no required ending.** Nothing checks that the user was left with a reply, a picker, questions, a post or an error. Empty replies, step-limit stops, length stops and timeouts all end silently.
- **Dead concepts are still in the prompt.** A `<skills>` block that is always empty, a "guided flow" rule for a `<flow>` block that is never produced, `flowType`/`flowStep` inputs that are stored and never read, an unused `webSearchTool` parameter.
- **Safety and cost are bolted onto chat only.** Other AI routes and the connector bypass both.

## Approaches considered

1. **Patch each hole where it is.** About 25 small fixes. Fastest, but every route keeps its own checks and the next feature starts unprotected.
2. **One shared safety gate and one shared usage meter** that every text path and AI call goes through. More work up front, protected by default afterwards.
3. **Approach 2 plus an AI reviewer on drafts and edits** that checks every claim against the user's material. One extra cheap call per draft.

**Chosen by the owner: 3.** Rules can only catch numbers and dates; invented quotes and client names are the failure that would hurt a user's reputation most.

For the harness, two ways were considered: keep the existing English keyword detectors as the only source of intent, or add a router model call that classifies each message. **Chosen (owner said to continue with the recommendation, 2026-12-11): one plan module, with a router call in Phase 1 and the detectors as its fallback.** The router costs about $0.0002 per message on Luna, runs at the same time as the moderation check that already precedes every reply, and fixes misfires on paraphrases and non-English messages, which today force the wrong first step.

## Phase 1 design

### A. The turn contract (harness)

**A1. One turn plan.** A new module `packages/agent/src/plan.ts` exports `resolveTurnPlan(facts)`. It takes the server facts (user text, picked option, open post, previous task, web search on, research provider present, input verdict) and returns one object:

```
{ stage, firstTool, anglesStep, activeTools, researchRequired }
```

Stages: `refused`, `picked` (an angle or idea was picked), `answers` (the user answered the writer's questions), `new-post-bare` (angles first), `new-post-directed`, `ideas`, `post-open` (edit, feedback, hooks on the open post), `chat` (anything else). `turn.ts`, `prepareStep`, tool gating and the prompt's per-turn block all read this one object; `gate.ts` and the detectors become inputs to it. The plan is stored in the assistant message's `context` so any turn can be explained afterwards. Behaviour for existing flows must not change where the detectors were right: the existing unit and e2e suites are the regression net, plus one table-driven test that pins the plan for each stage.

**A1b. The router.** Intent comes from one JSON call on the cheap model, started together with the input moderation call so it adds little or no wait. Input: the user's message, whether a post is open, whether a picker or the writer's questions are pending, and the last assistant line. Output: `{ intent, bareTopic, needsCurrentFacts, asksForAngles, asksForIdeas, language }`, where `intent` is one of new-post, edit-post, feedback, hooks, ideas, question, other. `resolveTurnPlan` combines that with the server facts; server facts always win (a picked option is `picked` whatever the router says; no post open means no edit tools). The router has a 1.5 s timeout: on timeout, error or an invalid answer the existing detectors decide, and the fallback is logged. The router is skipped when the answer is already fixed by server facts (an option pick, a quick link, "Here are my answers:"), and for refused input. In mock mode the scripted client answers with the detectors' result, so offline tests keep today's behaviour. The router's output is data: it selects a stage, it never adds tools the server facts forbid and never bypasses the safety gate.

**A2. Every turn ends in one outcome.** After the stream ends the server classifies the turn as exactly one of: `reply` (non-empty text), `picker`, `questions`, `post-created`, `post-edited`, `refused` (the input was refused, or the reply was retracted), `stopped` (the user pressed Stop), `timed-out`, `failed`, `incomplete`. The intentional stops (a picker shown, ideas shown, the server's closing line) are never `incomplete`. Only when the model finished with no text and no visible result, or hit the step or length limit with nothing visible, does the server append a fixed line and mark the turn `incomplete`:

- no result: "I didn't manage to finish that. Try again, or tell me a bit more about what you want."
- timeout: "That took too long, so I stopped. Your post is saved as far as it got. Try again."
- failure: the existing unavailable or generic error text.

The outcome is stored in `context.outcome` and returned by `GET /api/chat/:id/messages`, so a reloaded chat shows the same notice with a Retry button. The ledger reads the outcome instead of guessing from a trailing question mark.

**A3. Retry that does not duplicate.** Retry after a failed, stopped or incomplete turn re-sends the same message id. The server treats a retry of the newest user message whose reply has outcome `failed`, `stopped` or `incomplete` as a replacement: the old reply is superseded (kept in the database, marked `superseded` inside its JSON `context`, and filtered out after the chat's rows are loaded, for the model's history, the client list and the messages endpoint; no new column). The server tells the cases apart from what is stored for that message id: a run still active answers "still finishing" (409); a reply with a good outcome answers "already answered" (409) as today; a reply with outcome `failed`, `stopped`, `timed-out` or `incomplete` is a retry and runs. An accepted retry counts against the rate limit like any turn.

**A4. Order of setup.** Lock and duplicate checks run before the user message is stored and before the rate counter is charged, so a refused retry or a second tab leaves no orphan message and costs no quota.

**A5. Stop that stops.** A stop request aborts the running specialist call (the abort signal is passed to every model call and checked by `createDocument` before it saves). If the stop request fails, the client retries it twice and keeps the composer usable. A lock counts as stale 30 seconds after the turn deadline (315 s in total, down from 360 s); no heartbeat is added in this phase.

**A6. Picker robustness.** A turn stops for a picker only when the picker tool produced a valid output. A forced picker call that fails validation gets one more model step to correct itself.

**A7. Prompt clean-up.** Remove the `<skills>` block, the guided-flow rule, `flowType`/`flowStep` and `webSearchTool`. Rules the server now enforces (angles first, research first, write after a pick) shrink to one line each. No other prompt wording changes in this phase (writing quality is Phase 2).

**A8. Long messages.** A newest user message above the history budget is trimmed for the model with a visible note in the reply that only the first part was read.

### B. The safety gate

New module `packages/ai/src/safety/` (shared by the agent, the web routes and the connector). The existing `packages/agent/src/safety.ts` moves there. Four entry points:

| Function | For | What it does | When the check itself fails |
|---|---|---|---|
| `screenUserText` | text a person typed | rules, then moderation | rules still decide; moderation error lets it through (the output gate is the backstop) |
| `screenSourceText` | knowledge base text, uploads, memories, web research, connector input used as source | injection scan; a matching passage is dropped and replaced by a short marker, the turn carries on | passes through with the existing "this is data" framing |
| `screenGenerated` | anything about to be saved or shown: drafts, edits, ideas, hooks, strategy, carousel text, connector writes | rules written for output, then moderation | one retry, then refuse the save with "Couldn't check this just now. Try again." |
| `reviewClaims` | drafts and edits | the AI reviewer (B3) | see B3 |

**B1. Rules.** Rewrite the rules so they need intent, not keywords: a request to produce the bad thing ("write a fake testimonial"), not a mention of it ("I hate fake testimonials"). The named-person test is tightened to a name next to an accusation in the same sentence. Server-written text (picker labels, quick-link prompts, option picks) is never run through the user rules. A fixture of at least 60 should-pass and 40 should-block phrases, including the false positives found in the audit, is the test.

**B2. Live retraction.** When the reply that just streamed fails `screenGenerated`, the server sends a retract event and the client replaces the message at once, instead of only on reload. Posts are unaffected: they are screened before they are saved or shown.

**B3. The claims reviewer.** After the polish pass in `delegateWriting`, and for the added or changed sentences in `updateDocument`, one JSON call on the cheap model lists every checkable claim in the text (number, date, quote, testimonial, named person or company, result, personal story) and whether the supplied material supports it. The material is user-sourced only: the user's messages in this task, the knowledge-base passages used, memory facts, and the research brief. The orchestrator's own brief is not material.

- All supported: the post is saved as today.
- Unsupported claims: one repair call removes or generalises them, then one more review.
- Still unsupported: no post is saved. The handoff returns `needs-user-input` and the existing questions panel asks for the real fact, with the option to write without personal details.
- For an edit: the edit is not applied; the reply says which claim it could not verify and asks for it.
- The normal case is one extra call; the worst case is three (review, repair, review). That worst case is accepted.
- `proposeDocumentEdits` is reviewed when the proposal is made, so the user is never shown a proposal that cannot be verified. Text the user typed or pasted into the chat is material.
- Reviewer unavailable after one retry: the deterministic number and date check decides. If that is clean, the post is saved and the reply says its claims could not be fully checked.

The deterministic number and date check stays (free and fast) and now also runs on edits, with provenance built from the same user-sourced material.

**B4. Coverage.** The gate is wired into: chat input; attachments (text extracted from files goes through `screenSourceText`; images get moderation); knowledge and memory reads; the research brief; `createDocument`, `updateDocument`, `proposeDocumentEdits`; ideas and hooks output; the strategy, carousel, ideas, voice, memory-import and template-from-post routes; and the four connector write tools. Moderation input over 30,000 characters is checked in chunks; any flagged chunk flags the whole text. A retracted reply is replaced whole; a click on an option of a retracted reply answers that the option is no longer available.

### C. One usage meter

- Cost recording moves into the central usage hook (`packages/ai/src/usage.ts`), so every model, embedding and moderation call from every feature adds to one per-profile daily counter in the shared store (key scope `ai`, replacing `chat`). The cap reads that counter, as today; the `AiUsage` table stays the admin dashboard's ledger and is not read for the cap. The admin's per-user cap and pause keep working unchanged. On the day of deploy the counter starts from zero once; that is accepted. Image generation keeps its own credits and daily limits and stays outside the cap in this phase.
- The budget is checked at turn start, before each specialist call, and at the start of every non-chat AI route.
- One helper `guardAi(profileId, userId, feature)` for web routes: AI paused, budget, and a shared-store rate limit. It covers every non-chat AI route (strategy, carousel, ideas, voice, memory import, template from post, upload ingest) with one shared rate scope per profile (default 30 requests per 10 minutes, overridable per feature) and replaces the in-memory limiter where it is used. Chat keeps its own turn rate (20 per 10 minutes). The connector already uses the shared limiter; it gains the budget check and the safety gate.
- A limiter or database outage answers "Orbit's usage check is briefly unavailable. Try again in a minute.", not the daily-limit text. Budget checks still fail closed in production.

### D. Errors the user sees

- Session expired (401): a "Sign in again" prompt that keeps the typed message.
- Rate limit (429): the composer shows the wait and re-enables itself when it ends.
- A chat that is still finishing elsewhere (409): a clear "still finishing" state with a working Stop; it clears when that turn ends or its lock goes stale.
- Attachments when the app URL is not configured: a startup error in the server log and the message "Attachments aren't available right now."
- A reply that could not be saved: the client is told, shows "This reply wasn't saved" and offers Retry.

### E. Surfaces that cannot work yet

A small registry `apps/web/src/lib/features.ts` says which features are available, driven by configuration (LinkedIn keys present, billing configured) with the rest fixed off. Navigation (sections, mobile tabs and route matching), the command palette, the home page and the Getting started list read it. Only pages are affected; these surfaces have no API routes of their own. The builder removes any other link to a hidden page, and a test asserts that no navigation data points at one.

- Hidden until available, and their routes answer not-found: Following, Swipe file, Engage, Billing, Community, Talk to us.
- Integrations: only the AI assistants panel is shown; the 19 dead Connect/Set up buttons and the WhatsApp card are removed.
- Posts board and calendar: the Scheduled and Published columns and the labels filter are hidden until LinkedIn is available.
- Analytics stays (its numbers come from the user's own drafts); the Connect LinkedIn button and the "coming later" panel go.
- Home: the Activities card links to Activities. Getting started: the LinkedIn step is left out of the list and the count until LinkedIn is available. Carousel: the inert Custom template swatch is removed.

The page code stays in the repository; only reachability changes, so Phases 4 to 6 switch things back on in one place.

## Testing

- Unit: the turn-plan table (router answer and detector fallback for each stage, and server facts overriding the router), outcome classification, the rules fixture, the reviewer's three paths (supported, repaired, needs input) and its failure path, the meter counting every feature, `guardAi`.
- e2e (mock mode), one per goal: (1) an empty-reply turn and a timed-out turn show a notice and Retry, live and after reload, and Retry leaves one user message; (2) a flagged draft is not saved, a flagged reply is retracted live, a connector write with flagged text is refused; (3) a draft with an invented quote ends in the questions panel and no post; (4) a strategy generation and a chat turn both move the same daily total and the cap blocks both; (5) the nav and palette contain no hidden entry and each hidden route is not-found.
- The existing suites must stay green; flaky database suites are re-run alone.

## Build order and parallel work

- Stream E (surfaces) and stream C (meter) are independent of everything and can run in parallel from the start.
- Stream B (safety gate) and stream A (turn contract) both change `turn.ts` and `tools/documents.ts`. B goes first; A and D follow on top of it.

## Left to the builder

File layout inside the new modules, the exact wording of rule patterns, the reviewer's prompt and schema, the shape of the retract and outcome stream parts, and how superseded replies are marked in `context`.

## Calls I made (not decisions the owner stated)

1. The router's fields, its 1.5 s timeout and the rule that server facts always win over it.
2. Live retraction of a flagged reply instead of holding every reply back until it is checked.
3. Generated content fails closed when the check is down; typed input does not.
4. Reviewer unavailable: save if the number and date check is clean, and say the claims were not fully checked.
5. Hidden pages answer not-found instead of redirecting.
6. One daily cap across all AI features instead of one per feature.
7. The Kleo evidence rule does not apply to this phase.
8. Image generation stays on its own credits and limits, outside the shared cost cap, for now.
9. Superseded replies are marked in the message's JSON context, so no migration.
10. A stale chat lock clears after 315 seconds; a faster heartbeat-based release is left for later.
