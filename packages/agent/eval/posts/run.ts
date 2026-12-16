/**
 * Orbit post quality eval (docs/superpowers/specs/2026-12-16-post-quality-measurement-design.md). NOT run by any test
 * suite. Works only against a test database, reads OPENAI_API_KEY at runtime (the script loads the repo .env) and
 * never prints it. No web search (research is a frozen fixture), never Deepgram.
 *
 *   pnpm --filter @brandloop/agent eval:posts --subset --estimate    # what a run would cost; calls nothing
 *   pnpm --filter @brandloop/agent eval:posts --subset --yes         # the 10 quick cases, twice each
 *   pnpm --filter @brandloop/agent eval:posts --yes                  # all 40 cases, twice each
 *   pnpm --filter @brandloop/agent eval:posts --resume <n> --yes     # finish a stopped run
 *   pnpm --filter @brandloop/agent eval:posts --rejudge <n> --judge <model id> --yes
 *   pnpm --filter @brandloop/agent eval:posts --rate <n>             # the local rating page
 *   pnpm --filter @brandloop/agent eval:posts --calibrate <n>        # judge against the owner's ratings
 *   pnpm --filter @brandloop/agent eval:posts --noise <a> <b>
 *   pnpm --filter @brandloop/agent eval:posts --compare <base> <cand> --noise <a> <b>
 *   pnpm --filter @brandloop/agent eval:posts --report
 *
 * The judge is a stronger model than the product's (default gpt-6.1-sol, or EVAL_JUDGE_MODEL / --judge). It is used
 * here only, never in the product.
 */
import "@brandloop/db/use-test-db";
import { createAiClient, createEmbedder, getModelById, resolveModel } from "@brandloop/ai";
import { prisma } from "@brandloop/db";
import { execFileSync } from "node:child_process";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { codeVersion, defaultRunDir, main } from "./runner";

const here = dirname(fileURLToPath(import.meta.url));
const worktree = resolve(here, "../../../..");
const git = (args: string[]) => execFileSync("git", args, { cwd: worktree, encoding: "utf8", maxBuffer: 64 * 1024 * 1024, stdio: ["ignore", "pipe", "ignore"] });
const gitCommonDir = () => {
  try {
    return git(["rev-parse", "--path-format=absolute", "--git-common-dir"]).trim() || null;
  } catch {
    return null;
  }
};
/** .recon lives in the main checkout, shared by every worktree and never committed: run folders hold post text. */
const DIR = process.env.EVAL_POSTS_DIR ?? defaultRunDir(gitCommonDir(), worktree);
const ALIASES = ["write", "generate", "extract"] as const;
const REPORT = join(worktree, "docs/research/orbit-quality-eval.md");

const redact = (text: string) => text.replace(/sk-[A-Za-z0-9_*-]+/g, "sk-***");
const argv = process.argv.slice(2).filter((a) => a !== "--");
let usedDatabase = false;
// First Ctrl+C: finish the posts in hand, remove the eval users, keep what is done. Second: leave at once.
let interrupts = 0;
process.on("SIGINT", () => {
  // Nothing is being generated (the rating page, a report): just leave.
  if (!usedDatabase || ++interrupts > 1) process.exit(130);
  console.log("\nStopping after the posts in hand (press Ctrl+C again to leave immediately; eval users may then be left in the test database until the next run).");
});

const code = await main(argv, {
  dir: DIR,
  env: process.env,
  log: (line) => console.log(redact(line)),
  gitSha: () => codeVersion(git),
  // The model that writes the post text; the other steps of the writing path are in `models`.
  writerModel: resolveModel("write"),
  models: ALIASES.map((a) => `${a}=${resolveModel(a)}`).join(" "),
  reportFile: REPORT,
  shouldStop: () => interrupts > 0,
  deps: (judgeModel) => {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) throw new Error("OPENAI_API_KEY is not set; nothing can be generated or judged.");
    usedDatabase = true;
    return {
      ai: createAiClient(apiKey),
      // Every alias resolves to the judge model: this client is the judge's and nothing else's.
      judge: createAiClient(apiKey, { model: () => getModelById(judgeModel, apiKey) }),
      embedder: createEmbedder(apiKey),
    };
  },
}).catch((err: unknown) => {
  console.error(redact(err instanceof Error ? err.message : String(err)));
  return 1;
});

if (usedDatabase) await prisma.$disconnect();
process.exitCode = code;
