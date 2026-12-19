import { clerk } from "@clerk/testing/playwright";
import { expect, test, type Page } from "@playwright/test";
import sharp from "sharp";
import { axeCheck, expectNoHorizontalScroll } from "./helpers/shots";

/** How much of what is on screen is lamp-coloured (amber), from 0 to 1. */
async function amberShare(page: Page): Promise<number> {
  const { data } = await sharp(await page.screenshot()).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  let amber = 0;
  for (let i = 0; i < data.length; i += 3) if (data[i] > 170 && data[i + 1] > 120 && data[i + 2] < 150 && data[i] - data[i + 2] > 60) amber++;
  return amber / (data.length / 3);
}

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
    await expect(header.getByRole("link", { name: "Seamark home" })).toHaveAttribute("href", "/");
    await expect(header.getByRole("button", { name: /Switch to (day|night)/ })).toBeVisible();
    await expect(page.getByRole("link", { name: "Start writing" }).first()).toHaveAttribute("href", "/sign-up");
    await expect(page.locator('footer a[href="/privacy"]')).toHaveCount(1);
    await expect(page.locator('footer a[href="/terms"]')).toHaveCount(1);
  });

  test("the header's controls can be pressed: the theme button turns day into night and back, page links scroll, Sign in opens", async ({ page }) => {
    await page.goto("/welcome");
    const header = page.getByRole("banner");
    const isNight = () => page.locator("html").evaluate((el) => el.classList.contains("dark"));
    await expect(header.getByRole("button", { name: /Switch to (day|night)/ })).toBeVisible();
    const before = await isNight();
    // Real presses: these fail if anything lies over the header.
    await header.getByRole("button", { name: before ? "Switch to day" : "Switch to night" }).click();
    await expect.poll(isNight).toBe(!before);
    await header.getByRole("button", { name: before ? "Switch to night" : "Switch to day" }).click();
    await expect.poll(isNight).toBe(before);
    await header.getByRole("link", { name: "How it works" }).click();
    await expect(page).toHaveURL(/#how$/);
    await page.evaluate(() => window.scrollTo(0, 0));
    await header.getByRole("link", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/sign-in/);
  });

  test("below the hero the drawings are small and the words lead; the page ends on the night harbour", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/welcome");
    const spots = page.locator("main [data-spot]");
    expect(await spots.count()).toBeGreaterThanOrEqual(8);
    const widths = await spots.evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().width)));
    for (const w of widths) expect(w, `spot widths: ${widths.join(", ")}`).toBeLessThanOrEqual(260);
    // The product is shown, not only described: one sheet for each part of it.
    for (const label of ["Writing style", "Knowledge and memories", "Post preview", "Ideas for you"]) {
      await expect(page.locator("main .coast-sheet").filter({ hasText: label }).first()).toBeAttached();
    }
    const footer = page.getByRole("contentinfo");
    await expect(footer).toHaveClass(/(^|\s)dark(\s|$)/);
    await expect(footer.getByRole("heading", { level: 2, name: "Write the next one in your own voice." })).toBeAttached();
    await expect(footer.getByRole("link", { name: "Start writing" })).toHaveAttribute("href", "/sign-up");
    await expect(footer.locator(".art-plate")).toHaveCount(3);
  });

  test("a drawing is not painted before its picture has arrived: the night harbour's lamps never show as a sheet of colour", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    let arrive!: () => void;
    const held = new Promise<void>((resolve) => (arrive = resolve));
    await page.route("**/art/basin-lights*", async (route) => {
      await held;
      await route.continue();
    });
    await page.goto("/welcome");
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    const plates = page.locator("footer .art-plate");
    // The harbour itself has come; its lamps are still on their way.
    await expect(plates.first()).toHaveCSS("opacity", "0.5");
    await page.waitForTimeout(900);
    for (const lamp of [plates.nth(1), plates.nth(2)]) {
      await expect(lamp).toHaveAttribute("data-on", "false");
      await expect(lamp).toHaveCSS("opacity", "0");
    }
    expect(await amberShare(page)).toBeLessThan(0.01);
    arrive();
    for (const lamp of [plates.nth(1), plates.nth(2)]) await expect(lamp).toHaveAttribute("data-on", "true");
    // Lit: a few small lamps and their reflections, never a sheet.
    await page.waitForTimeout(1200);
    const lit = await amberShare(page);
    expect(lit).toBeGreaterThan(0.0002);
    expect(lit).toBeLessThan(0.05);
  });

  test("the hero's thought: a cloud over the woman on the pier holds what the visitor is thinking, and no post card sits on the drawing", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/welcome");
    const hero = page.locator("main > section").first();
    const cloud = hero.locator(".thought__cloud");
    await expect(cloud).toBeVisible();
    await expect(cloud.locator("p:not(.thought__sizer)")).toHaveText(/I know my work\. I never know what to post about it\./);
    await expect(hero.locator(".coast-post")).toHaveCount(0);
    // The cloud sits in the sky to the right of the headline, clear of it.
    const [h1, box] = await Promise.all([page.getByRole("heading", { level: 1 }).boundingBox(), cloud.boundingBox()]);
    expect(box!.x).toBeGreaterThan(h1!.x + h1!.width);
    expect(box!.x + box!.width).toBeLessThanOrEqual(1440);
  });

  test("LinkedIn is shown as it looks: feed posts with their action row, and one idea in four versions to switch between", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/welcome");
    const posts = page.locator("main .coast-post");
    expect(await posts.count()).toBeGreaterThanOrEqual(2);
    for (const action of ["Like", "Comment", "Repost", "Send"]) await expect(posts.first().getByText(action, { exact: true })).toBeAttached();
    await expect(posts.first().getByText("Example", { exact: true })).toBeAttached();

    const tabs = page.getByRole("tablist", { name: "Versions of the same post" });
    await expect(tabs.getByRole("tab")).toHaveCount(4);
    const panel = page.getByRole("tabpanel");
    await expect(panel).toContainText("Last week we deleted one line from our pricing page.");
    await tabs.getByRole("tab", { name: /From a blank prompt/ }).click();
    await expect(panel).toContainText("thrilled to announce");
    await expect(panel).toContainText("could be anyone\u2019s");
    await tabs.getByRole("tab", { name: /Warm, with a story/ }).click();
    await expect(panel).toContainText("On Tuesday a customer rang me");
    await expect(tabs.getByRole("tab", { name: /Warm, with a story/ })).toHaveAttribute("aria-selected", "true");

    // A chatbot and the product are set side by side: what each starts from, then the same four lines on both.
    const chatbot = page.getByRole("region", { name: "A chatbot" });
    const ours = page.locator("#difference").getByRole("region", { name: "Seamark" });
    await expect(chatbot).toContainText("A blank prompt, every time.");
    for (const chip of ["Your voice", "Your notes", "Your past posts"]) await expect(ours.getByText(chip, { exact: true })).toBeAttached();
    await expect(chatbot.locator("dt")).toHaveText(["Sounds like", "Your facts", "Your rules", "Your drafts"]);
    await expect(ours.locator("dt")).toHaveText(["Sounds like", "Your facts", "Your rules", "Your drafts"]);
    const [a, b] = await Promise.all([chatbot.boundingBox(), ours.boundingBox()]);
    expect(Math.round(a!.y)).toBe(Math.round(b!.y));
    expect(b!.x).toBeGreaterThan(a!.x + a!.width);
    // The ships over the chatbot's desk rest on its top edge. Their hulls end 70% of the way down the cut-out.
    const ships = await chatbot.locator('[data-spot="sails"]').boundingBox();
    const keel = ships!.y + ships!.height * 0.7;
    expect(Math.abs(keel - a!.y), `hulls at ${Math.round(keel)}, desk edge at ${Math.round(a!.y)}`).toBeLessThanOrEqual(5);
  });

  test("the hero's lines and its button begin at one edge, with room between the words and the buttons, and both buttons stand on one row, on a desk and on a phone", async ({ page }) => {
    for (const size of [
      { width: 1440, height: 900 },
      { width: 390, height: 844 },
      { width: 340, height: 740 },
      { width: 320, height: 640 },
    ]) {
      await page.setViewportSize(size);
      await page.goto("/welcome");
      const edges = await page
        .locator("main > section")
        .first()
        .evaluate((hero) => {
          // Where the first letter is painted, not where the box begins.
          const words = (sel: string) => {
            const range = document.createRange();
            range.selectNodeContents(hero.querySelector(sel)!);
            return range.getClientRects()[0].left;
          };
          const rect = (sel: string) => hero.querySelector(sel)!.getBoundingClientRect();
          // A button's own words, leaving out the paint behind them.
          const letters = (sel: string, side: "left" | "right" = "left") => {
            const range = document.createRange();
            range.selectNodeContents([...hero.querySelector(sel)!.childNodes].find((n) => n.nodeType === Node.TEXT_NODE)!);
            return range.getClientRects()[0][side];
          };
          return {
            starts: { eyebrow: words(".coast-eyebrow"), title: words("h1"), lead: words(".type-lead"), button: rect(".ink--full").left },
            paint: rect(".ink--full .ink__paint").left,
            gap: rect(".ink--full").top - rect(".type-lead").bottom,
            // The second button is bare words: whether they have dropped to a row of their own, and where they end.
            second: { below: rect(".ink--line").top >= rect(".ink--full").bottom, right: letters(".ink--line", "right") },
            lead: rect(".type-lead"),
            page: document.documentElement.clientWidth,
          };
        });
      // The two buttons are one row on every screen, and the row ends inside the page's margin.
      expect(edges.second.below, `second button fell under the first (${size.width} wide)`).toBe(false);
      expect(edges.second.right, `${size.width} wide`).toBeLessThanOrEqual(edges.page - edges.starts.eyebrow + 1);
      for (const [name, x] of Object.entries(edges.starts)) {
        expect(Math.abs(x - edges.starts.eyebrow), `${name} starts at ${x.toFixed(1)}, the first line at ${edges.starts.eyebrow.toFixed(1)} (${size.width} wide)`).toBeLessThanOrEqual(1);
      }
      // The oval begins a hair before the box, as a round thing set against a straight edge must; never far from it.
      expect(Math.abs(edges.paint - edges.starts.eyebrow), `paint starts at ${edges.paint.toFixed(1)} (${size.width} wide)`).toBeLessThanOrEqual(8);
      expect(edges.gap, `${size.width} wide`).toBeGreaterThanOrEqual(48);
    }
  });

  test("a button is words in a pen's oval: the main one is ringed from the start and fills under the pointer, a link is ringed only when the pointer comes, and Sign in is ringed and filled", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/welcome");
    const hero = page.locator("main > section").first();
    const header = page.getByRole("banner");
    const main = hero.getByRole("link", { name: "Start writing" });
    const second = hero.getByRole("link", { name: "See how it works" });
    const link = header.getByRole("link", { name: "How it works" });
    const signIn = header.getByRole("link", { name: "Sign in" });
    // The header has no second way to the same place: its only button is Sign in.
    await expect(header.getByRole("link", { name: "Start writing" })).toHaveCount(0);
    // What stands behind a button's words: the oval (how many degrees of it the pen has drawn, and what it is cut
    // from), and the bubble inside it (whether the button has one, how far it has filled, and with what).
    const paint = (el: typeof main) =>
      el.locator(".ink__paint").evaluate((p) => {
        const ring = getComputedStyle(p, "::after");
        const pool = getComputedStyle(p, "::before");
        const fills = pool.content !== "none";
        return { turn: parseFloat(ring.getPropertyValue("--ink-turn")), ring: ring.maskImage, fills, pool: fills ? pool.clipPath : "", ink: pool.backgroundColor };
      });
    const turn = async (el: typeof main) => (await paint(el)).turn;
    const pool = async (el: typeof main) => (await paint(el)).pool;
    const colour = (el: typeof main) => el.evaluate((n) => getComputedStyle(n).color);
    for (const el of [main, second, link, signIn]) {
      await expect(el.locator(".ink__paint")).toHaveCount(1);
      await expect(el.locator(".ink__paint *")).toHaveCount(0);
      // The oval is drawn for this page, in one line of a pen; the wash of etched water is gone.
      const ring = (await paint(el)).ring;
      expect(ring).toContain("data:image/svg+xml");
      expect(ring).not.toContain("sea-water");
    }
    await expect(page.locator('link[href*="sea-water"]')).toHaveCount(0);
    // The main button is ringed without being asked, and is not yet filled: its words are in the page's own ink.
    await expect.poll(() => turn(main)).toBe(360);
    expect((await paint(main)).fills).toBe(true);
    expect(await pool(main)).toMatch(/^circle\(0%/);
    expect(await colour(main)).toBe(await colour(second));
    // The others are bare words until they are pointed at.
    for (const el of [second, link, signIn]) expect(await turn(el)).toBe(0);
    // The oval keeps to the button: no taller than it, and hardly wider.
    const size = await main.evaluate((el) => {
      const box = el.getBoundingClientRect();
      const ink = el.querySelector(".ink__paint")!.getBoundingClientRect();
      return { tall: ink.height / box.height, left: box.left - ink.left, right: ink.right - box.right };
    });
    expect(size.tall).toBeLessThanOrEqual(1);
    expect(size.left).toBeLessThanOrEqual(8);
    expect(size.right).toBeLessThanOrEqual(8);
    // Under the pointer the main button fills, and its words change colour to be read on the filling.
    const bare = await colour(main);
    await main.hover();
    await expect.poll(() => pool(main)).toMatch(/^circle\(1\d\d%/);
    await expect.poll(() => colour(main)).not.toBe(bare);
    // A link gets the oval and nothing else: the second button here, and a link of the header.
    for (const el of [second, link]) {
      const before = await colour(el);
      await el.hover();
      await expect.poll(() => turn(el)).toBe(360);
      expect((await paint(el)).fills).toBe(false);
      if (el === second) expect(await colour(el)).toBe(before);
    }
    // Sign in gets both: the oval, and the bubble inside it.
    expect((await paint(signIn)).fills).toBe(true);
    await signIn.hover();
    await expect.poll(() => turn(signIn)).toBe(360);
    await expect.poll(() => pool(signIn)).toMatch(/^circle\(1\d\d%/);
    await expect.poll(() => colour(signIn)).not.toBe(bare);
    // And loses both when the pointer leaves.
    await page.mouse.move(700, 500);
    await expect.poll(() => turn(signIn)).toBe(0);
    await expect.poll(() => pool(signIn)).toMatch(/^circle\(0%/);
    // No arrows anywhere on a button or a link.
    await expect(page.locator(".ink svg")).toHaveCount(0);
    // The filling is the theme's ink: blue by day with white words, lavender by night with dark ones.
    for (const [theme, ink, words] of [
      ["light", "rgb(43, 63, 160)", "rgb(255, 255, 255)"],
      ["dark", "rgb(179, 162, 255)", "rgb(18, 14, 34)"],
    ] as const) {
      await page.evaluate((t) => localStorage.setItem("orbit-theme", t), theme);
      await page.reload();
      for (const el of [main, signIn]) {
        await el.hover();
        await expect.poll(() => pool(el), theme).toMatch(/^circle\(1\d\d%/);
        expect((await paint(el)).ink, theme).toBe(ink);
        await expect.poll(() => colour(el), theme).toBe(words);
      }
    }
  });

  test("the ovals of two buttons side by side never run together, on a desk and on a phone", async ({ page }) => {
    for (const size of [
      { width: 1440, height: 900 },
      { width: 390, height: 844 },
    ]) {
      await page.setViewportSize(size);
      await page.goto("/welcome");
      const hero = page.locator("main > section").first();
      const second = hero.getByRole("link", { name: "See how it works" });
      await second.hover();
      await expect.poll(() => second.locator(".ink__paint").evaluate((el) => parseFloat(getComputedStyle(el, "::after").getPropertyValue("--ink-turn")))).toBe(360);
      const ink = await hero.evaluate((el) => {
        const box = (sel: string) => el.querySelector(sel)!.getBoundingClientRect();
        return {
          mainRight: box(".ink--full .ink__paint").right,
          secondLeft: box(".ink--line .ink__paint").left,
          sameRow: box(".ink--line").top < box(".ink--full").bottom,
        };
      });
      // Under each other they cannot meet; side by side there is clear paper between the two.
      if (ink.sameRow) expect(ink.secondLeft - ink.mainRight, `${size.width} wide`).toBeGreaterThanOrEqual(6);
    }
  });

  test("a wooden bridge joins the trouble to the answer: the drawing and its note stand in the open side, clear of the words", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/welcome");
    const bridge = page.locator("#difference .bridge");
    const drawing = bridge.locator(".bridge__art");
    await drawing.scrollIntoViewIfNeeded();
    // Drawn in pen: many lines, and boards that are filled so the water does not show through them.
    expect(await drawing.locator("svg path").count()).toBeGreaterThan(150);
    await expect(drawing.locator("svg .bridge__deck")).toHaveCount(1);
    await expect(drawing.locator("img")).toHaveCount(0);
    await expect(bridge.getByText("This is exactly what Seamark fixes.")).toBeVisible();
    await expect(bridge.locator('[data-spot="rowers"]')).toBeVisible();
    const box = (sel: string) => page.locator(sel).first().evaluate((el) => {
      const r = el.getBoundingClientRect();
      return { left: r.left, right: r.right, top: r.top + scrollY, bottom: r.bottom + scrollY };
    });
    const [whole, note, title, lead, above, below] = await Promise.all([box("#difference .bridge__art"), box("#difference .bridge__note"), box("#difference-title"), box("#difference-title + p"), box(".coast-samey"), box('#difference [role="tablist"]')]);
    // Beside the heading and its paragraph, not on them. It starts under the posts of the part above, in the gap
    // between the two parts, and comes down to the versions below.
    const words = await page.locator("#difference-title").evaluate((el) => {
      const range = document.createRange();
      range.selectNodeContents(el);
      return Math.max(...[...range.getClientRects()].map((r) => r.right));
    });
    for (const part of [whole, note]) {
      expect(part.left).toBeGreaterThan(words + 16);
      expect(part.left).toBeGreaterThan(lead.right - 1);
      expect(part.right).toBeLessThanOrEqual(1440);
    }
    expect(whole.top).toBeGreaterThan(above.bottom);
    expect(whole.top).toBeLessThan(title.top - 60);
    expect(whole.bottom).toBeLessThanOrEqual(below.top);
    expect(whole.bottom).toBeGreaterThan(lead.bottom - 40);

    // On a phone it is a smaller drawing between the two parts, inside the page's width, with the note at its side.
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/welcome");
    await drawing.scrollIntoViewIfNeeded();
    await expect(drawing).toBeVisible();
    await expect(bridge.getByText("This is exactly what Seamark fixes.")).toBeVisible();
    const [small, words390, eyebrow] = await Promise.all([box("#difference .bridge__art"), box("#difference .bridge__note"), box("#difference .coast-eyebrow")]);
    expect(small.left).toBeGreaterThanOrEqual(0);
    expect(small.right).toBeLessThanOrEqual(390);
    expect(small.right - small.left).toBeLessThanOrEqual(260);
    expect(small.bottom).toBeLessThanOrEqual(eyebrow.top);
    expect(words390.left).toBeGreaterThanOrEqual(0);
    expect(words390.bottom).toBeLessThanOrEqual(eyebrow.top);
  });

  test("the gulls wheel in open sky: wherever they are in their flight, none is behind the thought", async ({ page }) => {
    for (const size of [
      { width: 1440, height: 900 },
      { width: 390, height: 844 },
    ]) {
      await page.setViewportSize(size);
      await page.goto("/welcome");
      await expect(page.locator(".thought__cloud")).toBeVisible();
      const report = await page.evaluate(() => {
        const cloud = document.querySelector(".thought__cloud")!.getBoundingClientRect();
        const gulls = [...document.querySelectorAll(".art-gull")];
        const behind: string[] = [];
        gulls.forEach((gull, n) => {
          // Everything that carries this gull across the sky: its own flight and that of the groups it sits in.
          const flights: Animation[] = [];
          for (let el: Element | null = gull; el && el.tagName.toLowerCase() !== "svg"; el = el.parentElement) {
            flights.push(...el.getAnimations().filter((a) => !/frame/.test((a as CSSAnimation).animationName ?? "")));
          }
          const steps = [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 0.999];
          const at = (flight: Animation, part: number) => {
            const t = flight.effect!.getComputedTiming();
            const length = Number(t.duration);
            let when = Number(t.delay ?? 0) + part * length;
            while (when < 0) when += 2 * length;
            flight.pause();
            flight.currentTime = when;
          };
          const visit = (i: number) => {
            if (i === flights.length) {
              if (Number(getComputedStyle(gull).opacity) < 0.2) return;
              const r = gull.getBoundingClientRect();
              if (r.right > cloud.left && r.left < cloud.right && r.bottom > cloud.top && r.top < cloud.bottom) behind.push(`gull ${n} at ${Math.round(r.left)},${Math.round(r.top)}`);
              return;
            }
            for (const part of steps) {
              at(flights[i], part);
              visit(i + 1);
            }
          };
          visit(0);
        });
        return { gulls: gulls.length, behind: [...new Set(behind)].slice(0, 6) };
      });
      expect(report.gulls).toBeGreaterThanOrEqual(3);
      expect(report.behind, `${size.width} wide`).toEqual([]);
    }
  });

  test("How it works is five steps, and the ship sails from the first to the last as the page scrolls", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/welcome");
    const stations = page.locator("[data-station]");
    await expect(stations).toHaveCount(5);
    const sea = page.locator(".voyage-sea");
    const voyage = () => sea.evaluate((el) => Number((el as HTMLElement).style.getPropertyValue("--voyage")));
    const centre = (i: number) => stations.nth(i).evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY + el.getBoundingClientRect().height / 2 - window.innerHeight / 2));
    await centre(0);
    await expect.poll(voyage).toBeLessThan(0.05);
    await expect(sea.locator("[data-mark]").nth(4)).toHaveAttribute("data-on", "false");
    await centre(2);
    await expect.poll(voyage).toBeGreaterThan(0.45);
    await expect.poll(voyage).toBeLessThan(0.55);
    // The strip stays at the foot of the window while the steps pass.
    const rect = await sea.boundingBox();
    expect(Math.round(rect!.y + rect!.height)).toBe(900);
    // The header marks the part being read.
    const header = page.getByRole("banner");
    await expect(header.getByRole("link", { name: "How it works" })).toHaveAttribute("aria-current", "location");
    await centre(4);
    await expect.poll(voyage).toBeGreaterThan(0.95);
    await expect(sea.locator("[data-mark]").nth(4)).toHaveAttribute("data-on", "true");
  });

  test("on a phone the long columns are rows to swipe, the ship follows the swipe through the steps, and the page is short", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/welcome");
    const rows = page.locator("[data-swipe]");
    await expect(rows).toHaveCount(3);
    for (const name of ["A chatbot and Seamark, side by side", "The five steps", "What is inside"]) {
      const row = page.locator(`[data-swipe][aria-label="${name}"]`);
      // It scrolls sideways, the next card shows at the edge, and the keyboard can reach it.
      await expect(row).toHaveAttribute("tabindex", "0");
      const m = await row.evaluate((el) => ({ scroll: el.scrollWidth, own: el.clientWidth, card: el.firstElementChild!.getBoundingClientRect().width, snap: getComputedStyle(el).scrollSnapType }));
      expect(m.scroll, name).toBeGreaterThan(m.own * 1.5);
      expect(m.card, name).toBeLessThan(m.own - 40);
      expect(m.card, name).toBeGreaterThan(m.own * 0.7);
      expect(m.snap).toContain("x");
    }
    // The page itself still does not scroll sideways.
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);

    const steps = page.locator('[data-swipe][aria-label="The five steps"]');
    await expect(steps.locator("[data-station]")).toHaveCount(5);
    const sea = page.locator(".voyage-sea");
    // A step's picture is shown whole: nothing of it is cut off or fades away at its foot.
    const cut = await steps.locator(".coast-step__pic").evaluateAll((els) =>
      els.map((el) => {
        const box = el.getBoundingClientRect();
        const lowest = Math.max(...[...el.querySelectorAll("*")].filter((n) => getComputedStyle(n).display !== "none" && n.getClientRects().length > 0).map((n) => n.getBoundingClientRect().bottom));
        return { clip: getComputedStyle(el).overflowY, over: Math.round(lowest - box.bottom), fade: getComputedStyle(el).maskImage };
      }),
    );
    for (const [i, c] of cut.entries()) {
      expect(c.clip, `step ${i + 1}: ${JSON.stringify(cut)}`).toBe("visible");
      expect(c.fade, `step ${i + 1}`).toBe("none");
      // Its box holds all of it. (A part of a card not yet swiped to waits a few pixels low to be revealed.)
      expect(c.over, `step ${i + 1}: ${JSON.stringify(cut)}`).toBeLessThanOrEqual(12);
    }
    // A step is read without scrolling inside it: each card fits between the header and the sea strip at the foot.
    const room = await page.evaluate(() => innerHeight - document.querySelector("header")!.getBoundingClientRect().height - document.querySelector(".voyage-sea")!.getBoundingClientRect().height);
    const heights = await steps.locator("[data-station]").evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().height)));
    for (const h of heights) expect(h, `step heights ${heights.join(", ")}; room ${Math.round(room)}`).toBeLessThanOrEqual(room);
    const voyage = () => sea.evaluate((el) => Number((el as HTMLElement).style.getPropertyValue("--voyage")));
    await steps.scrollIntoViewIfNeeded();
    await expect.poll(voyage).toBe(0);
    // Swiping to the third step puts the ship half way, to the last step at the end of the line.
    await steps.evaluate((el) => el.scrollTo({ left: el.querySelectorAll<HTMLElement>("[data-station]")[2]!.offsetLeft - el.querySelector<HTMLElement>("[data-station]")!.offsetLeft, behavior: "instant" }));
    await expect.poll(voyage).toBeCloseTo(0.5, 1);
    await steps.evaluate((el) => el.scrollTo({ left: el.scrollWidth, behavior: "instant" }));
    await expect.poll(voyage).toBe(1);
    await expect(sea.locator("[data-mark]").nth(4)).toHaveAttribute("data-on", "true");
    await expect(steps.getByRole("heading", { level: 3, name: "Publish it yourself." })).toBeInViewport();

    // The four versions of the post are one row of tabs, not a column.
    const tabs = page.getByRole("tablist", { name: "Versions of the same post" }).getByRole("tab");
    const tops = await tabs.evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().top)));
    expect(new Set(tops).size).toBe(1);

    // Stacked, this page ran to twenty-one screens.
    const screens = (await page.evaluate(() => document.documentElement.scrollHeight)) / 844;
    expect(screens).toBeLessThan(13);
  });

  test("on a phone the five steps line up: every title, text and card starts at one height, and every card is one length", async ({ page }) => {
    // At rest, so that a card not yet swiped to is measured where it stands and not where it waits to be revealed.
    await page.emulateMedia({ reducedMotion: "reduce" });
    for (const width of [390, 360, 320]) {
      await page.setViewportSize({ width, height: 844 });
      await page.goto("/welcome");
      const steps = page.locator('[data-swipe][aria-label="The five steps"]');
      await expect(steps.locator("[data-station]")).toHaveCount(5);
      const cards = await steps.locator("[data-station]").evaluateAll((els) =>
        els.map((el) => {
          const top = el.getBoundingClientRect().top;
          const shown = (n: Element) => getComputedStyle(n).display !== "none" && n.getClientRects().length > 0;
          const at = (n: Element) => Math.round(n.getBoundingClientRect().top - top);
          const pic = el.querySelector(".coast-step__pic")!;
          // The cards of the picture: sheets of paper, and the small posts that lie on them.
          const sheets = [...pic.querySelectorAll(".coast-sheet, .coast-mini")].filter(shown).map((n) => n.getBoundingClientRect());
          return {
            title: at(el.querySelector("h3")!),
            words: at([...el.querySelectorAll("p.type-lead")].find(shown)!),
            start: at(pic),
            end: Math.round(pic.getBoundingClientRect().bottom - top),
            firstCard: Math.round(Math.min(...sheets.map((r) => r.top)) - top),
            lastCard: Math.round(Math.max(...sheets.map((r) => r.bottom)) - top),
          };
        }),
      );
      const note = `${width} px: ${JSON.stringify(cards)}`;
      const spread = (key: keyof (typeof cards)[number]) => Math.max(...cards.map((c) => c[key])) - Math.min(...cards.map((c) => c[key]));
      // Across the row every title, every text and every picture begins on one line, and every picture ends on one.
      for (const key of ["title", "words", "start", "end"] as const) expect(spread(key), `${key}, ${note}`).toBeLessThanOrEqual(1);
      // And each picture's cards fill it: the first begins where the picture does, the last ends where it does.
      for (const c of cards) {
        expect(Math.abs(c.firstCard - c.start), note).toBeLessThanOrEqual(1);
        expect(Math.abs(c.lastCard - c.end), note).toBeLessThanOrEqual(1);
      }
    }
  });

  test("the home page is a full page: every section is there, and each drawing is credited", async ({ page }) => {
    await page.goto("/welcome");
    for (const name of [
      "One idea, written for nobody and for three different people.",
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
    // The example sheets may mention a writer's own customers or prices; what must not appear is a claim about the product's.
    for (const banned of ["trusted by", "loved by", "followers", "testimonial", "per month", "/mo", "free trial", "schedule", "auto-post", "comments and dms"]) {
      expect(text, `"${banned}" should not appear`).not.toContain(banned);
    }
    // The first question is open from the start and says who publishes; the others open on a press.
    await expect(page.getByText("Not yet. When a post is ready you copy it, publish it on LinkedIn yourself and mark it as posted")).toBeVisible();
    const answer = page.getByText("Seamark keeps your voice, your notes and your posts in one place");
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
