import { clerk } from "@clerk/testing/playwright";
import { expect, test } from "@playwright/test";
import { axeCheck, expectNoHorizontalScroll } from "./helpers/shots";

/**
 * The public pages are served from the app origin: signed out, "/" is REWRITTEN to /welcome (the URL stays "/"), the
 * header's only account action is Sign in, and /privacy and /terms are public. Signed in, "/" is the app home.
 */
test.setTimeout(180_000);

test.describe("signed out", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test('"/" shows the home page with Sign in as the only account action, URL unchanged', async ({ page }) => {
    await page.goto("/");
    expect(new URL(page.url()).pathname).toBe("/");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Posts that sound like you wrote them.");
    const header = page.getByRole("banner");
    await expect(header.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/sign-in");
    await expect(header.getByRole("link", { name: "Orbit home" })).toHaveAttribute("href", "/");
    await expect(header.getByRole("button", { name: /Switch to (day|night)/ })).toBeVisible();
    await expect(page.getByRole("link", { name: "Start writing" }).first()).toHaveAttribute("href", "/sign-up");
    await expect(page.locator('footer a[href="/privacy"]')).toHaveCount(1);
    await expect(page.locator('footer a[href="/terms"]')).toHaveCount(1);
  });

  test("the home page is a full page: every section is there, and each drawing is credited", async ({ page }) => {
    await page.goto("/welcome");
    for (const name of [
      "From a blank page to a post you would sign.",
      "One desk for the whole post.",
      "You stay the author.",
      "People with something to say and little time to say it.",
      "Asked before starting.",
      "Write the next one in your own voice.",
    ]) {
      await expect(page.getByRole("heading", { level: 2, name })).toBeAttached();
    }
    await expect(page.getByText("Edward William Cooke, Dieppe, West Pier, 1854")).toBeAttached();
    await expect(page.getByText(/public domain, from the open collection of the Art Institute of Chicago/)).toBeAttached();
  });

  test("the home page makes no claim the product cannot back: no customers, prices, or posting for you", async ({ page }) => {
    await page.goto("/welcome");
    const text = (await page.locator("#coast").innerText()).toLowerCase();
    // The example sheets may mention a writer's own customers or prices; what must not appear is a claim about Orbit's.
    for (const banned of ["trusted by", "loved by", "followers", "testimonial", "per month", "/mo", "free trial", "schedule", "auto-post", "comments and dms"]) {
      expect(text, `"${banned}" should not appear`).not.toContain(banned);
    }
    // The first question is open from the start and says who publishes; the others open on a press.
    await expect(page.getByText("When a post is ready you copy it and publish it on LinkedIn yourself.")).toBeVisible();
    const answer = page.getByText("Orbit keeps your voice, your notes and your posts in one place");
    await expect(answer).toBeHidden();
    await page.getByText("How is this different from asking a chatbot?").click();
    await expect(answer).toBeVisible();
  });

  test("/privacy and /terms load without signing in", async ({ page }) => {
    for (const [path, title] of [["/privacy", "Privacy"], ["/terms", "Terms"]] as const) {
      const res = await page.goto(path);
      expect(res?.status()).toBe(200);
      expect(new URL(page.url()).pathname).toBe(path);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
      await expect(page.locator("[data-placeholder]")).toContainText("will be published here before launch");
    }
  });

  test("other app routes still go to sign-in", async ({ page }) => {
    await page.goto("/posts");
    await expect(page).toHaveURL(/\/sign-in/);
  });

  // Reduced motion, so axe never samples a reveal mid-animation. Not "networkidle": Clerk's bot-protection probes keep
  // polling a third-party host for as long as the page is open, so the network never goes idle.
  for (const width of [1440, 390]) {
    for (const colorScheme of ["light", "dark"] as const) {
      test(`/welcome at ${width}, ${colorScheme}: axe has no serious or critical issues, no horizontal scroll`, async ({ page }) => {
        await page.emulateMedia({ reducedMotion: "reduce", colorScheme });
        await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
        await page.goto("/welcome", { waitUntil: "load" });
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
        await page.evaluate(() => document.fonts.ready);
        await expectNoHorizontalScroll(page);
        await axeCheck(page);
      });
    }
  }

  // The app-wide rule for reduced motion keeps a 150 ms fade and nothing else, so the page must come to rest: no lamp,
  // gull, shimmer or line boil left running, and nothing waiting on a scroll to appear.
  test("with reduced motion the home page comes to rest and hides nothing", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/welcome", { waitUntil: "load" });
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const running = () =>
      page.evaluate(() =>
        document
          .getAnimations()
          .filter((a) => a.playState === "running" && (a.effect as KeyframeEffect | null)?.target?.closest("#coast"))
          .map((a) => (a as CSSAnimation).animationName ?? "fade"),
      );
    await expect.poll(running, { timeout: 3000 }).toEqual([]);
    const hidden = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>("[data-reveal]")].filter((el) => getComputedStyle(el).opacity !== "1").length);
    expect(hidden).toBe(0);
    expect(await page.evaluate(() => getComputedStyle(document.querySelector(".art-boil")!).filter)).toBe("none");
  });
});

test.describe("signed in", () => {
  const email = process.env.E2E_CLERK_USER_EMAIL;
  test.skip(!email, "Set E2E_CLERK_USER_EMAIL to a Clerk dev-instance test user");

  test('"/" is the app home, not the marketing page', async ({ page }) => {
    await page.goto("/sign-in");
    await clerk.signIn({ page, emailAddress: email! });
    await page.goto("/");
    await expect(page.getByRole("heading", { name: /What are we putting out there\?/ })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Main" })).toBeVisible();
  });
});
