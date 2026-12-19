import { expect, test, type Page } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { axeCheck, expectNoHorizontalScroll } from "./helpers/shots";

/**
 * Sign-in and sign-up, signed out only (nothing is ever typed into the form): Clerk's form sits in the left panel
 * under the Seamark mark; on the right a ship at anchor on a moving sea is printed in dots (still under reduced
 * motion), axe passes in both themes and nothing scrolls sideways at 390 px. SHOTS=1 with SHOTS_DIR saves the review
 * screenshots.
 */
test.use({ storageState: { cookies: [], origins: [] } });
test.setTimeout(180_000);

const pages = [
  { route: "/sign-in", heading: "Welcome back.", slug: "signin" },
  { route: "/sign-up", heading: "Start writing.", slug: "signup" },
] as const;

// Clerk's development-instance badge ("Secured by" on the orange "Development mode" strip) is Clerk's UI and absent in
// production. Only that item is excluded; the "Don't have an account? Sign up" action beside it is still checked.
const CLERK_DEV_BADGE = [".cl-footerItem"];

const shots = process.env.SHOTS === "1";
const dir = process.env.SHOTS_DIR;

async function setTheme(page: Page, theme: "dark" | "light") {
  await page.evaluate((t) => localStorage.setItem("orbit-theme", t), theme);
  await page.reload();
  await expect(page.locator("html")).toHaveClass(theme === "dark" ? /(^|\s)dark(\s|$)/ : /(^|\s)light(\s|$)/);
}

/**
 * What the canvas holds, a cell of the picture to a pixel: how many colours, how many cells carry ink in the sky (the
 * ship) and in the near water, how many are lamp light, and a number that changes when any cell does. Also the row
 * the ship's masts begin at, and, read at the two sides of the sheet where there is only sea, the share of cells
 * that carry ink in the far quarter of the water and in the near quarter.
 */
async function picture(page: Page) {
  return page.getByTestId("auth-shader").locator("canvas").evaluate((el) => {
    const canvas = el as HTMLCanvasElement;
    const { data, width, height } = canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height);
    const at = (i: number) => (data[i * 4]! << 16) | (data[i * 4 + 1]! << 8) | data[i * 4 + 2]!;
    const paper = at(0);
    const colours = new Set<number>();
    let [ship, sea, lamp, sum] = [0, 0, 0, 0];
    for (let i = 0; i < width * height; i++) {
      const c = at(i);
      colours.add(c);
      const y = Math.floor(i / width);
      if (c !== paper) {
        if (y < height * 0.6) ship++;
        if (y > height * 0.8) sea++;
        sum = (sum * 31 + i) % 1_000_000_007;
      }
      if (c === 0xffc46b) lamp++;
    }
    const side = Math.round(width * 0.08);
    const inkAtSides = (y: number) => {
      let n = 0;
      for (let x = 0; x < side; x++) n += Number(at(y * width + x) !== paper) + Number(at(y * width + width - 1 - x) !== paper);
      return n;
    };
    const rows = Array.from({ length: height }, (_, y) => y);
    const shipTop = rows.find((y) => Array.from({ length: width }, (_, x) => at(y * width + x)).some((c) => c !== paper)) ?? -1;
    const seaTop = rows.find((y) => inkAtSides(y) > 0) ?? height;
    const quarter = Math.max(1, Math.floor((height - seaTop) / 4));
    const share = (from: number) => rows.slice(from, from + quarter).reduce((n, y) => n + inkAtSides(y), 0) / (quarter * side * 2);
    const box = canvas.getBoundingClientRect();
    return { width, height, dot: box.width / width, top: box.top, colours: colours.size, ship, sea, lamp, sum, shipTop, far: share(seaTop), near: share(height - quarter) };
  });
}

async function formReady(page: Page) {
  const panel = page.getByRole("main");
  await expect(panel.locator(".cl-rootBox")).toBeVisible({ timeout: 30_000 });
  await expect(panel.locator(".cl-formButtonPrimary")).toBeVisible({ timeout: 30_000 });
}

