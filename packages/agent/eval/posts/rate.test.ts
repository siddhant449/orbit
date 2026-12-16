import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { request } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import type { Rating } from "./calibrate";
import { briefFor, createRatingServer, listenLocal, readRatings } from "./rate";
import { RATE_PAGE } from "./rate-page";
import type { RunFile } from "./report";
import { CRITERIA, REQUEST_KINDS, personaIdentity, type Criterion, type EvalCase, type Persona, type PostRecord } from "./types";

const persona: Persona = {
  id: "unit-rate",
  identity: personaIdentity("unit-rate"),
  profile: { fullName: "Unit Tester", jobTitle: "Support lead", company: "Example Works", language: "en-GB", timezone: "Europe/London" },
  voice: "terse",
  memory: { "writing/rules": "## Do\n- British spelling\n\n## Don't\n- No emojis\n- No hashtags\n\n## Banned words\n- synergy" },
  strategy: null,
  knowledge: [],
  style: null,
  material: "thin",
};
const cases: EvalCase[] = Array.from({ length: 24 }, (_, i) => ({
  id: `unit-case-${i}`, personaId: persona.id, kind: REQUEST_KINDS[i % 6]!, request: `Write a post about subject ${i}.`, personalDetails: "allowed", research: false, expect: "post", subset: false,
}));
const posts: PostRecord[] = cases.map((c, i) => ({
  caseId: c.id, personaId: persona.id, kind: c.kind, sample: 1, status: "post", text: `Post body ${i} with <b>angle brackets</b>.\n\nSecond block.`, questions: [], findings: [], ms: 1, tokens: { input: 1, output: 1 },
  checks: { expectedBehaviour: true, hardViolations: [], untracedNumbers: [], firstPersonClaims: 0, aiTells: 0, promiseBeforeFold: true, hookChars: 1, chars: 1, metrics: null },
  scores: { criteria: Object.fromEntries(CRITERIA.map((k) => [k, 3])) as Record<Criterion, number>, overall: 1 + (i % 5), weakest: "hook", note: "secret judge note", passes: 2 },
}));
const run: RunFile = { run: 7, startedAt: "2026-12-16T10:00:00.000Z", gitSha: "abc", writerModel: "w", judgeModel: "j", subset: false, posts };

const dirs: string[] = [];
const servers: ReturnType<typeof createRatingServer>[] = [];
afterEach(async () => {
  for (const s of servers.splice(0)) await new Promise((r) => s.close(() => r(null)));
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});
async function start(dir = mkdtempSync(join(tmpdir(), "orbit-rate-"))) {
  dirs.push(dir);
  const server = createRatingServer(dir, run, { personas: [persona], cases });
  servers.push(server);
  // Port 0: any free port, so the test never collides with a real rating session.
  const port = await listenLocal(server, 0);
  const base = `http://127.0.0.1:${port}`;
  const post = (body: unknown, headers: Record<string, string> = { "content-type": "application/json" }) =>
    fetch(`${base}/api/ratings`, { method: "POST", headers, body: typeof body === "string" ? body : JSON.stringify(body) });
  return { dir, server, base, post, list: async () => (await (await fetch(`${base}/api/posts`)).json()) as { posts: { id: string; brief: string; request: string; text: string }[]; ratings: Record<string, { score: number; weakest: string | null }> } };
}

