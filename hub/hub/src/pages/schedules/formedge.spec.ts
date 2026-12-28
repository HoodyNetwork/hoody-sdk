// Playwright checks where the New schedule window's box and its side stand at desktop and touch widths.
import { expect, type Page } from '@playwright/test';
import { gotoHub, test } from '@app/e2e';
import strings from './strings.en.json';

async function openCommandForm(page: Page): Promise<void> {
  await gotoHub(page, '/schedules');
  await page.getByRole('button', { name: strings['action.new'] }).click();
  await page.getByRole('dialog').getByRole('button', { name: new RegExp(`^${strings['nw.kind']}: `) }).click();
  await page.getByRole('menuitemradio', { name: strings['kind.cron'], exact: true }).click();
  await expect(page.getByRole('dialog').getByRole('textbox', { name: strings['nw.cmd'] })).toBeVisible();
  await expect(page.locator('[data-entering]'), 'the drawer has finished sliding in').toHaveCount(0);
}

async function edges(page: Page): Promise<{ field: number[]; body: number[]; side: number[]; edge: number[] }> {
  return page.getByRole('dialog').evaluate((dialog, names) => {
    const { label } = names;
    const body = dialog.querySelector('[data-drawer-body]')!;
    const s = getComputedStyle(body);
    const b = body.getBoundingClientRect();
    const left = b.left + body.clientLeft + parseFloat(s.paddingLeft);
    const right = b.left + body.clientLeft + body.clientWidth - parseFloat(s.paddingRight);
    const input = [...dialog.querySelectorAll('input')].find((i) => i.labels && [...i.labels].some((l) => l.textContent?.trim() === label))!;
    // The drawn box: the closest one with a border (the field itself has none in this window).
    let e: Element = input;
    while (e.parentElement && parseFloat(getComputedStyle(e).borderLeftWidth) === 0) e = e.parentElement;
    const f = e.getBoundingClientRect();
    const side = dialog.querySelector(`[role="group"][aria-label="${names.side}"] > div`)!.getBoundingClientRect();
    return { field: [f.left, f.right], body: [left, right], side: [side.left, side.right, side.top], edge: [b.left, b.left + body.clientWidth] };
  }, { label: strings['nw.cmd'], side: strings['nw.say'] });
}

test('New schedule, 1440: the box starts on the drawer body\'s edge, and the side beside it runs to the drawer\'s own', async ({ hubPage: page }) => {
  await openCommandForm(page);
  const r = await edges(page);
  expect(Math.abs(r.field[0]! - r.body[0]!), 'the box starts on the body padding edge').toBeLessThanOrEqual(1);
  expect(r.side[0]!, 'the side stands beside the box').toBeGreaterThan(r.field[1]!);
  expect(Math.abs(r.side[1]! - r.edge[1]!), 'the side ends on the drawer edge').toBeLessThanOrEqual(1);
});

test('New schedule, 390 touch: the box spans the drawer body edge to edge, and the side comes below it, from edge to edge', async ({ hubPageCoarse: page }) => {
  await openCommandForm(page);
  const r = await edges(page);
  expect(Math.abs(r.field[0]! - r.body[0]!), 'the field starts on the body padding edge').toBeLessThanOrEqual(1);
  expect(Math.abs(r.field[1]! - r.body[1]!), 'the field ends on the body padding edge').toBeLessThanOrEqual(1);
  expect(r.side[2]!, 'the side comes below the box').toBeGreaterThan(0);
  expect(Math.abs(r.side[0]! - r.edge[0]!), 'the side starts on the window edge').toBeLessThanOrEqual(1);
  expect(Math.abs(r.side[1]! - r.edge[1]!), 'the side ends on the window edge').toBeLessThanOrEqual(1);
});