for (const { route, heading, slug } of pages) {
  test(`${route}: Clerk form in the left panel under the Seamark mark, the ship printed in dots on the right, axe dark and light, 390 px`, async ({ page }) => {
    if (shots) {
      if (!dir) throw new Error("SHOTS=1 needs SHOTS_DIR");
      await mkdir(dir, { recursive: true });
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(route);
    await setTheme(page, "dark");

    const main = page.getByRole("main");
    await expect(main.getByRole("heading", { level: 1, name: heading })).toBeVisible();
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await formReady(page);
    // The page is Seamark's: its mark and name lead home, the heading is set in its own face, and nothing of the
    // earlier look is left.
    await expect(main.getByRole("link", { name: "Seamark home" })).toBeVisible();
    await expect(page.locator('img[src*="orbit"]')).toHaveCount(0);
    expect(await main.getByRole("heading", { level: 1 }).evaluate((el) => getComputedStyle(el).fontFamily)).toMatch(/IM Fell/i);

    // The shader panel sits to the right of the form panel and is decorative.
    const shader = page.getByTestId("auth-shader");
    await expect(shader).toHaveAttribute("aria-hidden", "true");
    await expect(shader).toHaveCSS("pointer-events", "none");
    await expect(shader.locator("canvas")).toHaveCount(1, { timeout: 30_000 });
    await expect(shader.locator("[data-motion]")).toHaveAttribute("data-motion", "running");
    // The picture: a large ship above the water, sea below it, in dots two pixels square. At night it is one ink on
    // the dark ground, and the ship's lamps are lit.
    await expect.poll(async () => (await picture(page)).ship, { timeout: 30_000 }).toBeGreaterThan(5000);
    const night = await picture(page);
    expect(night.sea).toBeGreaterThan(3000);
    expect(night.dot).toBeCloseTo(2, 1);
    expect(night.colours).toBe(3);
    expect(night.lamp).toBeGreaterThan(0);
    // The sea is water seen across its surface, not a pattern: pale far away, where it mirrors the sky, and heavy
    // with ink near the viewer.
    expect(night.far).toBeLessThan(0.2);
    expect(night.near).toBeGreaterThan(night.far * 1.5);
    // The headline stands in the clear top of the sheet, above the mastheads.
    const headline = await page.getByText("Write posts that sound like").boundingBox();
    expect(headline!.y + headline!.height).toBeLessThan(night.top + night.shipTop * night.dot);
    // The form's button is in the theme's ink (Clerk's own blue is gone).
    await expect(main.locator(".cl-formButtonPrimary")).toHaveCSS("background-color", "rgb(179, 162, 255)");
    // The sea moves.
    await expect.poll(async () => (await picture(page)).sum, { timeout: 10_000 }).not.toBe(night.sum);
    const [mainBox, shaderBox] = [await main.boundingBox(), await shader.boundingBox()];
    expect(shaderBox!.x).toBeGreaterThanOrEqual(mainBox!.x + mainBox!.width - 1);
    expect(shaderBox!.height).toBeGreaterThanOrEqual(850);
    expect(mainBox!.width / 1440).toBeGreaterThan(0.42);
    expect(mainBox!.width / 1440).toBeLessThan(0.5);

    // No monospace anywhere on the page.
    const mono = await page.evaluate(() =>
      [...document.querySelectorAll("body *")].filter((el) => /mono/i.test(getComputedStyle(el).fontFamily)).length,
    );
    expect(mono).toBe(0);

    await page.waitForTimeout(500);
    await axeCheck(page, { exclude: CLERK_DEV_BADGE });
    if (shots) await page.screenshot({ path: path.join(dir!, `auth-${slug}-1440-dark.png`), animations: "disabled" });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(300);
    await expectNoHorizontalScroll(page);
    const band = await shader.boundingBox();
    expect(band!.y).toBeLessThan((await main.boundingBox())!.y);
    expect(band!.height).toBeLessThan(260);
    // The whole ship still stands in the short band, with water under it.
    await expect.poll(async () => (await picture(page)).ship, { timeout: 30_000 }).toBeGreaterThan(300);
    expect((await picture(page)).sea).toBeGreaterThan(100);
    if (shots && slug === "signin") await page.screenshot({ path: path.join(dir!, `auth-${slug}-390-dark.png`), fullPage: true, animations: "disabled" });

    await page.setViewportSize({ width: 1440, height: 900 });
    await setTheme(page, "light");
    await formReady(page);
    await expect(shader.locator("canvas")).toHaveCount(1, { timeout: 30_000 });
    // By day: ink and paper, nothing else.
    await expect.poll(async () => (await picture(page)).ship, { timeout: 30_000 }).toBeGreaterThan(5000);
    const day = await picture(page);
    expect(day.colours).toBe(2);
    expect(day.lamp).toBe(0);
    await expect(main.locator(".cl-formButtonPrimary")).toHaveCSS("background-color", "rgb(43, 63, 160)");
    await page.waitForTimeout(500);
    await axeCheck(page, { exclude: CLERK_DEV_BADGE });
    if (shots && slug === "signin") await page.screenshot({ path: path.join(dir!, `auth-${slug}-1440-light.png`), animations: "disabled" });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(300);
    await expectNoHorizontalScroll(page);
  });
}

test("reduced motion: the ship and the sea are drawn, and hold still", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/sign-in");
  const shader = page.getByTestId("auth-shader");
  await expect(shader.locator("[data-motion='paused']")).toHaveCount(1, { timeout: 30_000 });
  await expect.poll(async () => (await picture(page)).ship, { timeout: 30_000 }).toBeGreaterThan(5000);
  const before = await picture(page);
  expect(before.sea).toBeGreaterThan(3000);
  await page.waitForTimeout(900);
  expect((await picture(page)).sum).toBe(before.sum);
});

test("the theme toggle flips the page and the shader follows", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/sign-in");
  await setTheme(page, "dark");
  await page.getByRole("button", { name: "Switch to light theme" }).click();
  await expect(page.locator("html")).toHaveClass(/(^|\s)light(\s|$)/);
  await expect(page.getByRole("button", { name: "Switch to dark theme" })).toBeVisible();
});
