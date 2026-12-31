// The steps of a page's shots.ts, done on an open page: shared by the shots runner (shots.spec.ts) and the page-look
// spec (src/kit/layouts/pagelook.spec.ts), so both bring a state on screen in the same way.
import type { Locator, Page } from '@playwright/test';
import type { ActStep, Shot } from '../src/app/shots.types';

const SELECTOR = /^[a-z]+=/;
/** A Playwright selector ('role=…', 'text=…', 'css=…'), or the name of a button, link, menu item, tab or choice. */
export const named = (page: Page, name: string): Locator =>
  SELECTOR.test(name)
    ? page.locator(name)
    : page
        .getByRole('button', { name })
        .or(page.getByRole('link', { name }))
        .or(page.getByRole('menuitem', { name }))
        .or(page.getByRole('tab', { name }))
        .or(page.getByRole('switch', { name }))
        .or(page.getByRole('checkbox', { name }))
        .or(page.getByRole('radio', { name }));

export async function act(page: Page, step: ActStep): Promise<void> {
  if ('click' in step) {
    // Scrolled into view first, then two frames: the scroll event is dispatched on the next frame, and a popover opened
    // by the click closes on a scroll of its page (React Aria), so a click that had to scroll would close what it opened.
    const target = named(page, step.click).first();
    await target.scrollIntoViewIfNeeded();
    await page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
    await target.click();
  }
  else if ('hover' in step) await named(page, step.hover).first().hover();
  else if ('fill' in step) await (SELECTOR.test(step.fill) ? page.locator(step.fill) : page.getByLabel(step.fill)).first().fill(step.text);
  else if ('press' in step) await page.keyboard.press(step.press);
  // A plain-text wait matches visible text only: getByText is a case-insensitive substring match, so hidden copy (a
  // collapsed FAQ answer, a closed panel, a tooltip) could otherwise be the first match and never show (keys
  // new-key-myip: "Added" matched "can't be added again" in a hidden FAQ answer).
  else await (SELECTOR.test(step.waitFor) ? page.locator(step.waitFor) : page.getByText(step.waitFor).filter({ visible: true })).first().waitFor({ timeout: 10_000 });
}

/** Everything a shot does after its page is open: its click, its keys, its steps. */
export async function actShot(page: Page, shot: Shot): Promise<void> {
  if (shot.click) await named(page, shot.click).first().click();
  for (const k of shot.keys ?? []) await page.keyboard.press(k);
  for (const step of shot.act ?? []) await act(page, step);
}

/** Skeletons and busy regions still on screen (an open overlay may be busy on purpose: it is a pending send). */
export const LOADING = '[data-skeleton], [class*="skeleton" i], [aria-busy="true"]:not(button):not([role="button"]):not([role="dialog"]):not([role="alertdialog"])';
