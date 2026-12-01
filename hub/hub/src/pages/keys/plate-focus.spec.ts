// Playwright: the docked summary and the focused control on a short window (1440x860). When the summary first appears
// (or grows) over the control just changed, that control is brought clear of it, by a click or by Space. The drawer's
// body never scrolls on its own otherwise: a pointer press stays where it was pressed (so the click lands), and a focus
// with no key behind it (a window coming back) leaves the body where the person scrolled it.
import { type Locator, type Page, expect } from "@playwright/test";
import { gotoHub, test } from "@app/e2e";
import strings from "./strings.en.json";

/** The focused control's box (its label for a box or a choice card) against the plate's top; null without both. */
const covered = (page: Page) =>
  page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    const body = el?.closest("[data-drawer-body]");
    const plate = body?.querySelector("[data-form-section=summary]");
    if (!el || !body || !plate || plate.contains(el)) return null;
    return (el.closest("label") ?? el).getBoundingClientRect().bottom - plate.getBoundingClientRect().top;
  });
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
  test(`Edit key at 1440x860: a first change on a box at the body's end (${how}) leaves the box clear of the new summary`, async ({ hubPage: page }) => {
    const d = await openEdit(page);
    await expect(d.getByRole("group", { name: strings["ed.sumTitle"] })).toHaveCount(0);
    let cb = d.getByRole("checkbox", { name: "Create computers" });
    if (!(await cb.count()))
      for (const b of await d.getByRole("button", { expanded: false }).all()) {
        await b.click();
        if (await cb.count()) break;
      }
    cb = d.getByRole("checkbox", { name: "Create computers" });
    // The box's card ends 8 px above the body's end: in view, where the summary will land.
    const at = await cb.evaluate((el) => {
      const card = (el.closest("label") ?? el) as HTMLElement;
      const body = el.closest<HTMLElement>("[data-drawer-body]")!;
      body.scrollTop += card.getBoundingClientRect().bottom - (body.getBoundingClientRect().bottom - 8);
      const r = card.getBoundingClientRect();
      return { x: r.left + 12, y: r.top + r.height / 2 };
    });
    if (how === "click") await page.mouse.click(at.x, at.y);
    else {
      await cb.focus();
      await page.keyboard.press("Space");
    }
    await expect(cb).toBeChecked();
    await expect(d.getByRole("group", { name: strings["ed.sumTitle"] })).toBeVisible();
    await expect.poll(async () => (await covered(page)) ?? 999, { timeout: 2000 }).toBeLessThanOrEqual(0.5);
  });
}

test("Edit key at 1440x860: a press on a choice partly under the summary's fade lands, and the body does not move under it", async ({ hubPage: page }) => {
  const d = await openEdit(page);
  // The summary shows (a name change); then "1 year" is placed with its bottom 15 px into the room kept for it.
  await d.getByLabel(strings["nk.name"]).fill("ci-deploy-2");
  await expect(d.getByRole("group", { name: strings["ed.sumTitle"] })).toBeVisible();
  const yr = d.getByRole("radio", { name: strings["nk.ends1y"] });
  const target = await yr.evaluate((el) => {
    const card = (el.closest("label") ?? el) as HTMLElement;
    const body = el.closest<HTMLElement>("[data-drawer-body]")!;
    const end = body.getBoundingClientRect().bottom - (parseFloat(body.style.scrollPaddingBlockEnd) || 0);
    body.scrollTop += card.getBoundingClientRect().bottom - (end + 15);
    const r = card.getBoundingClientRect();
    const y = r.bottom - 3;
    const x = r.left + r.width / 2;
    const hit = document.elementFromPoint(x, y);
    return { x, y, inCard: !!hit && card.contains(hit) };
  });
  expect(target.inCard, "the press point is on the card, not under the plate").toBe(true);
  const st0 = await scrollTop(d);
  await page.mouse.move(target.x, target.y);
  await page.mouse.down();
  await page.waitForTimeout(150);
  expect(await scrollTop(d), "the body stays put while pressed").toBe(st0);
  await page.mouse.up();
  await expect(yr).toBeChecked();
});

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
