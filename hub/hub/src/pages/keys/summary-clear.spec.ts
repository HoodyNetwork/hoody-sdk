// Playwright: the docked summary of New key and Edit key never covers the focused control. On a short window
// (1440x860) every control Tab reaches in the drawer's body ends above the plate, "Choose rights" included.
import { type Page, expect } from "@playwright/test";
import { gotoHub, test } from "@app/e2e";
import strings from "./strings.en.json";

/** The focused control's bottom and the plate's top, in the viewport; null when focus is not in the drawer's body. */
const where = (page: Page) =>
  page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    const body = el?.closest("[data-drawer-body]");
    const plate = body?.querySelector("[data-form-section=summary]");
    if (!el || !body || !plate || plate.contains(el)) return null;
    // A box or a choice card is focused on its hidden input: what shows (and carries the ring) is its label.
    const card = el.closest("label") ?? el;
    return { name: card.textContent?.trim().slice(0, 40) || el.tagName, bottom: card.getBoundingClientRect().bottom, top: plate.getBoundingClientRect().top };
  });

/** Tab through the drawer's body; each control focused there ends above the plate. */
async function tabClear(page: Page, first: () => Promise<void>) {
  await first();
  let seen = 0;
  for (let i = 0; i < 80; i++) {
    if (await where(page)) {
      seen++;
      // Scrolled into view a frame after focus: poll for it.
      await expect.poll(async () => { const at = await where(page); return at ? at.bottom - at.top : 0; }, { timeout: 2000 }).toBeLessThanOrEqual(0.5);
    }
    await page.keyboard.press("Tab");
  }
  expect(seen).toBeGreaterThan(5);
}

test("New key at 1440x860: Choose rights and every field Tab reaches stay clear of This key", async ({ hubPage: page }) => {
  await page.setViewportSize({ width: 1440, height: 860 });
  await gotoHub(page, "/keys", { theme: "light", latency: "instant" });
  await page.getByRole("button", { name: strings["action.new"] }).click();
  const d = page.getByRole("dialog", { name: strings["nk.title"] });
  await d.getByLabel(strings["nk.name"]).fill("clear");
  await expect(d.getByRole("group", { name: strings["insp.verdict"] })).toBeVisible();
  await tabClear(page, async () => {
    await d.getByRole("radio", { name: new RegExp(`^${strings["access.full"]}`) }).focus();
    await page.keyboard.press("ArrowDown");
    await expect(d.getByRole("radio", { name: new RegExp(`^${strings["nk.choose"]}`) })).toBeFocused();
    expect(await where(page), "Choose rights is focused in the body").not.toBeNull();
    await expect.poll(async () => { const at = await where(page); return at ? at.bottom - at.top : 0; }, { timeout: 2000 }).toBeLessThanOrEqual(0.5);
  });
});

test("Edit key at 1440x860: with What will change shown, every field Tab reaches stays clear of it", async ({ hubPage: page }) => {
  await page.setViewportSize({ width: 1440, height: 860 });
  await gotoHub(page, "/keys", { theme: "light", latency: "instant" });
  await page.getByRole("row").filter({ hasText: "ci-deploy" }).getByText("ci-deploy", { exact: true }).click();
  await page.getByRole("button", { name: strings["act.editKey"] }).click();
  const d = page.getByRole("dialog", { name: /^Edit / });
  await d.getByRole("radio", { name: strings["nk.ends90"] }).click();
  await expect(d.getByRole("group", { name: strings["ed.sumTitle"] })).toBeVisible();
  await tabClear(page, async () => {
    await d.getByLabel(strings["nk.name"]).focus();
  });
});
