// Playwright measures the opening position before a tap or a scroll can bring a hidden answer into view.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { hubUrl } from '@app/e2e';
import strings from '@kit/agent/Conversation.strings.en.json';
import kitStrings from '@kit/strings.en.json';

const AI = '/ai/c/s-wait?computer=atlas.00a1&realm=f1f1f1f1f1f1f1f1f1f1f1f1';
const BOT = '/bots?sel=c-atlas~a1b2c3d4e5f60718293a4b5c~chief';
const sizes = [[360, 640], [360, 800], [390, 844]] as const;
const languages = ['ar', 'de', 'en', 'es', 'fr', 'id', 'it', 'ja', 'ko', 'pt-BR', 'tr', 'zh-Hans'];
type Place = 'ai' | 'chat' | 'task';

const answer = (card: Locator, key: 'Y' | 'N') => card.locator(`button[aria-keyshortcuts="${key}"]`);
const composer = (page: Page) => page.locator('[data-composer-lane]');

async function stands(card: Locator) {
  await card.page().waitForTimeout(400);
  await card.evaluate(async (el) => {
    await document.fonts.ready;
    let last = '', same = 0;
    for (let i = 0; i < 60; i += 1) {
      await new Promise((resolve) => setTimeout(resolve, 100));
      const now = [el, ...el.querySelectorAll('pre, button[aria-keyshortcuts]')].map((node) => node.getBoundingClientRect().toJSON());
      const position = JSON.stringify(now);
      same = position === last ? same + 1 : 0;
      if (same === 5) return;
      last = position;
    }
    throw new Error('The approval did not come to rest.');
  });
}

async function open(page: Page, place: Place, [width, height]: readonly [number, number], lang: string, long: boolean) {
  await page.setViewportSize({ width, height });
  const path = place === 'ai' ? AI : place === 'chat' ? BOT : `${BOT}&tab=work&wsel=s-wait`;
  const state = place === 'ai' ? 'attention' : place === 'task' ? 'tasksWaiting' : long ? 'waitingApproveLong' : 'waitingApprove';
  const url = new URL(hubUrl(path, { state }));
  url.searchParams.set('lang', lang);
  if (long && place !== 'chat') url.searchParams.set('askfx', 'approveLong');
  await page.goto('about:blank');
  await page.goto(url.href);
  const host = place === 'ai' ? '#hub-main [data-gate-wrap]' : place === 'chat' ? '#hub-main [data-card-end]' : '[role="dialog"] [data-gate-wrap]';
  const card = page.locator(`${host} [data-ask-gate]`);
  await expect(answer(card, 'Y')).toBeEnabled();
  await stands(card);
  return card;
}

async function measure(locator: Locator) {
  return locator.evaluate((el) => {
    const { top, bottom, left, right, height } = el.getBoundingClientRect();
    // The middle and the middles of the four edges: a round corner's own point lies outside the part.
    const x = (left + right) / 2, y = (top + bottom) / 2;
    const points = [[x, y], [x, top + 3], [x, bottom - 3], [left + 3, y], [right - 3, y]] as const;
    const whole = left >= 0 && top >= 0 && right <= innerWidth && bottom <= innerHeight &&
      points.every(([px, py]) => el.contains(document.elementFromPoint(px, py)));
    return { top, bottom, left, right, height, whole };
  });
}

async function row(card: Locator, phone = true) {
  const y = await measure(answer(card, 'Y'));
  const n = await measure(answer(card, 'N'));
  expect(y).toMatchObject({ whole: true });
  expect(n).toMatchObject({ whole: true, top: y.top, bottom: y.bottom });
  const rtl = await card.evaluate((el) => getComputedStyle(el).direction === 'rtl');
  const gap = rtl ? y.left - n.right : n.left - y.right;
  if (phone) {
    expect(gap).toBeCloseTo(12);
    expect(y.height).toBeGreaterThanOrEqual(44);
    for (const key of ['Y', 'N'] as const) {
      const label = answer(card, key).locator('[data-btn-label]');
      const fits = await label.evaluate((el) => {
        const range = document.createRange();
        range.selectNodeContents(el);
        const box = el.getBoundingClientRect();
        const rects = [...range.getClientRects()].filter((r) => r.width > 0);
        return rects.length > 0 && el.scrollWidth <= el.clientWidth + 1 && rects.every((r) =>
          r.left >= box.left - 1 && r.right <= box.right + 1 && r.top < rects[0]!.bottom && r.bottom > rects[0]!.top);
      });
      expect(fits, await label.textContent() ?? key).toBe(true);
    }
  } else expect(gap).toBeGreaterThanOrEqual(0);
  return y.top;
}

