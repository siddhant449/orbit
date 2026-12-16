/**
 * A local page for the owner to rate posts blind. It runs on this machine only (127.0.0.1), sends the browser no
 * scores, case ids or request kinds, and writes each rating straight to `ratings.json` in the run folder.
 */
import { copyFileSync, existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { z } from "zod";
import { bannedWordsFromRules } from "../../src/writing/patterns";
import { WEAKEST_PARTS, pickForRating, ratingKey, type Rating } from "./calibrate";
import { RATE_PAGE } from "./rate-page";
import type { RunFile } from "./report";
import type { EvalCase, Persona } from "./types";

export const RATE_PORT = 4477;
const RATINGS_FILE = "ratings.json";
const MAX_BODY = 4_096;

const RatingSchema = z.object({
  key: z.string().min(1).max(200),
  score: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)]),
  weakest: z.enum(WEAKEST_PARTS).nullable(),
  at: z.string(),
});
const SubmitSchema = z.object({ id: z.string().max(40), score: RatingSchema.shape.score, weakest: RatingSchema.shape.weakest });

/** The ratings saved so far; none when the file is missing or unreadable. */
export function readRatings(dir: string): Rating[] {
  const file = join(dir, RATINGS_FILE);
  if (!existsSync(file)) return [];
  try {
    const parsed = z.array(RatingSchema).safeParse(JSON.parse(readFileSync(file, "utf8")));
    return parsed.success ? parsed.data : [];
  } catch {
    return [];
  }
}

function writeRatings(dir: string, ratings: Rating[]): void {
  const file = join(dir, RATINGS_FILE);
  const tmp = `${file}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(ratings, null, 2)}\n`);
  renameSync(tmp, file);
}

/** A ratings file that cannot be read is set aside, never overwritten: it may hold an hour of the owner's work. */
function setAsideIfDamaged(dir: string): void {
  const file = join(dir, RATINGS_FILE);
  if (!existsSync(file)) return;
  try {
    if (z.array(RatingSchema).safeParse(JSON.parse(readFileSync(file, "utf8"))).success) return;
  } catch {
    // fall through
  }
  copyFileSync(file, join(dir, "ratings.damaged.json"));
}

const ruleLines = (markdown: string) =>
  markdown.split("\n").filter((l) => /^\s*[-*•]\s+/.test(l)).map((l) => l.replace(/^\s*[-*•]\s+/, "").trim());

/** Three lines for the rater: who writes, who reads, and the rules the post had to follow. */
export function briefFor(p: Persona): string {
  const who = `${p.profile.jobTitle}, ${p.profile.company}. Writes in ${p.profile.language === "en-GB" ? "British" : "American"} English; voice: ${p.voice}.`;
  const audience = p.strategy
    ? `Readers: ${p.strategy.audienceBalance.map((a) => a.note).filter(Boolean).slice(0, 2).join("; ") || p.strategy.positioning}`
    : "Readers: not described.";
  const rules = p.memory["writing/rules"] ?? "";
  const banned = bannedWordsFromRules(rules);
  const stated = ruleLines(rules).filter((l) => !banned.includes(l.toLowerCase()) && !banned.includes(l)).slice(0, 6);
  const line = [stated.join("; "), banned.length ? `Banned words: ${banned.join(", ")}` : ""].filter(Boolean).join(". ");
  return [who, audience.replace(/\n+/g, " "), line ? `Rules: ${line.replace(/\n+/g, " ")}` : "Rules: no writing rules given."].join("\n");
}

function send(res: ServerResponse, status: number, body: unknown, type = "application/json; charset=utf-8"): void {
  res.writeHead(status, { "content-type": type, "cache-control": "no-store", "x-content-type-options": "nosniff" });
  res.end(typeof body === "string" ? body : JSON.stringify(body));
}

function readBody(req: IncomingMessage): Promise<string | null> {
  return new Promise((resolve) => {
    let size = 0;
    const chunks: Buffer[] = [];
    let over = false;
    req.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_BODY) over = true;
      else chunks.push(chunk);
    });
    req.on("end", () => resolve(over ? null : Buffer.concat(chunks).toString("utf8")));
    req.on("error", () => resolve(null));
  });
}