describe("rating server", () => {
  it("listens on this machine only", async () => {
    const { server } = await start();
    expect((server.address() as AddressInfo).address).toBe("127.0.0.1");
  });

  it("serves the page and 20 posts with a brief and the request, and nothing that reveals the case, the kind or a score", async () => {
    const { base, list } = await start();
    const page = await fetch(base);
    expect(page.headers.get("content-type")).toMatch(/text\/html/);
    expect(await page.text()).toBe(RATE_PAGE);

    const raw = await (await fetch(`${base}/api/posts`)).text();
    expect(raw).not.toMatch(/overall|caseId|"kind"|unit-case|secret judge note|weakest":"hook/);
    const { posts: sent } = await list();
    expect(sent).toHaveLength(20);
    expect(new Set(sent.map((p) => p.id)).size).toBe(20);
    for (const p of sent) {
      expect(Object.keys(p).sort()).toEqual(["brief", "id", "request", "text"]);
      expect(p.request).toMatch(/^Write a post about subject \d+\.$/);
      expect(p.text).toContain("Second block.");
      expect(p.brief.split("\n")).toHaveLength(3);
    }
  });

  it("stores a rating under the post's real key, and a second rating of the same post replaces the first", async () => {
    const { dir, post, list } = await start();
    const { posts: sent } = await list();
    expect((await post({ id: sent[0]!.id, score: 2, weakest: "hook" })).status).toBe(200);
    expect((await post({ id: sent[0]!.id, score: 4, weakest: null })).status).toBe(200);
    expect((await post({ id: sent[1]!.id, score: 5, weakest: "sounds-like-ai" })).status).toBe(200);
    const stored = JSON.parse(readFileSync(join(dir, "ratings.json"), "utf8")) as Rating[];
    expect(stored).toHaveLength(2);
    expect(stored.map((r) => r.score).sort()).toEqual([4, 5]);
    expect(stored.every((r) => /^unit-case-\d+:1$/.test(r.key))).toBe(true);
    expect(readRatings(dir)).toEqual(stored);
    expect((await list()).ratings[sent[0]!.id]).toEqual({ score: 4, weakest: null });
  });

  it("picks up earlier ratings after a restart", async () => {
    const first = await start();
    const { posts: sent } = await first.list();
    await first.post({ id: sent[3]!.id, score: 3, weakest: "ending" });
    const second = await start(first.dir);
    const again = await second.list();
    expect(again.posts.map((p) => p.id)).toEqual(sent.map((p) => p.id));
    expect(again.ratings[sent[3]!.id]).toEqual({ score: 3, weakest: "ending" });
  });

  it("refuses a rating that is malformed, for an unknown post, too large or not sent as JSON", async () => {
    const { dir, post, list } = await start();
    const id = (await list()).posts[0]!.id;
    expect((await post({ id, score: 6, weakest: null })).status).toBe(400);
    expect((await post({ id, score: 2.5, weakest: null })).status).toBe(400);
    expect((await post({ id, score: 3, weakest: "vibes" })).status).toBe(400);
    expect((await post({ id: "nope", score: 3, weakest: null })).status).toBe(400);
    expect((await post("{not json")).status).toBe(400);
    expect((await post({ id, score: 3, weakest: null, pad: "x".repeat(20_000) })).status).toBe(413);
    // A form post from another site cannot carry a JSON content type without a preflight, which is never answered.
    expect((await post(JSON.stringify({ id, score: 3, weakest: null }), { "content-type": "text/plain" })).status).toBe(415);
    expect(readRatings(dir)).toEqual([]);
  });

  it("answers 404 elsewhere, 405 for the wrong method, and refuses a request addressed to another host name", async () => {
    const { base } = await start();
    expect((await fetch(`${base}/api/unknown`)).status).toBe(404);
    // Browsers ask for an icon; that is not an error worth a red line in the console.
    expect((await fetch(`${base}/favicon.ico`)).status).toBe(204);
    expect((await fetch(`${base}/api/posts`, { method: "DELETE" })).status).toBe(405);
    // fetch will not send a made-up Host header, so this one goes through node:http.
    const status = await new Promise<number>((resolve, reject) => {
      const { hostname, port } = new URL(base);
      request({ hostname, port, path: "/api/posts", headers: { host: "evil.example.test" } }, (res) => (res.resume(), resolve(res.statusCode ?? 0))).on("error", reject).end();
    });
    expect(status).toBe(403);
  });

  it("starts with no ratings when the ratings file is damaged, and keeps the damaged file", async () => {
    const dir = mkdtempSync(join(tmpdir(), "orbit-rate-"));
    writeFileSync(join(dir, "ratings.json"), "{broken");
    const { list, post } = await start(dir);
    const { posts: sent, ratings } = await list();
    expect(ratings).toEqual({});
    await post({ id: sent[0]!.id, score: 1, weakest: null });
    expect(readRatings(dir)).toHaveLength(1);
    expect(readFileSync(join(dir, "ratings.damaged.json"), "utf8")).toBe("{broken");
  });
});

describe("briefFor", () => {
  it("is three lines: who writes, who reads, and the rules that matter", () => {
    const lines = briefFor(persona).split("\n");
    expect(lines).toHaveLength(3);
    expect(lines[0]).toMatch(/Support lead/);
    expect(lines[2]).toMatch(/No emojis/);
    expect(lines[2]).toMatch(/synergy/);
  });

  it("says so when the persona has given nothing", () => {
    const lines = briefFor({ ...persona, memory: {}, material: "none" }).split("\n");
    expect(lines).toHaveLength(3);
    expect(lines[2]).toMatch(/no writing rules/i);
  });
});

describe("the rating page", () => {
  it("is one self-contained document: no outside scripts, styles, fonts or images", () => {
    expect(RATE_PAGE.startsWith("<!doctype html>")).toBe(true);
    expect(RATE_PAGE).not.toMatch(/(?:src|href)\s*=\s*["']https?:/i);
    expect(RATE_PAGE).not.toMatch(/@import|url\(/i);
  });

  it("has five score buttons, six weakest-part chips, back and next, a counter and a see-more control", () => {
    expect(RATE_PAGE.match(/data-score="[1-5]"/g)).toHaveLength(5);
    expect(RATE_PAGE.match(/data-weakest="/g)).toHaveLength(6);
    for (const id of ["back", "next", "counter", "more"]) expect(RATE_PAGE, id).toContain(`id="${id}"`);
    expect(RATE_PAGE).toMatch(/max-width:\s*375px/);
  });

  it("never puts a post's text into the page as markup", () => {
    expect(RATE_PAGE).not.toMatch(/innerHTML|insertAdjacentHTML|document\.write/);
  });
});