async function command(card: Locator, long: boolean, top: number) {
  const pre = card.locator('figure pre');
  const block = await measure(pre);
  expect(block.whole).toBe(true);
  await expect(card.locator('figure').getByText('Shell', { exact: true })).toHaveCount(0);
  expect(block.bottom).toBeLessThanOrEqual(top);
  const lines = await pre.evaluate((el) => {
    const style = getComputedStyle(el);
    const room = el.clientHeight - parseFloat(style.paddingBlockStart) - parseFloat(style.paddingBlockEnd);
    const rows = [...el.children];
    const first = rows.slice(0, 3).every((line) => {
      const range = document.createRange();
      range.selectNodeContents(line);
      const rects = [...range.getClientRects()].filter((r) => r.width > 0 && r.height > 0);
      return rects.length > 0 && rects.every((r) => el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)));
    });
    return { count: rows.length, first, visible: room / parseFloat(style.lineHeight), whole: el.scrollHeight <= el.clientHeight + 1 };
  });
  expect(lines.first).toBe(true);
  if (!long) {
    expect(lines.whole).toBe(true);
    await expect(pre).toHaveText(/\S/);
    await expect(card.locator('[data-folded]')).toHaveCount(0);
    return;
  }
  expect(lines.count).toBe(24);
  expect(lines.visible).toBeGreaterThanOrEqual(2.99);
  const show = card.locator('[data-folded] + button');
  await expect(show).toContainText('24');
  const more = await measure(show);
  expect(more.whole).toBe(true);
  expect(more.top).toBeGreaterThanOrEqual(block.bottom);
  expect(more.bottom).toBeLessThanOrEqual(top);
}

test.describe('on a phone', () => {
  test.use({ hasTouch: true, isMobile: true, reducedMotion: 'reduce' });

  for (const place of ['ai', 'chat', 'task'] as const) for (const long of [false, true]) {
    test(`${place} opens with the ${long ? 'folded' : 'short'} command above both answers`, async ({ page }) => {
      test.setTimeout(180_000);
      for (const lang of ['en', 'de', 'fr']) for (const size of sizes) {
        await test.step(`${lang} ${size.join('x')}`, async () => {
          const card = await open(page, place, size, lang, long);
          await command(card, long, await row(card));
        });
      }
    });
  }

  for (const place of ['ai', 'chat', 'task'] as const) test(`${place} fits both labels on one line in every language`, async ({ page }) => {
    test.setTimeout(180_000);
    for (const lang of languages) await test.step(lang, async () => {
      await row(await open(page, place, [360, 640], lang, false));
    });
  });

  // A phone whose keyboard makes the window lower. (A task has no message field.)
  for (const place of ['ai', 'chat'] as const) test(`${place} keeps the command and both answers in sight with the keyboard open`, async ({ page }) => {
    for (const lang of ['en', 'de']) for (const [width, height] of [sizes[1], sizes[2]]) {
      await test.step(`${lang} ${width}x${height}`, async () => {
        const card = await open(page, place, [width, height], lang, false);
        const field = page.locator('#hub-main textarea').last();
        await field.tap();
        await page.setViewportSize({ width, height: height - 280 });
        await stands(card);
        await expect(field).toBeFocused();
        await command(card, false, await row(card));
      });
    }
  });

  test('Show brings both answers back after the keyboard shrinks the AI chat', async ({ page }) => {
    const card = await open(page, 'ai', [360, 640], 'en', true);
    await row(card);
    const field = composer(page).getByRole('textbox');
    await field.tap();
    await page.setViewportSize({ width: 360, height: 360 });
    await stands(card);
    await expect(field).toBeFocused();
    expect((await measure(field)).whole).toBe(true);
    expect((await measure(composer(page).getByRole('button', { name: strings['agent.send'], exact: true }))).whole).toBe(true);
    const bar = page.locator('[data-needs-bar]');
    const show = bar.getByRole('button', { name: 'Show', exact: true });
    await expect(show).toBeVisible();
    expect((await measure(bar)).whole).toBe(true);
    expect((await measure(show)).whole).toBe(true);
    await show.tap();
    await page.setViewportSize({ width: 360, height: 640 });
    await stands(card);
    await command(card, true, await row(card));
    await composer(page).getByRole('button', { name: kitStrings['action.more'], exact: true }).tap();
    await expect(composer(page).getByRole('button', { name: strings['agent.slash'], exact: true })).toBeVisible();
    await expect(composer(page).locator('[data-approval-mode]')).toBeVisible();
  });
});

test.describe('with a mouse', () => {
  test.use({ hasTouch: false, isMobile: false, reducedMotion: 'reduce' });
  test('the wide AI chat keeps the tools, command header and adjacent answers', async ({ page }) => {
    const card = await open(page, 'ai', [1440, 900], 'en', false);
    await row(card, false);
    await expect(card.locator('figure').getByText('Shell', { exact: true })).toBeVisible();
    await expect(composer(page).getByRole('button', { name: strings['agent.add'], exact: true })).toBeVisible();
    await expect(composer(page).getByRole('button', { name: strings['agent.slash'], exact: true })).toBeVisible();
    await expect(composer(page).locator('[data-approval-mode]')).toBeVisible();
  });
});
