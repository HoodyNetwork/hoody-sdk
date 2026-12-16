// Playwright: New key and Edit key never mount a sticky summary plate over form controls, and every control Tab reaches
// in the drawer body on a short window (1440x860) ends above the drawer footer.
import { type Page, expect } from "@playwright/test";
import { gotoHub, test } from "@app/e2e";
import strings from "./strings.en.json";

/** The focused control's bottom and the drawer footer's top, in the viewport; null when focus is not in the body. */
const where = (page: Page) =>
  page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    const body = el?.closest("[data-drawer-body]");
    const dialog = el?.closest("[role=dialog]");
    const footer = dialog?.querySelector("footer");
    if (!el || !body || !footer || footer.contains(el)) return null;
    const card = el.closest("label") ?? el;
    return { name: card.textContent?.trim().slice(0, 40) || el.tagName, bottom: card.getBoundingClientRect().bottom, top: footer.getBoundingClientRect().top };
  });

/** Tab through the drawer's body; each control focused there ends above the footer. */
async function tabClear(page: Page, first: () => Promise<void>) {
  await first();
  let seen = 0;
  for (let i = 0; i < 60; i++) {
    if (await where(page)) {
      seen++;
      await expect.poll(async () => { const at = await where(page); return at ? at.bottom - at.top : 0; }, { timeout: 2000 }).toBeLessThanOrEqual(0.5);
    }
    await page.keyboard.press("Tab");
  }
  expect(seen).toBeGreaterThan(5);
}

test("New key at 1440x860: no sticky summary plate covers controls, and every field Tab reaches clears the footer", async ({ hubPage: page }) => {
  await page.setViewportSize({ width: 1440, height: 860 });
  await gotoHub(page, "/keys", { theme: "light", latency: "instant" });
  await page.getByRole("button", { name: strings["action.new"] }).click();
  const d = page.getByRole("dialog", { name: strings["nk.title"] });
  await d.getByLabel(strings["nk.name"]).fill("clear");
  await expect(d.locator("[data-form-section=summary]")).toHaveCount(0);
  await tabClear(page, async () => {
    await d.getByRole("radio", { name: new RegExp(`^${strings["access.full"]}`) }).focus();
    await page.keyboard.press("ArrowDown");
    await expect(d.getByRole("radio", { name: new RegExp(`^${strings["nk.choose"]}`) })).toBeFocused();
  });
});

test("Edit key at 1440x860: dirty footer appears cleanly and every field Tab reaches clears it", async ({ hubPage: page }) => {
  await page.setViewportSize({ width: 1440, height: 860 });
  await gotoHub(page, "/keys", { theme: "light", latency: "instant" });
  await page.getByRole("row").filter({ hasText: "ci-deploy" }).getByText("ci-deploy", { exact: true }).click();
  await page.getByRole("button", { name: strings["act.editKey"] }).click();
  const d = page.getByRole("dialog", { name: /^Edit / });
  await d.getByRole("radio", { name: strings["nk.ends90"] }).click();
  await expect(d.getByRole("button", { name: strings["ed.go"] })).toBeVisible();
  await expect(d.locator("[data-form-section=summary]")).toHaveCount(0);
  await tabClear(page, async () => {
    await d.getByLabel(strings["nk.name"]).focus();
  });
});
