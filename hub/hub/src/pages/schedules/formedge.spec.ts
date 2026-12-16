// Playwright checks that the choices and Name field span the New schedule drawer's content at desktop and touch widths.
import { expect, type Page } from '@playwright/test';
import { gotoHub, test } from '@app/e2e';
import strings from './strings.en.json';

async function openCommandForm(page: Page): Promise<void> {
  await gotoHub(page, '/schedules');
  await page.getByRole('button', { name: strings['action.new'] }).click();
  const command = page.getByRole('button', { name: new RegExp(strings['new.cmd']) });
  await expect(command).toBeVisible();
  await expect(page.locator('[data-entering]')).toHaveCount(0);
  const inset = await command.evaluate((card) => {
    const body = card.closest('[data-drawer-body]')!;
    const style = getComputedStyle(body);
    const left = body.getBoundingClientRect().left + body.clientLeft;
    const box = card.getBoundingClientRect();
    const choices = getComputedStyle(card.parentElement!);
    return {
      start: box.left - left - parseFloat(style.paddingLeft),
      end: left + body.clientWidth - parseFloat(style.paddingRight) - box.right,
      leadGap: box.top - card.previousElementSibling!.getBoundingClientRect().bottom,
      gap: choices.rowGap,
      step: choices.getPropertyValue('--sp-2').trim(),
      padding: choices.padding,
    };
  });
  expect(Math.abs(inset.start)).toBeLessThanOrEqual(1);
  expect(Math.abs(inset.end)).toBeLessThanOrEqual(1);
  expect(inset.gap).toBe(inset.step);
  expect(Math.abs(inset.leadGap - parseFloat(inset.step))).toBeLessThanOrEqual(1);
  expect(inset.padding).toBe('0px');
  await command.click();
  await expect(page.getByRole('dialog').getByLabel(strings['e.name'])).toBeVisible();
  await expect(page.locator('[data-entering]'), 'the drawer has finished sliding in').toHaveCount(0);
}

async function edges(page: Page): Promise<{ field: number[]; body: number[] }> {
  return page.getByRole('dialog').evaluate((dialog, label) => {
    const body = dialog.querySelector('[data-drawer-body]')!;
    const s = getComputedStyle(body);
    const b = body.getBoundingClientRect();
    const left = b.left + body.clientLeft + parseFloat(s.paddingLeft);
    const right = b.left + body.clientLeft + body.clientWidth - parseFloat(s.paddingRight);
    const input = [...dialog.querySelectorAll('input')].find((i) => i.labels && [...i.labels].some((l) => l.textContent?.trim() === label))!;
    // The drawn field: the closest box with a border (the input or its wrapper).
    let e: Element = input;
    while (e.parentElement && parseFloat(getComputedStyle(e).borderLeftWidth) === 0) e = e.parentElement;
    const f = e.getBoundingClientRect();
    return { field: [f.left, f.right], body: [left, right] };
  }, strings['e.name']);
}

test('New command schedule, 1440: the Name field spans the drawer body edge to edge', async ({ hubPage: page }) => {
  await openCommandForm(page);
  const r = await edges(page);
  expect(Math.abs(r.field[0]! - r.body[0]!), 'the field starts on the body padding edge').toBeLessThanOrEqual(1);
  expect(Math.abs(r.field[1]! - r.body[1]!), 'the field ends on the body padding edge').toBeLessThanOrEqual(1);
});

test('New command schedule, 390 touch: the Name field spans the drawer body edge to edge', async ({ hubPageCoarse: page }) => {
  await openCommandForm(page);
  const r = await edges(page);
  expect(Math.abs(r.field[0]! - r.body[0]!), 'the field starts on the body padding edge').toBeLessThanOrEqual(1);
  expect(Math.abs(r.field[1]! - r.body[1]!), 'the field ends on the body padding edge').toBeLessThanOrEqual(1);
});
