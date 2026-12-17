import { clerk } from "@clerk/testing/playwright";
import { expect, test } from "@playwright/test";

// A user in your Clerk development instance, e.g. e2e+clerk_test@example.com.
const email = process.env.E2E_CLERK_USER_EMAIL;

test.skip(!email, "Set E2E_CLERK_USER_EMAIL to a Clerk dev-instance test user");

// Profiles are managed on /settings/team, which is switched off in lib/features.ts; skipped until it is back on.
test.skip("signed-in shell: create and switch profiles, save settings", async ({ page }) => {
  await page.goto("/sign-in");
  await clerk.signIn({ page, emailAddress: email! });
  await page.goto("/");

  await expect(page.getByRole("heading", { name: /What are we putting out there\?/ })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Posts" })).toBeVisible();

  const profileName = `E2E profile ${Date.now()}`;
  await page.getByRole("button", { name: "Profile menu" }).click();
  await page.getByRole("menuitem", { name: "Add profile" }).click();
  await page.getByLabel("Profile name").fill(profileName);
  await page.getByRole("button", { name: "Add profile" }).click();
  await expect(page.getByText(`Switched to ${profileName}`)).toBeVisible();
  await expect(page.getByRole("button", { name: "Profile menu" })).toContainText(profileName);

  await page.goto("/settings");
  await page.getByLabel("Timezone").selectOption("Europe/Berlin");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Settings saved")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Timezone")).toHaveValue("Europe/Berlin");

  // Clean up the profile we made so the test can run again.
  await page.goto("/settings/team");
  await page.getByRole("button", { name: `Delete ${profileName}` }).click();
  await page.getByRole("button", { name: "Delete profile" }).click();
  await expect(page.getByText(`Deleted ${profileName}`)).toBeVisible();
});

test("command palette opens with Ctrl+K and navigates", async ({ page }) => {
  await page.goto("/sign-in");
  await clerk.signIn({ page, emailAddress: email! });
  await page.goto("/");
  await page.keyboard.press("Control+k");
  await page.getByPlaceholder("Search pages and profiles…").fill("templates");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/templates$/);
  await expect(page.getByRole("navigation", { name: "Library" }).getByRole("link", { name: "Templates" })).toHaveAttribute("aria-current", "page");
});

test("the bar and command palette show no hidden surface", async ({ page }) => {
  await page.goto("/sign-in");
  await clerk.signIn({ page, emailAddress: email! });
  await page.goto("/");
  const main = page.getByRole("navigation", { name: "Main" });
  await expect(main.getByRole("link", { name: "Posts" })).toBeVisible();
  await expect(main.getByRole("link")).toHaveCount(4);
  for (const name of ["Engage", "Activities", "Analytics"]) await expect(main.getByRole("link", { name })).toHaveCount(0);

  await page.keyboard.press("Control+k");
  const input = page.getByPlaceholder("Search pages and profiles…");
  for (const term of ["engage", "billing", "swipe", "following", "community", "talk to us", "activities", "analytics", "saves", "team", "integrations"]) {
    await input.fill(term);
    // The palette matches loosely, so assert on what it lists rather than on an empty result.
    await expect(page.getByRole("option", { name: /engage|billing|swipe|following|community|talk to us|activities|analytics|saves|team|integrations/i })).toHaveCount(0);
  }
  await input.fill("posts");
  await expect(page.getByRole("option", { name: "Posts" })).toBeVisible();
  await page.keyboard.press("Escape");

  await page.goto("/settings/memories");
  const settings = page.getByRole("navigation", { name: "Settings" });
  await expect(settings.getByRole("link", { name: "Memories" })).toBeVisible();
  for (const name of ["Integrations", "Manage team", "Billing and subscription", "Community", "Talk to us"]) {
    await expect(settings.getByRole("link", { name })).toHaveCount(0);
  }
});
