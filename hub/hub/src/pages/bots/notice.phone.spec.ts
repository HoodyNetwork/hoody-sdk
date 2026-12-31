// Playwright measures what is on top at the edges of each control before a tap can scroll it into view.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { hubUrl } from '@app/e2e';

const BOT = '/bots?sel=c-atlas~a1b2c3d4e5f60718293a4b5c~chief';
const languages = ['ar', 'de', 'en', 'es', 'fr', 'id', 'it', 'ja', 'ko', 'pt-BR', 'tr', 'zh-Hans'];
const notice = (page: Page) => page.locator('[data-hub-notify-hint="bot"]');
const field = (page: Page) => page.locator('#hub-main [data-say-dock] textarea').last();
const answer = (card: Locator, key: 'Y' | 'N') => card.locator(`button[aria-keyshortcuts="${key}"]`);

test.use({ hasTouch: true, isMobile: true, reducedMotion: 'reduce' });

async function stands(locator: Locator) {
  await locator.evaluate(async (el) => {
    await document.fonts.ready;
    let last = '', same = 0;
    for (let i = 0; i < 60; i++) {
      await new Promise((resolve) => setTimeout(resolve, 100));
      const nodes = [el, ...el.querySelectorAll('pre, button'), ...document.querySelectorAll('[data-say-dock] textarea, [data-needs-bar]')];
      const position = JSON.stringify(nodes.map((node) => node.getBoundingClientRect().toJSON()));
      same = position === last ? same + 1 : 0;
      if (same === 5) return;
      last = position;
    }
    throw new Error('The chat did not come to rest.');
  });
}

async function measure(locator: Locator) {
  return locator.evaluate((el) => {
    const { top, bottom, left, right, width, height } = el.getBoundingClientRect();
    const x = (left + right) / 2, y = (top + bottom) / 2;
    const points = [[x, y], [x, top + 3], [x, bottom - 3], [left + 3, y], [right - 3, y]] as const;
    const whole = left >= 0 && top >= 0 && right <= innerWidth && bottom <= innerHeight &&
      points.every(([px, py]) => el.contains(document.elementFromPoint(px, py)));
    return { top, bottom, height, width, whole };
  });
}

async function open(page: Page, state: string, lang: string, width = 360, height = 640) {
  await page.setViewportSize({ width, height });
  const url = new URL(hubUrl(BOT, { state }));
  url.searchParams.set('lang', lang);
  await page.goto('about:blank');
  await page.goto(url.href);
  await expect(field(page)).toBeVisible();
}

async function approval(page: Page, width = 360, height = 640) {
  await open(page, 'waitingApprove', 'en', width, height);
  const card = page.locator('#hub-main [data-card-end] [data-ask-gate]');
  await expect(answer(card, 'Y')).toBeEnabled();
  await stands(card);
  return card;
}

test('a working Bot leaves the message field in sight with a two-line notice in every language', async ({ page }) => {
  test.setTimeout(180_000);
  for (const lang of languages) await test.step(lang, async () => {
    await open(page, 'workingOtherModel', lang);
    const hint = notice(page);
    await expect(hint).toBeVisible();
    await stands(hint);
    await expect(page.locator('[data-hub-switch-line] [data-hub-notify-hint="bot"]')).toHaveCount(1);
    const sentence = hint.locator(':scope > span:visible');
    await expect(sentence).toHaveCount(1);
    const lines = await sentence.evaluate((el) => {
      const range = document.createRange();
      range.selectNodeContents(el);
      const rects = [...range.getClientRects()].filter((r) => r.width > 0 && r.height > 0);
      // Arabic and Latin text on one line can have separate rectangles.
      const rows: number[] = [];
      for (const r of rects) {
        if (!el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2))) throw new Error('The notice is covered.');
        if (!rows.some((y) => r.top <= y && y <= r.bottom)) rows.push(r.top + r.height / 2);
      }
      return rows.length;
    });
    expect(lines).toBeGreaterThan(0);
    expect(lines).toBeLessThanOrEqual(2);
    const buttons = hint.getByRole('button');
    await expect(buttons).toHaveCount(2);
    for (const button of await buttons.all()) {
      const box = await measure(button);
      expect(box.whole).toBe(true);
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
    }
    const box = await measure(field(page));
    expect(box.whole).toBe(true);
    const menu = await page.evaluate(() => {
      const item = document.elementFromPoint(innerWidth / 2, innerHeight - 4);
      const bar = item?.closest('nav, [role="navigation"], [data-hub-shell] > *');
      if (!bar || bar.closest('#hub-main')) throw new Error('The bottom menu is missing.');
      return bar.getBoundingClientRect().top;
    });
    expect(box.bottom).toBeLessThanOrEqual(menu);
  });
});

for (const [width, height] of [[360, 640], [390, 844], [1440, 900]] as const) {
  test(`a waiting approval has no notice at ${width}x${height}`, async ({ page }) => {
    await approval(page, width, height);
    await expect(notice(page)).toHaveCount(0);
  });
}

test('Show brings the command and both answers back after the keyboard shrinks the Bot chat', async ({ page }) => {
  const card = await approval(page);
  const box = field(page);
  await box.tap();
  await page.setViewportSize({ width: 360, height: 360 });
  await box.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await stands(card);
  await expect(box).toBeFocused();
  expect((await measure(box)).whole).toBe(true);
  const allow = answer(card, 'Y'), deny = answer(card, 'N');
  expect((await measure(allow)).whole && (await measure(deny)).whole, 'The keyboard cuts off the answers.').toBe(false);
  const bar = page.locator('[data-say-dock] [data-needs-bar]');
  const show = bar.getByRole('button', { name: 'Show', exact: true });
  await expect(show).toBeVisible();
  expect((await measure(bar)).whole).toBe(true);
  expect((await measure(show)).whole).toBe(true);
  await show.tap();
  await page.setViewportSize({ width: 360, height: 640 });
  await stands(card);
  const command = card.locator('figure pre');
  await expect(command).toContainText('npm install && npm run build');
  const call = await measure(command);
  expect(call.whole).toBe(true);
  for (const button of [allow, deny]) {
    const rect = await measure(button);
    expect(rect.whole).toBe(true);
    expect(rect.top).toBeGreaterThanOrEqual(call.bottom);
    await expect(button).not.toBeFocused();
  }
  await expect(bar).toHaveCount(0);
});
