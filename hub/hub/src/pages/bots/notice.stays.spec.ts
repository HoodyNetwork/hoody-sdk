import { expect, test, type Locator, type Page } from '@playwright/test';
import { hubUrl } from '@app/e2e';
import type * as Core from '@core';
import type { BotView, LogPage, LogRow } from './data';
import strings from './strings.en.json';

const chief = 'c-atlas~a1b2c3d4e5f60718293a4b5c~chief';
const hint = '[data-hub-notify-hint="bot"]';
const line = '[data-line-slot] [data-activity-line]';

// The fixture accepts the message. Play the next view and log reads without reopening the chat.
function read(page: Page, working: boolean, text?: string) {
  return page.evaluate(async ({ chief, working, text }) => {
    // @ts-expect-error vite URL resolved in the browser
    const core: unknown = await import(/* @vite-ignore */ '/src/core/index.ts'); // eslint-disable-line hub/page-boundaries -- a vite URL, resolved in the browser
    const { queryClient } = core as typeof Core;
    queryClient.setQueriesData<Record<string, BotView>>({ queryKey: ['fx', 'bots', 'view'] }, (views) => ({
      ...views, [chief]: { ...views![chief]!, turnRunning: working, turnId: working ? 'turn-7f3a' : null },
    }));
    if (!text) return;
    queryClient.setQueriesData<Record<string, LogPage>>({ queryKey: ['fx', 'bots', 'log'] }, (logs) => {
      const log = logs![chief]!;
      const seq = log.rows.at(-1)!.seq + 1;
      const row: LogRow = { seq, text, kind: working ? 'user' : 'bot', at: new Date().toISOString(),
        raw: null, delegateTitle: null, sender: null };
      return { ...logs, [chief]: { ...log, rows: [...log.rows, row] } };
    });
  }, { chief, working, text });
}

// Start before the first send so even the first frame with the hint counts.
async function watch(target: Locator, showing: boolean) {
  const stop = await target.evaluateHandle((el, { hint, showing }) => {
    let top: number | undefined, moved = 0, wrong = 0, frame = 0;
    function sample() {
      const visible = !!document.querySelector(hint)?.checkVisibility({ visibilityProperty: true, opacityProperty: true });
      if (top !== undefined || visible === showing) {
        const y = el.getBoundingClientRect().top;
        top ??= y;
        moved = Math.max(moved, Math.abs(y - top));
        if (!el.isConnected || visible !== showing) wrong++;
      }
      frame = requestAnimationFrame(sample);
    }
    sample();
    return () => {
      cancelAnimationFrame(frame);
      return { started: top !== undefined, moved, wrong };
    };
  }, { hint, showing });
  return async () => expect(await stop.evaluate((finish) => finish())).toEqual({ started: true, moved: 0, wrong: 0 });
}

for (const [width, height] of [[1440, 900], [390, 844]] as const) test.describe(`alerts at ${width}x${height}`, () => {
  test.use({ viewport: { width, height }, isMobile: width === 390, hasTouch: width === 390, reducedMotion: 'reduce' });

  test.beforeEach(async ({ page }) => {
    const url = new URL(hubUrl(`/bots?sel=${chief}`, { state: 'quietNoTasks' }));
    url.searchParams.set('lang', 'en');
    await page.goto(url.href);
    await expect(page.locator('[data-activity] li[data-seq="113"]')).toBeVisible();
    await page.evaluate(async () => { await document.fonts.ready; });
    await expect(page.locator(line)).toBeInViewport();
    await expect(page.locator(hint)).toHaveCount(0);
  });

  test('the hint and chat stay in place through three replies', async ({ page }) => {
    const chat = page.locator('#hub-main [data-activity]');
    const field = chat.getByRole('textbox', { name: strings['say.label'] });
    const status = chat.locator(line).getByRole('status').first(); // The second is for tasks.
    const check = await watch(chat, true);
    for (const n of [1, 2, 3]) {
      const message = `Check build ${n}`;
      const answer = `Build ${n} passed.`;
      await field.fill(message);
      await chat.getByRole('button', { name: strings['say.send'], exact: true }).click();
      await expect(field).toHaveValue('');
      await expect(status).toContainText('Working');
      await read(page, true, message);
      await expect(chat.locator('li[data-seq]').last()).toContainText(message);
      await expect(page.locator(hint)).toBeVisible();
      await read(page, false, answer);
      await expect(chat.locator('li[data-seq]').last()).toContainText(answer);
      await expect(status).toHaveText('');
      await expect(page.locator(hint)).toBeVisible();
    }
    await check();
  });

  test('the hint waits while an earlier message stays in place', async ({ page }) => {
    const row = page.locator('[data-activity] li[data-seq="105"]');
    await row.evaluate(async (el) => {
      el.scrollIntoView({ block: 'center' });
      // Let the thread hear the scroll before the Bot starts.
      await new Promise(requestAnimationFrame);
    });
    await expect(row).toBeInViewport();
    await expect(page.locator(line)).not.toBeInViewport();
    const check = await watch(row, false);
    await read(page, true);
    const jump = page.locator('[data-jump-newest] button');
    await expect(jump).toContainText('Working');
    await expect(page.locator(hint)).toHaveCount(0);
    await check();
    await jump.click();
    await expect(page.locator(hint)).toBeVisible();
    await expect(jump).toHaveCount(0);
    await expect(page.locator(line)).toBeInViewport({ ratio: 1 });
    await expect.poll(() => page.locator(line).evaluate((el) => {
      const dock = document.querySelector('[data-say-dock]')!;
      let sc = el.parentElement!;
      while (sc.parentElement && !/(auto|scroll)/.test(getComputedStyle(sc).overflowY)) sc = sc.parentElement;
      return el.getBoundingClientRect().bottom <= dock.getBoundingClientRect().top &&
        sc.scrollHeight - sc.clientHeight - sc.scrollTop <= 1;
    })).toBe(true);
  });
});
