// Playwright: Edit key and New key drawers on a short window (1440x860). Without a docked summary plate covering the
// body, toggling a right reveals the footer unsaved-change bar cleanly while leaving the focused control unobstructed,
// and a window-refocus event leaves the scrolled drawer body where the user scrolled it.
import { type Locator, type Page, expect } from "@playwright/test";
import { gotoHub, test } from "@app/e2e";
import strings from "./strings.en.json";

const scrollTop = (d: Locator) => d.locator("[data-drawer-body]").evaluate((b) => Math.round(b.scrollTop));

async function openEdit(page: Page): Promise<Locator> {
  await page.setViewportSize({ width: 1440, height: 860 });
  await gotoHub(page, "/keys", { theme: "light", latency: "instant" });
  await page.getByRole("row").filter({ hasText: "ci-deploy" }).getByText("ci-deploy", { exact: true }).click();
  await page.getByRole("button", { name: strings["act.editKey"] }).click();
  const d = page.getByRole("dialog", { name: /^Edit / });
  await expect(d).toBeVisible();
  return d;
}

for (const how of ["click", "Space"] as const) {
  test(`Edit key at 1440x860: a first change (${how}) reveals the unsaved-change footer with no sticky plate covering the body`, async ({ hubPage: page }) => {
    const d = await openEdit(page);
    await expect(d.locator("[data-form-section=summary]")).toHaveCount(0);
    await expect(d.getByRole("button", { name: strings["ed.go"] })).toHaveCount(0);
    let cb = d.getByRole("checkbox", { name: "Create computers" });
    if (!(await cb.count()))
      for (const b of await d.getByRole("button", { expanded: false }).all()) {
        await b.click();
        if (await cb.count()) break;
      }
    cb = d.getByRole("checkbox", { name: "Create computers" });
    if (how === "click") await cb.click();
    else {
      await cb.focus();
      await page.keyboard.press("Space");
    }
    await expect(cb).toBeChecked();
    await expect(d.getByRole("button", { name: strings["ed.go"] })).toBeVisible();
    await expect(d.locator("[data-form-section=summary]")).toHaveCount(0);
  });
}

test("New key at 1440x860: a focus with no key behind it (a window coming back) leaves the body where it was scrolled", async ({ hubPage: page }) => {
  await page.setViewportSize({ width: 1440, height: 860 });
  await gotoHub(page, "/keys", { theme: "light", latency: "instant" });
  await page.getByRole("button", { name: strings["action.new"] }).click();
  const d = page.getByRole("dialog", { name: strings["nk.title"] });
  const name = d.getByLabel(strings["nk.name"]);
  await name.fill("refocus");
  await expect(name).toBeFocused();
  const box = await d.locator("[data-drawer-body]").boundingBox();
  await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2);
  await page.mouse.wheel(0, 2000);
  await expect.poll(() => scrollTop(d)).toBeGreaterThan(100);
  await page.waitForTimeout(300);
  const st0 = await scrollTop(d);
  // What a browser fires on the focused element when its window gets focus back (HTML focus update steps).
  await name.evaluate((el) => {
    el.dispatchEvent(new FocusEvent("focus"));
    el.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
  });
  await page.waitForTimeout(400);
  expect(await scrollTop(d)).toBe(st0);
});