/** Only requests addressed to this machine by its loopback name are served, so another site's page cannot reach it by a made-up host name. */
const localHost = (host: string | undefined) => /^(127\.0\.0\.1|localhost)(:\d+)?$/.test(host ?? "");

/**
 * The server for one run's ratings. The browser gets an opaque id per post (r1, r2, …); the real case key stays here
 * and is what `ratings.json` records.
 */
export function createRatingServer(dir: string, run: RunFile, lookup: { personas: Persona[]; cases: EvalCase[] }): Server {
  setAsideIfDamaged(dir);
  const picked = pickForRating(run);
  const keyOf = new Map(picked.map((p, i) => [`r${i + 1}`, ratingKey(p)]));
  const idOf = new Map([...keyOf].map(([id, key]) => [key, id]));
  const posts = picked.map((p, i) => {
    const persona = lookup.personas.find((x) => x.id === p.personaId);
    return { id: `r${i + 1}`, brief: persona ? briefFor(persona) : "Writer not described.\nReaders: not described.\nRules: no writing rules given.", request: lookup.cases.find((c) => c.id === p.caseId)?.request ?? "", text: p.text };
  });

  return createServer((req, res) => {
    void (async () => {
      if (!localHost(req.headers.host)) return send(res, 403, { error: "This page is only served on this machine." });
      const path = (req.url ?? "/").split("?")[0];
      if (path === "/") return req.method === "GET" ? send(res, 200, RATE_PAGE, "text/html; charset=utf-8") : send(res, 405, { error: "Method not allowed" });
      if (path === "/favicon.ico") return void res.writeHead(204).end();
      if (path === "/api/posts") {
        if (req.method !== "GET") return send(res, 405, { error: "Method not allowed" });
        const ratings: Record<string, { score: number; weakest: string | null }> = {};
        for (const r of readRatings(dir)) {
          const id = idOf.get(r.key);
          if (id) ratings[id] = { score: r.score, weakest: r.weakest };
        }
        return send(res, 200, { posts, ratings });
      }
      if (path === "/api/ratings") {
        if (req.method !== "POST") return send(res, 405, { error: "Method not allowed" });
        if (!/^application\/json\b/i.test(req.headers["content-type"] ?? "")) return send(res, 415, { error: "Send JSON" });
        const body = await readBody(req);
        if (body === null) return send(res, 413, { error: "Too large" });
        let json: unknown;
        try {
          json = JSON.parse(body);
        } catch {
          return send(res, 400, { error: "Not JSON" });
        }
        const parsed = SubmitSchema.safeParse(json);
        const key = parsed.success ? keyOf.get(parsed.data.id) : undefined;
        if (!parsed.success || !key) return send(res, 400, { error: "Not a rating for one of these posts" });
        const rating: Rating = { key, score: parsed.data.score, weakest: parsed.data.weakest, at: new Date().toISOString() };
        writeRatings(dir, [...readRatings(dir).filter((r) => r.key !== key), rating]);
        return send(res, 200, { ok: true });
      }
      return send(res, 404, { error: "Not found" });
    })().catch(() => {
      if (!res.headersSent) send(res, 500, { error: "Something went wrong" });
    });
  });
}

/** Listens on 127.0.0.1 at `port`, or the next free port (up to 20 above). Port 0 takes any free port. Returns the port. */
export function listenLocal(server: Server, port = RATE_PORT): Promise<number> {
  return new Promise((resolve, reject) => {
    let tries = 0;
    const attempt = (p: number) => {
      const onError = (err: NodeJS.ErrnoException) => {
        if (err.code === "EADDRINUSE" && p !== 0 && tries++ < 20) attempt(p + 1);
        else reject(err);
      };
      server.once("error", onError);
      server.listen(p, "127.0.0.1", () => {
        server.off("error", onError);
        resolve((server.address() as AddressInfo).port);
      });
    };
    attempt(port);
  });
}
