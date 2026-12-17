import { clerk } from "@clerk/testing/playwright";
import { expect, test, type Page } from "@playwright/test";
import { axeCheck, captureSet, expectNoHorizontalScroll } from "./helpers/shots";

// Task R2★ showpiece: shell + home. Accessible names are load-bearing (system.md section 12).
const email = process.env.E2E_CLERK_USER_EMAIL;
const HEADING = /What are we putting out there\?/;

test.skip(!email, "Set E2E_CLERK_USER_EMAIL to a Clerk dev-instance test user");

async function signInHome(page: Page) {
  await page.goto("/sign-in");
  await clerk.signIn({ page, emailAddress: email! });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: HEADING })).toBeVisible();
}

test("home heading keeps its exact accessible name while the lines animate", async ({ page }) => {
  await signInHome(page);
  const heading = page.getByRole("heading", { level: 1, name: HEADING });
  await expect(heading).toBeVisible();
  // The line reveal masks the heading's real text: the full sentence, once, from the first frame.
  await expect(heading).toHaveText(/^Good (morning|afternoon|evening)\. What are we putting out there\?$/);
  expect(await heading.locator(".line-reveal__line").count()).toBe(2);
  // Interaction-critical controls exist from the first frame.
  await expect(page.getByLabel("Message")).toBeVisible();
  await expect(page.getByRole("button", { name: "Send" })).toBeDisabled();
  await expect(page.getByRole("list", { name: "Ways to start" }).getByRole("button")).toHaveCount(5);
});

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("no canvas, final frames only", async ({ page }) => {
    await signInHome(page);
    await page.mouse.move(600, 400);
    await page.waitForTimeout(1500);
    await expect(page.locator("canvas")).toHaveCount(0);
    // Line art renders complete: no stroke is left undrawn.
    const undrawn = await page.evaluate(() => [...document.querySelectorAll(".draw path")].filter((el) => parseFloat(getComputedStyle(el).strokeDashoffset) > 0).length);
    expect(undrawn).toBe(0);
    const running = await page.evaluate(() =>
      document.getAnimations().filter((a) => a.playState === "running" && (a.effect?.getTiming().duration as number) > 1).length,
    );
    expect(running).toBe(0);
    await expect(page.locator(".line-reveal__line > span").first()).toHaveCSS("transform", /^(none|matrix\(1, 0, 0, 1, 0, 0\))$/);
    // Lenis does not smooth under reduced motion: one wheel tick moves the sheet within a frame.
    await page.goto("/settings/memories");
    // Lenis adds its class after hydration, so wait for it before reading the mode.
    await expect
      .poll(() =>
        page.evaluate(() => {
          const sheet = document.querySelector<HTMLElement>("[data-sheet] .lenis");
          if (!sheet) return "no-lenis";
          return sheet.classList.contains("lenis-smooth") ? "smooth" : "native";
        }),
      )
      .toBe("native");
  });
});

test("axe: no serious or critical violations on home, day and night", async ({ page }) => {
  await signInHome(page);
  await page.waitForTimeout(1500);
  await axeCheck(page);
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(page.locator("html")).toHaveClass(/(^|\s)dark(\s|$)/);
  await axeCheck(page);
});

test("390 px: no horizontal scroll, the places are in the bottom bar, history opens as a drawer", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signInHome(page);
  await page.waitForTimeout(1200);
  await expectNoHorizontalScroll(page);
  await page.emulateMedia({ colorScheme: "dark" });
  await expectNoHorizontalScroll(page);
  await page.emulateMedia({ colorScheme: "light" });
  const places = page.getByRole("navigation", { name: "Primary" });
  await expect(places.getByRole("link")).toHaveText(["Write", "Posts", "Ideas", "Library"]);
  await expect(places.getByRole("link", { name: "Write" })).toHaveAttribute("aria-current", "page");
  await page.getByRole("button", { name: "History", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "History" })).toBeVisible();
  await expect(page.getByRole("dialog").getByRole("link", { name: "New draft" })).toBeVisible();
  await page.getByRole("button", { name: "Close history" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("route change: focus moves to the new heading or the main landmark, instantly", async ({ page }) => {
  await signInHome(page);
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Posts" }).click();
  await expect(page).toHaveURL(/\/posts$/);
  await expect(page.getByRole("heading", { level: 1, name: "Posts" })).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(() => {
        const a = document.activeElement;
        return a?.tagName === "H1" || a?.tagName === "MAIN";
      }),
    )
    .toBe(true);
  // No page transition: no view-transition pseudo-elements animate and no transition wrapper exists; the page's own
  // rules may still be drawing in (within-page motion).
  const transitioning = await page.evaluate(() => ({
    viewTransitions: document.getAnimations().filter((a) => (a.effect as KeyframeEffect | null)?.pseudoElement?.startsWith("::view-transition")).length,
    wrappers: document.querySelectorAll("[class*='page-print'], [data-route-transition]").length,
  }));
  expect(transitioning).toEqual({ viewTransitions: 0, wrappers: 0 });
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Write" }).click();
  await expect(page.getByRole("heading", { name: HEADING })).toBeVisible();
});

test("the desk: four places in the bar, no sidebar, history in a drawer (button, Ctrl+B, Esc)", async ({ page }) => {
  await signInHome(page);
  const bar = page.getByRole("banner");
  const main = bar.getByRole("navigation", { name: "Main" });
  await expect(main.getByRole("link")).toHaveText([/^Write/, "Posts", "Ideas", "Library"]);
  await expect(main.getByRole("link", { name: "Write" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("complementary")).toHaveCount(0);

  const history = page.getByRole("dialog", { name: "History" });
  await bar.getByRole("button", { name: "History", exact: true }).click();
  await expect(history).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(history).toHaveCount(0);
  await page.keyboard.press("Control+b");
  await expect(history).toBeVisible();
  await history.getByRole("link", { name: "New draft" }).click();
  await expect(history).toHaveCount(0);
  await expect(page.getByRole("heading", { name: HEADING })).toBeVisible();

  // A place with more than one page shows its tabs under the bar; the place stays marked on every tab.
  await main.getByRole("link", { name: "Ideas" }).click();
  const tabs = page.getByRole("navigation", { name: "Ideas" });
  await expect(tabs.getByRole("link")).toHaveText(["For you", "Strategy"]);
  await tabs.getByRole("link", { name: "Strategy" }).click();
  await expect(page).toHaveURL(/\/strategy$/);
  await expect(tabs.getByRole("link", { name: "Strategy" })).toHaveAttribute("aria-current", "page");
  await expect(main.getByRole("link", { name: "Ideas" })).toHaveAttribute("aria-current", "page");
});

test("screenshots: 1440 and 390, day and night", async ({ page }) => {
  await signInHome(page);
  await page.waitForTimeout(1600);
  await captureSet(page, "showpiece");
});
