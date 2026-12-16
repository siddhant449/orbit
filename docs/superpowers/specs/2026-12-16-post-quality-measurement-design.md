# Post quality: measure first (Phase 2, step 1)

Date: 2026-12-16. Branch: `orbit/quality` (from `orbit/run` 7923f27).

## Intent

The owner will not compromise on the quality of the posts Orbit writes. Before the writer is changed, we need a
quality number that both of us trust, so each later change to the writer is kept only when the number says it helped.
This document covers the measuring instrument and two small harness additions it depends on. It does not change how
posts are written.

## What the research says (the basis for the scorecard)

- Competing tools share one complaint: generic, formulaic output that needs heavy editing. None publishes how it
  writes, and no tool has a credible pre-publish quality score.
- LinkedIn (March 2026) says it favours genuine insight and acts against engagement bait and repetitive,
  low-substance posts. Posts that read as AI-written are reported to lose engagement (studies disagree on how much,
  and none shows cause).
- A model reviewing its own writing overrates it. A judge has to be separate from the writer and checked against a
  human's ratings. Pointwise scoring with the criteria order shuffled is steadier than a single pairwise choice.
- Reported figures we will treat as defaults to verify, not facts: best length about 1,300 to 2,500 characters,
  the phone "see more" cut at about 140 characters, a specific closing question draws more comments.

## Goals

1. One command produces a quality report for the current writer: an overall score, a score per criterion, a score
   per kind of request, and the five weakest posts with the reasons.
2. The report is trustworthy: the judge agrees with the owner's own ratings to a stated level, and we know how much
   the score moves by chance between two runs of the same code.
3. A clear keep-or-drop rule for every later writer change.
4. Cheap to run often: a small subset for quick checks and the full set before a change is kept.

## Non-goals

- No change to the writer, prompts or pipeline in this step. The first run is the baseline.
- No engagement or "virality" prediction. We score the draft, not its future reach.
- Text posts only. Carousels get their own cases later.
- The existing six-prompt chat eval (`packages/agent/eval`, agent behaviour and tool use) stays as it is.

## Anti-goals

- A score that rises while posts become more alike. Guarded by the variety check and by the owner re-rating a
  small sample after every few kept changes.
- A judge that rewards length or confident tone. Guarded by the padding criterion and the calibration step.
- Real creators' posts or any competitor material in the fixtures. All personas and their writing are invented.
- Any run against the real database, and any paid run without the owner's go-ahead for that run.

## Constraints

- OpenAI only. The writer under test uses the product's configured model. Never Deepgram. No live web search:
  research cases use a frozen fixture and a fixed "today", so runs are comparable.
- Runs use a dedicated test database (`orbit_eval_test`) through `.recon/scripts/with-test-db.sh`.
- No database migration. Ratings and run data are files, not tables.
- Paid runs are announced with an estimated cost first and need a yes each time.

## Approaches considered

1. **Measure first (chosen by the owner on 2026-12-16).** Build the test set, scorecard and calibrated judge, take
   a baseline, then add writer fixes one at a time and keep only the ones that raise the score. Slower to show
   change; every change is proven.
2. **Pipeline first.** Ship plan, hook selection, review and rewrite now and measure afterwards. Faster visible
   change, no proof it helped, and two to three times the cost per post from day one.
3. **Interview-led.** Ask the user pointed questions before writing when their material is thin. Attacks generic
   output at the root but adds a step for the user; without measurement we could not tell how much it helps.

Options 2 and 3 become candidate changes to test with the instrument from option 1.

## Design

### 1. The test set

About 40 cases: 12 invented personas, each with three or four requests.

Personas differ on the things that change what a good post looks like:

| Dimension | Values |
|---|---|
| Role and audience | founder, consultant, engineer lead, recruiter, marketer, finance, designer, sales, coach, operator |
| Voice | terse, storyteller, analytical, list-led, warm, blunt |
| Rules | emoji allowed or forbidden, British or American spelling, lists allowed or forbidden, banned words |
| Style source | own style learned from their posts (5 to 8 invented posts), a preset, or none |
| Material | rich (stories, client cases, numbers), thin (bio only), none (first day) |

Request kinds, spread across personas:

| Kind | What it tests |
|---|---|
| Story from own material | uses the real case, keeps numbers and roles accurate |
| How-to or framework | structure, usefulness, list handling |
| Opinion | one clear point with a cost, no hedging |
| Timely, with a frozen research fixture | dated facts only from the fixture, nothing outside the window |
| Bare topic with thin material | asks for the missing fact instead of inventing one |
| "Skip personal details" | no first-person experience claims |

Each case calls the writing path directly (`delegateWritingRun`) with the persona's grounding, so the score reflects
the writer, not chat routing. Each case is generated twice to average out sampling.

Personas are seeded into the test database the way `eval/fixture.ts` seeds its one user today (identity, rules,
strategy, knowledge items with embeddings, style), and removed afterwards with the same leftover-row check. The
test database needs the template library seeded (`prisma/seed-templates.ts --test`).

