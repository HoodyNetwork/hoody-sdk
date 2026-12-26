// Playwright: the Bot chat in a low window (a phone held sideways, a short window beside the list). Header, tab strip and chat
// box together take the whole height there, so the pane scrolls as one (pane.module.css, a low bot-pane): it opens at its end
// with the messages and the whole chat box on screen, the header is a scroll away, and turning the phone or lowering the
// window keeps the end in view. In an ordinary window nothing of this applies: the header stays in place.
import { expect, test, type Page } from '@playwright/test';
import { gotoHub } from '@app/e2e';
import strings from './strings.en.json';

const URL = '/bots?sel=c-atlas~a1b2c3d4e5f60718293a4b5c~chief';

/** Lengths in the pane's own box (0: its top edge). */
const look = (page: Page) =>
  page.evaluate(() => {
    const pane = document.querySelector<HTMLElement>('[data-bot-pane]')!;
    const thread = document.querySelector<HTMLElement>('#hub-main [data-activity] ol')!.closest<HTMLElement>('[data-scroll-restoration-id]')!;
    const p = pane.getBoundingClientRect();
    const t = thread.getBoundingClientRect();
    const dock = document.querySelector('#hub-main [data-say-dock]')!.getBoundingClientRect();
    const strip = pane.querySelector('[role="tablist"]')!.getBoundingClientRect();
    return {
      messages: Math.min(t.bottom, p.bottom) - Math.max(t.top, strip.bottom, p.top),
      boxTop: dock.top - p.top,
      boxOver: dock.bottom - p.bottom,
      header: pane.firstElementChild!.getBoundingClientRect().top - p.top,
      strip: strip.top - p.top,
      more: pane.scrollHeight - pane.clientHeight,
      threadLeft: thread.scrollHeight - thread.clientHeight - thread.scrollTop,
      threadTop: thread.scrollTop,
    };
  });

/** Nothing waits, no task either: a waiting card is what the thread opens at instead of its end (below). */
const open = async (page: Page, width: number, height: number, state = 'quietNoTasks') => {
  await page.setViewportSize({ width, height });
  await gotoHub(page, URL, { state });
  await expect(page.getByRole('textbox', { name: 'Message the Bot' })).toBeVisible();
  await expect.poll(async () => (await look(page)).threadLeft, 'the thread opens at its end').toBeLessThanOrEqual(1);
};

for (const [width, height] of [[844, 390], [932, 430], [1000, 560], [1440, 480], [1440, 560]] as const) {
  test(`the messages have height and the chat box is whole as the chat opens at ${width}x${height}`, async ({ page }) => {
    await open(page, width, height);
    const at = await look(page);
    expect(at.messages, 'about five lines of messages').toBeGreaterThanOrEqual(100);
    expect(at.boxTop, 'the chat box starts in the pane').toBeGreaterThanOrEqual(0);
    expect(at.boxOver, 'and ends in it').toBeLessThanOrEqual(1);
    // The header is above, a scroll away.
    expect(at.more, 'the pane scrolls').toBeGreaterThan(0);
    await page.locator('[data-bot-pane]').evaluate((el) => { el.scrollTop = 0; });
    await expect(page.getByRole('heading', { name: 'Chief', level: 2 })).toBeInViewport();
    expect((await look(page)).header).toBeGreaterThanOrEqual(0);
  });
}

