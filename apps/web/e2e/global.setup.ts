import { execFileSync } from "node:child_process";
import { clerk, clerkSetup } from "@clerk/testing/playwright";
import { expect, test as setup } from "@playwright/test";
import { resolveTestDatabaseUrl } from "../../../packages/db/src/test-db";

/**
 * E2E_CLERK_USER_EMAIL must be a dedicated Clerk dev-instance test user, never a real account: this setup resets it.
 *
 * On a fresh user the first signed-in visit creates the account, its team and a default profile (getAccount ->
 * ensureAccount). After that the user is brought to a known state through the app's own routes and screens: chats
 * left by an aborted run are deleted, "E2E profile …" profiles left by shell.spec are deleted, the default profile is
 * the current one, and memory lines left by memories.spec are deleted. Only one suite may use the test user at a time:
 * shell.spec switches the current profile, which every other spec reads. Specs seed anything else they need themselves (strategy.spec seeds its strategy).
 *
 * Before any of that, the server must prove it runs on the isolated test database (`pnpm dev:e2e`): the run stops
 * unless GET /api/dev/db-name names a `_test` database. The test database starts empty, so the preset writing styles
 * are seeded into it (idempotent); the account itself is created by the first signed-in visit.
 */
const email = process.env.E2E_CLERK_USER_EMAIL;

setup.describe.configure({ mode: "serial" });

setup("server uses the isolated _test database", async ({ request }) => {
  const res = await request.get("/api/dev/db-name");
  expect(
    res.ok(),
    `GET /api/dev/db-name: ${res.status()}. Start the app with \`pnpm --filter @brandloop/web dev:e2e\` (test database, AI_MOCK_MODEL=1), not \`pnpm dev\`.`,
  ).toBe(true);
  const { database, isTest } = (await res.json()) as { database: string; isTest: boolean };
  if (!isTest) throw new Error(`Refusing to run e2e: the app server is connected to "${database}", not a _test database.`);
});

setup("test database: preset writing styles", async () => {
  execFileSync("pnpm", ["--filter", "@brandloop/db", "exec", "tsx", "prisma/seed-test.ts"], {
    stdio: "inherit",
    env: { ...process.env, DATABASE_URL: resolveTestDatabaseUrl() },
  });
});

setup("test user: image credits, visuals and brand theme reset", async () => {
  setup.skip(!email, "Set E2E_CLERK_USER_EMAIL to a Clerk dev-instance test user");
  execFileSync("pnpm", ["--filter", "@brandloop/db", "exec", "tsx", "prisma/reset-test-visuals.ts"], {
    stdio: "inherit",
    env: { ...process.env, DATABASE_URL: resolveTestDatabaseUrl(), E2E_EMAIL: email },
  });
});

setup("clerk testing token", async () => {
  await clerkSetup();
});

setup("test user: account, default profile, no leftovers", async ({ page }) => {
  setup.skip(!email, "Set E2E_CLERK_USER_EMAIL to a Clerk dev-instance test user");
  setup.setTimeout(120_000);

  await page.goto("/sign-in");
  await clerk.signIn({ page, emailAddress: email! });
  // First visit provisions the account and its default profile. A fresh profile starts un-onboarded and the app sends it
  // to /onboarding, so the test user's profiles are marked onboarded through the dev route before the next visit.
  await page.goto("/");
  const ready = await page.request.post("/api/dev/onboarding", { data: { mode: "ready" } });
  expect(ready.ok(), `POST /api/dev/onboarding ready: ${ready.status()}`).toBe(true);
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /What are we putting out there\?/ })).toBeVisible({ timeout: 60_000 });

  // The leftover-profile cleanup used /settings/team, which is switched off in lib/features.ts (the spec that makes them is skipped).


  // Memory lines left by an aborted memories.spec run ("Runs a … design studio <stamp>"), deleted from the Memories screen.
  await page.goto("/settings/memories");
  await expect(page.getByRole("heading", { level: 1, name: "Memories" })).toBeVisible();
  const staleLine = page.getByRole("button", { name: /^Delete: Runs a (6-person )?design studio [a-z0-9]+$/ });
  while ((await staleLine.count()) > 0) {
    const label = (await staleLine.first().getAttribute("aria-label")) ?? "";
    await staleLine.first().click();
    await page.getByRole("button", { name: "Delete memory" }).click();
    await expect(page.getByText("Memory deleted")).toBeVisible();
    await expect(page.getByRole("button", { name: label, exact: true })).toHaveCount(0);
  }

  // Chats left by an aborted run, deleted through the chat API.
  for (;;) {
    const res = await page.request.get("/api/history?limit=100");
    expect(res.ok(), `GET /api/history: ${res.status()}`).toBe(true);
    const { chats } = (await res.json()) as { chats: { id: string }[] };
    if (chats.length === 0) break;
    for (const { id } of chats) {
      const del = await page.request.delete(`/api/chat/${id}`);
      expect(del.ok(), `DELETE /api/chat/${id}: ${del.status()}`).toBe(true);
    }
  }
});