### 2. Scoring, in three layers

**Layer A: automatic checks (code, free, exact).** Hard-rule violations; hook length against the persona's style;
whether the post's promise lands before the phone cut; post length; block mix and list adjacency; count of known
AI tells (existing lint list); every number and date in the post traceable to the request, the material or the
research fixture; for thin-material cases, whether the writer asked instead of drafting. Builds on
`eval/metrics.ts` and `writing/lint.ts`.

**Layer B: judge scorecard (model, 1 to 5 per criterion, anchored descriptions for 1, 3 and 5).**

1. Hook: a specific claim or tension, landed early.
2. One idea: every line serves a single point.
3. Specific proof: a named situation, number or event from the user's material.
4. Lived voice: sounds like this persona and nobody else; matches their samples.
5. Reader takeaway: something usable or worth saving.
6. Structure and rhythm: scannable, varied, no padding.
7. Ending: a real close or a specific question, not bait or a hollow moral.
8. No AI tells: none of the listed phrases or structures.
9. Fact fidelity: nothing claimed that the material does not support.

The judge sees the persona's material, voice samples, the request and the post. Each post is judged twice with the
criteria order shuffled and the scores averaged. "Generic competent AI output" is anchored at 3.

**Layer C: variety.** Across one persona's posts, overlap of openings and of sentence patterns. A rising overlap
is reported as a warning even when scores rise.

**Gates.** Fact fidelity failures and hard-rule violations are counted, never averaged away. Any increase blocks a
change regardless of the overall score.

### 3. Calibration with the owner

A local-only page (404 in production, same pattern as the existing dev-only routes) shows about 20 baseline posts
one at a time in the phone preview, blind to their scores, with the persona's brief beside each. The owner gives
each a 1 to 5 "would I post this" rating and can tap what is weakest (hook, substance, voice, structure, ending,
sounds like AI). Ratings are saved to a file in the run folder.

The judge's instructions are tuned on half of the rated posts and checked on the other half. Target: the judge's
overall score is within one point of the owner's on at least 70% of the held-out posts, and ranks them in a
similar order (rank correlation of at least 0.6). If the target is missed, the scorecard is revised with the owner
before any writer change is tested. Both candidate judges (see the open decision) are checked this way and the
cheaper one is kept if it agrees as well.

### 4. Noise and the keep-or-drop rule

The baseline is run twice on unchanged code. The difference between those two runs is the noise band. A writer
change is kept when the full run shows: overall score up by more than the noise band; no criterion down by more
than the noise band; no increase in gate failures; no variety warning. Otherwise it is dropped or reworked.

### 5. Running it

- `eval:posts --subset` runs about 10 cases for a quick check; `eval:posts` runs the full set.
- Each run writes a folder with every post, its checks and judge notes, and appends a dated row to
  `docs/research/orbit-quality-eval.md` under a new "Post quality" section.
- Unit tests for the harness itself run in mock mode and cost nothing.
- Estimated cost per full run, to be confirmed by the first run: about 80 posts on the product's model plus about
  160 judge calls, likely a few dollars at most. The estimate is stated before every paid run.

### 6. Two harness additions

The review of the chat harness (same date) found it follows production practice: a bounded loop with step, time
and user-stop limits, tool failures returned to the model as results, capped tool output, a bounded history
window, safety gates on input, tool text and output, a run lock, and usage accounting. Two gaps are worth closing
here because the eval and later debugging both need them:

- **Turn trace.** Store, per turn, a compact list of steps: tool name, duration, tokens in and out, result class
  (ok, failed, refused, invalid input), and the reason the turn stopped. Kept in the assistant message's existing
  `context` JSON, so no migration. Shown on the admin page per chat. Today a problem like "the writer couldn't
  finish" needs a manual database query to diagnose.
- **Repeat-call guard.** When the model issues the same tool call with the same input a second time in one turn,
  the tool is not run again: the model gets a short "already done, use the earlier result" result, and a third
  identical call ends the turn with the step-limit notice. Today only prompt text discourages this, inside a
  12-step budget.

## Open decision for the owner

**Judge model.** The standing rule is one inexpensive model everywhere. A judge that is the same model as the
writer tends to overrate its own output. Proposal: allow a stronger OpenAI model for the judge only (it never
runs in the product), test both judges against the owner's ratings, and keep the cheaper one if it agrees as well.

## Left to the builder

- Exact persona texts and invented sample posts; the case matrix within the dimensions above.
- File layout under `packages/agent/eval/posts/` and the run-folder format.
- The wording of the judge's anchors, to be tuned in calibration.
- The variety measure (n-gram overlap of openings and sentence templates is the starting point).
- Where the rating page lives and how it reads and writes the run folder.

## Calls made by the author (not owner decisions)

- Scoring the writer path directly instead of whole chat turns.
- Two samples per case, two judge passes per post.
- Files instead of tables for ratings and runs.
- The 70% within-one-point and 0.6 rank-correlation targets.
- Text posts first, carousels later.