// The card and the chat box are each about as tall as the pane: the card is what a waiting Bot is opened for, the box is a
// scroll below, and from older messages Show brings the card back. Where its question, the command and the buttons have no room
// together, the card is shown from its start and the buttons are a turn of the wheel below: what a button allows is read before
// it is met. The tip about browser alerts comes over the page a moment after a
// waiting Bot opens and takes 40 px of this height, so each size is measured without it (dismissed before) and with it.
for (const [width, height, tip] of [[844, 390, false], [1440, 480, false], [844, 390, true], [1440, 480, true]] as const) {
  test(`a waiting card in a window of ${width}x${height}${tip ? ' under the tip about browser alerts' : ''}: its command is on screen as the Bot opens, its buttons with it or a turn of the wheel below, and Show brings the card back from older messages`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await gotoHub(page, URL, { state: 'waitingApprove' });
    const note = page.locator('[data-hub-notify-hint="bot"]');
    await expect(note).toBeVisible();
    if (!tip) {
      await note.getByRole('button', { name: 'Dismiss this tip' }).click();
      await page.reload();
      await expect(page.locator('#hub-main [data-card-end]')).toBeVisible();
      await expect(note).toHaveCount(0);
    }
    const card = page.locator('#hub-main [data-card-end]');
    const allow = card.getByRole('button', { name: /^Allow once/ });
    const lines = card.locator('pre > *');
    await expect(allow).toBeEnabled();
    await expect(lines.last()).toContainText('npm run build');
    // The card's last line comes with a read of its own.
    await expect(card.getByText(strings['allow.gateWhy'])).toBeAttached();
    // From the card's heading to its end, against the part of the thread on screen.
    const spare = await card.evaluate((el) => el.closest('[data-scroll-restoration-id]')!.clientHeight - (el.getBoundingClientRect().bottom - el.querySelector('h3')!.getBoundingClientRect().top));
    if (spare >= 8) {
      await expect(lines.first()).toBeInViewport({ ratio: 1 });
      await expect(lines.last()).toBeInViewport({ ratio: 1 });
    } else {
      await expect(card.getByRole('heading')).toBeInViewport({ ratio: 1 });
      await expect(lines.first()).toBeInViewport({ ratio: 1 });
      // Any of the button on screen: then all of what it allows is above it.
      if (await allow.evaluate((el) => el.getBoundingClientRect().top < el.closest('[data-bot-pane]')!.getBoundingClientRect().bottom)) await expect(lines.last()).toBeInViewport({ ratio: 1 });
      await lines.first().hover();
      await page.mouse.wheel(0, 400);
    }
    await expect(allow).toBeInViewport({ ratio: 1 });
    // Nothing names the card a second time while a part of it is in sight, here and beside the whole chat box.
    const bar = page.locator('#hub-main [data-say-dock] [data-needs-bar]');
    await expect(bar).toHaveCount(0);

    const pane = page.locator('[data-bot-pane]');
    await pane.evaluate((el) => { el.scrollTop = el.scrollHeight; });
    await expect(page.getByRole('textbox', { name: 'Message the Bot' })).toBeInViewport({ ratio: 1 });
    // Beside the whole chat box a window of 390 px keeps about 50 px for the card, and under the tip next to nothing.
    if (height === 480) await expect(allow, 'its buttons stand over the chat box').toBeInViewport({ ratio: 1 });
    if (height === 480 || !tip) await expect(bar).toHaveCount(0);
    // Up at the oldest messages none of it is.
    await card.evaluate((el) => { el.closest('[data-scroll-restoration-id]')!.scrollTop = 0; });
    await expect(bar).toBeVisible();
    // The bar's own height arrives above the box: the pane stays at its end.
    await expect.poll(async () => (await look(page)).boxOver, 'the chat box is whole under the bar').toBeLessThanOrEqual(1);

    await bar.getByRole('button', { name: 'Show' }).click();
    await expect(bar).toHaveCount(0);
    const g = await page.evaluate(() => {
      const p = document.querySelector('[data-bot-pane]')!.getBoundingClientRect();
      const card = document.querySelector('#hub-main [data-card-end]')!;
      const c = card.getBoundingClientRect();
      // A card taller than its part of the thread stands from its question: over that is only the line "1 of 2".
      const from = c.height > card.closest('[data-scroll-restoration-id]')!.clientHeight ? card.querySelector('h3')!.getBoundingClientRect() : c;
      return { top: from.top - p.top, bottom: c.bottom - p.bottom, tall: c.height > p.height - 24 };
    });
    expect(g.top, 'the card starts on screen').toBeGreaterThanOrEqual(0);
    if (!g.tall) expect(g.bottom, 'and ends there').toBeLessThanOrEqual(0);
  });
}

test('a long message written in a low window: the chat box grows upwards and stays whole', async ({ page }) => {
  await open(page, 1440, 480);
  const box = page.getByRole('textbox', { name: 'Message the Bot' });
  await box.click();
  for (let i = 0; i < 6; i += 1) {
    await page.keyboard.type('A line');
    await page.keyboard.press('Shift+Enter');
  }
  await expect.poll(async () => (await look(page)).boxOver).toBeLessThanOrEqual(1);
  expect((await look(page)).messages, 'some messages above it').toBeGreaterThan(40);
});

test('an ordinary window keeps the header and the tab strip in place', async ({ page }) => {
  await open(page, 1440, 900);
  expect(await look(page)).toMatchObject({ header: 0, more: 0 });
});

for (const tab of ['work', 'link', 'apps'] as const) {
  test(`another Bot picked in a low window on the ${tab} tab opens at its top, its name on screen`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 500 });
    await gotoHub(page, `${URL}&tab=${tab}`, { state: 'idle' });
    await expect(page.getByRole('heading', { name: 'Chief', level: 2 })).toBeVisible();
    const pane = page.locator('[data-bot-pane]');
    // Asked again until it holds: the tab grows to its height as its reads answer.
    await expect.poll(() => pane.evaluate((el) => {
      el.scrollTop = 120;
      return el.scrollTop;
    }), 'the first Bot is scrolled down').toBeGreaterThan(60);
    await page.getByRole('table', { name: 'Bots' }).getByRole('row', { name: /Support/ }).click();
    await expect(page.getByRole('heading', { name: 'Support', level: 2 })).toBeInViewport({ ratio: 1 });
    expect(await pane.evaluate((el) => el.scrollTop)).toBe(0);
  });
}

for (const [name, from, to] of [['a phone turned', [390, 844], [844, 390]], ['a window made lower', [1440, 900], [1440, 480]]] as const) {
  test(`${name}: the chat box stays on screen, the reader at the end stays there, and one who scrolled up stays too`, async ({ page }) => {
    await open(page, from[0], from[1]);
    // A press ends the opening: from here on the reader's place counts.
    await page.getByRole('textbox', { name: 'Message the Bot' }).click();
    await page.setViewportSize({ width: to[0], height: to[1] });
    await expect.poll(async () => (await look(page)).boxOver, 'the chat box is whole').toBeLessThanOrEqual(1);
    await expect.poll(async () => (await look(page)).threadLeft, 'still at the end').toBeLessThanOrEqual(1);

    await page.setViewportSize({ width: from[0], height: from[1] });
    await expect.poll(async () => (await look(page)).threadLeft, 'and back').toBeLessThanOrEqual(1);
    const thread = page.locator('#hub-main [data-activity] [data-scroll-restoration-id]');
    await thread.hover();
    await page.mouse.wheel(0, -300);
    await expect.poll(async () => (await look(page)).threadLeft).toBeGreaterThan(200);
    const { threadTop } = await look(page);
    await page.setViewportSize({ width: to[0], height: to[1] });
    await expect.poll(async () => (await look(page)).boxOver, 'the chat box is whole again').toBeLessThanOrEqual(1);
    expect(Math.abs((await look(page)).threadTop - threadTop), 'the reader keeps their place').toBeLessThanOrEqual(2);
  });
}
