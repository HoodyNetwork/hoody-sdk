// Playwright: what a person must be able to press or read is really on the screen. Things only a browser can tell, all wrong
// once:
//   - a choice far down in Settings pushed the whole page up, and nobody could scroll it back;
//   - in the right frame of a wide page a name that was typed and not saved was gone after a look at another tab;
//   - the words of a refused change stood one letter per line in the drawer of a phone;
//   - Start stood below the edge of the start page;
//   - on a phone the last row of a card ("Not sure", "Skip") touched the Hub's bar;
//   - on a low phone the first question of a new Feed was not to be seen, nor its last answer, and no finger could scroll there;
//   - in German and French that question moved with a tap, for one title of the draft takes two lines and another takes one;
//   - a hole stood between the question and its answers, and Skip at the other end of the card;
//   - on a phone on its side, and at 200 %, the answers stood below the edge;
//   - the keyboard of a phone lay over the field for one's own words.
import { expect, test, type Page } from '@playwright/test';
import { hubUrl, noSideScroll } from '@app/e2e';
import firstDe from './parts/First.strings.de.json';
import first from './parts/First.strings.en.json';
import firstFr from './parts/First.strings.fr.json';
import strings from './strings.en.json';

const SIZES = [[1440, 900], [390, 844], [360, 640]] as const;

test('1440x900: what is typed in Settings is saved by going to another tab', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(hubUrl('/feed?sheet=settings', { state: 'played' }));
  const name = page.getByRole('textbox', { name: strings['start.name'], exact: true });
  await name.fill('Candles and soap');
  await page.getByRole('tab', { name: new RegExp(`^${strings['top.map']}`) }).click();
  await expect(name).toHaveCount(0);
  await page.getByRole('tab', { name: new RegExp(`^${strings['top.settings']}`) }).click();
  await expect(name).toHaveValue('Candles and soap');
  // The Feed itself has it: its own tab at the top says so.
  await expect(page.getByRole('tab', { name: /^Candles and soap/ })).toBeVisible();
});

for (const [w, h, beside] of [[1440, 900, true], [1024, 768, false], [844, 390, true], [390, 844, false], [320, 568, false]] as const) {
  test(`${w}x${h}: a setting has its name ${beside ? 'at the left and the control beside it' : 'above its control'}, and nothing is wider than the page`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await page.goto(hubUrl('/feed?sheet=settings', { state: 'days' }));
    const field = page.getByRole('textbox', { name: strings['start.name'], exact: true });
    await expect(field).toBeVisible();
    const name = (await page.getByText(strings['start.name'], { exact: true }).boundingBox())!;
    const box = (await field.boundingBox())!;
    if (beside) expect(box.x).toBeGreaterThan(name.x + name.width);
    else expect(box.y).toBeGreaterThanOrEqual(name.y + name.height);
    await noSideScroll(page);
    // Nor does the frame or the drawer they stand in, or any box in it. (The boxes of one pixel are words for screen readers.)
    expect(await page.evaluate(() => [...document.querySelectorAll('[role="tabpanel"] *, [role="dialog"] *')].filter((el) => !el.matches('input, textarea') && el.clientWidth > 1 && el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflowX !== 'visible').map((el) => `${el.tagName} ${el.className} ${el.scrollWidth}>${el.clientWidth}`))).toEqual([]);
    // The control of a Bot stands whole on the screen, also with a number of its own as a fifth button.
    for (const g of await page.getByRole('radiogroup').all()) {
      const b = (await g.boundingBox())!;
      expect(b.x).toBeGreaterThanOrEqual(0);
      expect(b.x + b.width).toBeLessThanOrEqual(w);
    }
  });
}

for (const [w, h] of SIZES) {
  test(`${w}x${h}: a choice far down in Settings moves nothing but the list it is in`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await page.goto(hubUrl('/feed?sheet=settings', { state: 'played' }));
    // Not only its first word: the bar of a phone has a "More" as well.
    await page.getByRole('button', { name: strings['set.moreHelp'] }).click();
    const choice = page.getByRole('switch', { name: strings['set.checks'] });
    await choice.focus();
    await page.keyboard.press('Space');
    await expect(choice).not.toBeChecked();
    for (let i = 0; i < 12; i++) await page.keyboard.press('Tab');
    // Every box that hides what is over its edge is still where it was: nobody could scroll it back. (The boxes of one pixel
    // are words for screen readers.)
    expect(await page.evaluate(() => [...document.querySelectorAll('*')].filter((el) => {
      const hides = getComputedStyle(el);
      return el.scrollTop > 0 && hides.overflowY === 'hidden' && el.clientHeight > 1;
    }).map((el) => `${el.tagName} ${el.className} ${el.scrollTop}`))).toEqual([]);
  });
  test(`${w}x${h}: a refused change can be read, whole and across its place`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await page.goto(hubUrl('/feed?sheet=made', { state: 'clash' }));
    // In the list: on a wide page the line over it opens the newest one too, by the same name.
    await page.getByRole('list', { name: strings['made.title'], exact: true }).getByRole('button', { name: 'Open Your refill page', exact: true }).click();
    await page.getByRole('button', { name: strings['made.put'], exact: true }).click();
    const words = page.getByText(strings['made.fileThere']);
    await expect(words).toBeVisible();
    expect((await words.boundingBox())!.width).toBeGreaterThan(200);
  });
  test(`${w}x${h}: a Feed that is made shows its start page, and Start stands there without scrolling`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await page.goto(hubUrl('/feed', { state: 'new' }));
    await expect(page.getByRole('heading', { name: first.ready })).toBeInViewport();
    const start = page.getByRole('button', { name: strings['start.press'], exact: true });
    await expect(start).toBeInViewport({ ratio: 1 });
    // Nothing lies over it.
    await start.click({ trial: true });
  });
  test(`${w}x${h}: a new Feed shows the question, the draft it writes and the first answer at once, and nothing jumps with a tap`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await page.goto(hubUrl('/feed', { state: 'firstFeed' }));
    const sheet = page.getByRole('region', { name: first.sheet });
    const answers = page.locator('[data-feed-answers] button');
    await expect(answers.first()).toBeInViewport({ ratio: 1 });
    await expect(sheet).toBeInViewport({ ratio: 1 });
    await noSideScroll(page);
    const edges = async (): Promise<number[]> => { const b = (await sheet.boundingBox())!; return [b.x, b.y, b.width, b.height].map(Math.round); };
    const before = await edges();
    await expect(page.locator('[data-feed-place]:not([data-early])')).toHaveCount(1);
    // The same words stood there faintly before the tap, so only a line that is written says that the tap counted.
    const written = sheet.locator('[data-fresh]');
    await expect(written).toHaveCount(0);
    await answers.first().click();
    await expect(written).toHaveText([/^candle-shop$/]);
    await expect(page.locator('[data-feed-place]').getByText(strings['begin.step'].replace('{{n}}', '2'))).toBeVisible();
    expect(await edges()).toEqual(before);
    await noSideScroll(page);
  });
  // In German and French one of the offered titles takes two lines on a phone and another takes one.
  for (const [lang, nth, words] of [['de', 1, firstDe], ['fr', 0, firstFr]] as const) {
    test(`${w}x${h} ${lang}: the question and its answers keep their place through all three taps`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: h });
      await page.goto(hubUrl('/feed', { state: 'firstEmpty' }).replace('#', `&lang=${lang}#`));
      // A slow server's page comes in English by design, and the next load tries the language again (app/lang-boot.ts).
      await expect(async () => {
        await page.locator('#hub-main').waitFor();
        const isIt = await page.evaluate(() => document.documentElement.lang) === lang;
        if (!isIt) await page.reload();
        expect(isIt).toBe(true);
      }).toPass({ timeout: 60_000 });
      const question = page.locator('[data-feed-question]');
      const answers = page.locator('[data-feed-answers] button');
      const tops = async (): Promise<number[]> => Promise.all([question, answers.first()].map(async (x) => Math.round((await x.boundingBox())!.y)));
      // A press right after another one answers nothing (still.ts).
      const press = async (n: number): Promise<void> => { await expect(page.locator('[data-feed-place]:not([data-early])')).toHaveCount(1); await answers.nth(n).click(); };
      const [about, need, last, title] = nth === 1 ? [words.aboutExamples, words['stall.need'], words['stall.last'], words.stall] : [words.aboutExamples, words['menu.need'], words['menu.last'], words.menu];
      await expect(question).toContainText(about);
      await expect(answers).toHaveCount(3);
      const before = await tops();
      await press(nth);
      await expect(question).toContainText(need);
      await expect(page.locator('[data-feed-sheet] p').first()).toHaveText(title);
      expect(await tops()).toEqual(before);
      await press(0);
      await expect(question).toContainText(last);
      expect(await tops()).toEqual(before);
    });
  }
  test(`${w}x${h}: the last row of a card keeps its room above the end of the page`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await page.goto(hubUrl('/feed', { state: 'running' }));
    const row = page.locator('[data-feed-last]').first();
    await expect(row).toBeVisible();
    await expect.poll(() => row.evaluate((el) => {
      const end = el.closest('[data-feed-place]')?.getBoundingClientRect().bottom ?? 0;
      return Math.round(end - el.getBoundingClientRect().bottom);
    })).toBeGreaterThanOrEqual(8);
  });
}

for (const [w, h] of [[320, 568], [360, 640]] as const) {
  test(`${w}x${h}: a new Feed on a low phone: the question is in sight, and every way to answer it can be scrolled to`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await page.goto(hubUrl('/feed', { state: 'firstEmpty' }));
    const question = page.locator('[data-feed-question]');
    const answers = page.locator('[data-feed-answers] button');
    const note = page.locator('[data-feed-note]');
    await expect(question).toBeInViewport({ ratio: 1 });
    const top = (await question.boundingBox())!.y;
    // A finger scrolls the page's column from anywhere on the card: nothing on the way up to it keeps the movement for itself.
    expect(await answers.first().evaluate((el) => {
      const kept: string[] = [];
      for (let e: Element | null = el; e && !e.matches('[data-feed-run]'); e = e.parentElement) if (!/^(auto|manipulation)$|pan-y/.test(getComputedStyle(e).touchAction)) kept.push(e.className);
      return kept;
    })).toEqual([]);
    const at = (await answers.first().boundingBox())!;
    await page.mouse.move(at.x + 20, at.y + 20);
    await page.mouse.wheel(0, 600);
    const own = page.getByRole('button', { name: strings['card.own'], exact: true });
    await expect(own).toBeInViewport({ ratio: 1 });
    // Not under the line that stays at the end of the page.
    const [last, end] = [(await own.boundingBox())!, (await note.boundingBox())!];
    expect(last.y + last.height).toBeLessThanOrEqual(end.y + 1);
    await answers.nth(2).click();
    await expect(question).toContainText(first['move.need']);
    await expect.poll(async () => Math.round((await question.boundingBox())!.y - top)).toBe(0);
  });
}

/** Where the parts of the card on the screen stand, from the top of the window. */
const lines = (page: Page): Promise<{ question: string; answers: number; last: number; before: number; after: number; count: number }> => page.evaluate(() => {
  const box = (el: Element): DOMRect => el.getBoundingClientRect();
  const question = document.querySelector('[data-feed-question]')!;
  const answers = document.querySelector('[data-feed-answers]')!;
  const last = document.querySelector('[data-feed-last]')!;
  const words = [...question.parentElement!.children].filter((el) => box(el).height > 0).map((el) => box(el).bottom);
  return {
    question: question.textContent, count: answers.children.length,
    answers: Math.round(box(answers).top), last: Math.round(box(last).top),
    before: Math.round(box(answers).top - Math.max(...words)),
    after: Math.round(box(last).top - box(answers.lastElementChild!).bottom),
  };
});

/** The measures of a card (the head of feed.module.css): the last row stands as far below the answers on every card, so a hand
 *  that skips stays there. The answers begin on one line; only a longer text pushes them down, by the lines it takes itself (two
 *  at the most here), for a room kept free for it would be a hole on every short card. */
function onTheLines(seen: readonly { answers: number; last: number }[]): void {
  // One pixel for a line that is not a whole number of pixels high.
  const apart = (all: number[]): number => Math.max(...all) - Math.min(...all);
  expect(apart(seen.map((x) => x.last - x.answers))).toBeLessThanOrEqual(1);
  expect(apart(seen.map((x) => x.answers))).toBeLessThanOrEqual(2 * 28);
}
/** How many of the cards have a text so long that it pushed their answers down. */
const pushed = (seen: readonly { answers: number }[]): number => {
  const line = Math.min(...seen.map((x) => x.answers));
  return seen.filter((x) => x.answers - line > 1).length;
};

for (const [w, h] of [[1920, 1080], [1440, 900], [1024, 768], [390, 844], [320, 568]] as const) {
  test(`${w}x${h}: a card is one composition, and its answers and Skip keep one line from card to card`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await page.goto(hubUrl('/feed', { state: 'running' }));
    const stands = page.locator('[data-feed-place]:not([data-early])');
    const seen: Awaited<ReturnType<typeof lines>>[] = [];
    for (let i = 0; i < 4; i++) {
      await expect(stands).toHaveCount(1);
      await expect(page.locator('[data-feed-card="question"]')).toBeVisible();
      // The cards glide for a moment.
      await expect.poll(async () => { const a = await lines(page); await page.waitForTimeout(60); return JSON.stringify(a) === JSON.stringify(await lines(page)); }).toBe(true);
      seen.push(await lines(page));
      await page.keyboard.press('ArrowDown');
      await expect(page.locator('[data-feed-question]')).not.toHaveText(seen.at(-1)!.question);
    }
    expect(new Set(seen.map((x) => x.question)).size).toBe(4);
    // The words stand right above the answers, and the last row right below three of them: no hole, no far way to Skip.
    for (const x of seen) expect(x.before, x.question).toBeLessThanOrEqual(20);
    for (const x of seen.filter((s) => s.count === 3)) expect(x.after, x.question).toBeLessThanOrEqual(20);
    onTheLines(seen);
    // The first question of a day is the long one of the four.
    expect(pushed(seen)).toBeLessThanOrEqual(1);
  });
  test(`${w}x${h}: a question of three lines pushes the answers down by its own lines only, and four answers move nothing`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await page.goto(hubUrl('/feed', { state: 'running' }));
    await expect(page.locator('[data-feed-card="question"]')).toBeVisible();
    await page.waitForTimeout(400);
    const now = await lines(page);
    await page.evaluate(() => {
      const heading = document.querySelector('[data-feed-question] :is(h2, h3)')!;
      const line = parseFloat(getComputedStyle(heading.parentElement!).lineHeight);
      const high = (): number => Math.round(heading.parentElement!.getBoundingClientRect().height / line);
      heading.textContent = 'Which';
      while (high() < 3) heading.textContent += ' of them';
      const answers = document.querySelector('[data-feed-answers]')!;
      answers.append(answers.lastElementChild!.cloneNode(true));
      answers.setAttribute('data-many', '');
    });
    const then = await lines(page);
    expect(then.count).toBe(4);
    expect(then.answers).toBeGreaterThanOrEqual(now.answers);
    onTheLines([now, then]);
    // No hole comes before them. What is too long for the smallest phone ends under them, and scrolls there.
    expect(then.before).toBeLessThanOrEqual(now.before + 1);
    expect(await page.locator('[data-feed-question]').evaluate((el) => {
      const text = el.parentElement!;
      return text.scrollHeight <= text.clientHeight + 1 || getComputedStyle(text).overflowY === 'auto';
    })).toBe(true);
  });
}

for (const [w, h] of [[1440, 900], [390, 844], [320, 568]] as const) {
  test(`${w}x${h}: a suggested answer is as high as the others, so Skip does not move when it comes`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await page.goto(hubUrl('/feed', { state: 'suggested' }));
    const answers = page.locator('[data-feed-answers] button');
    await expect(answers.filter({ hasText: 'Suggested by' })).toHaveCount(1);
    const high = await answers.evaluateAll((all) => all.map((el) => el.getBoundingClientRect().height));
    expect(high.length).toBe(3);
    expect(Math.max(...high) - Math.min(...high)).toBeLessThanOrEqual(1);
  });
}

for (const state of ['take', 'forYou', 'draftCard']) {
  test(`${state}: a card with a list or a finished draft has its last row right below its answers`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(hubUrl('/feed', { state }));
    await expect(page.locator('[data-feed-last]').first()).toBeVisible();
    await expect.poll(async () => (await lines(page)).after).toBeLessThanOrEqual(20);
  });
}

// What the bars of a browser leave of a small phone.
for (const [w, h] of [[375, 553], [360, 512], [320, 460]] as const) {
  test(`${w}x${h}: on a small phone every answer and the last row can be pressed, on the same lines from card to card`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await page.goto(hubUrl('/feed', { state: 'running' }));
    const seen: { answers: number; last: number }[] = [];
    for (let i = 0; i < 4; i++) {
      await expect(page.locator('[data-feed-place]:not([data-early])')).toHaveCount(1);
      for (const b of await page.locator('[data-feed-answers] button, [data-feed-last] button').all()) {
        await expect(b).toBeInViewport({ ratio: 1 });
        await b.click({ trial: true });
      }
      seen.push({ answers: (await page.locator('[data-feed-answers]').boundingBox())!.y, last: (await page.locator('[data-feed-last]').boundingBox())!.y });
      const question = page.locator('[data-feed-question]');
      const words = await question.innerText();
      await page.keyboard.press('ArrowDown');
      await expect(question).not.toHaveText(words);
    }
    onTheLines(seen);
    expect(pushed(seen)).toBeLessThanOrEqual(1);
  });
}

test('390x844: a reload asks first while own words are being written', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(hubUrl('/feed', { state: 'running' }));
  await expect(page.locator('[data-feed-place]:not([data-early])')).toHaveCount(1);
  await page.getByRole('button', { name: strings['card.own'], exact: true }).click();
  const field = page.locator('[data-feed-card] textarea');
  await field.pressSequentially('12 mini candles');
  const asked = page.waitForEvent('dialog');
  await page.evaluate(() => { setTimeout(() => { location.reload(); }, 0); });
  const dialog = await asked;
  expect(dialog.type()).toBe('beforeunload');
  await dialog.dismiss();
  await expect(field).toHaveValue('12 mini candles');
});

// A phone on its side, and 200 % on two usual windows.
for (const [w, h] of [[844, 390], [720, 450], [960, 540]] as const) {
  test(`${w}x${h}: with hardly any height every answer and the last row can be pressed without scrolling`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await page.goto(hubUrl('/feed', { state: 'running' }));
    const stands = page.locator('[data-feed-place]:not([data-early])');
    // There is no line below the card here, so the card says how far its area is.
    await expect(page.locator('[data-feed-who]')).toContainText('0 of 1 decided');
    for (let i = 0; i < 4; i++) {
      await expect(stands).toHaveCount(1);
      const question = page.locator('[data-feed-question]');
      await expect(question).toBeInViewport({ ratio: 1 });
      const buttons = page.locator('[data-feed-answers] button, [data-feed-last] button');
      expect(await buttons.count()).toBeGreaterThan(2);
      for (const b of await buttons.all()) {
        await expect(b).toBeInViewport({ ratio: 1 });
        // Nothing lies over it, and it is not cut by a part that scrolls.
        await b.click({ trial: true });
      }
      const words = await question.innerText();
      await page.keyboard.press('ArrowDown');
      await expect(question).not.toHaveText(words);
    }
  });
}

for (const [w, h] of [[1440, 900], [390, 844], [320, 568], [844, 390], [720, 450], [960, 540]] as const) {
  test(`${w}x${h}: back after six days the new draft comes first, whole on the screen, and on the lines of a question`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await page.goto(hubUrl('/feed', { state: 'away' }));
    const stands = page.locator('[data-feed-place]:not([data-early])');
    await expect(page.locator('[data-feed-card="own-new"]')).toBeVisible();
    await expect(stands).toHaveCount(1);
    await expect(page.locator('[data-feed-question]')).toBeInViewport({ ratio: 1 });
    await expect(page.locator('[data-feed-note]')).toContainText('Your last answer, on');
    const buttons = page.locator('[data-feed-answers] button, [data-feed-last] button');
    await expect(buttons).toHaveCount(3);
    for (const b of await buttons.all()) {
      await expect(b).toBeInViewport({ ratio: 1 });
      await b.click({ trial: true });
    }
    // The draft beside it was read meanwhile, and counts as opened: the card stays.
    await page.waitForTimeout(1200);
    const news = await lines(page);
    await page.keyboard.press('ArrowDown');
    await expect(page.locator('[data-feed-card="question"]')).toBeVisible();
    await expect(stands).toHaveCount(1);
    await page.waitForTimeout(400);
    onTheLines([news, await lines(page)]);
  });
}

for (const [w, h] of [[1440, 900], [1024, 768], [390, 844], [320, 568], [844, 390], [720, 450], [960, 540]] as const) {
  test(`${w}x${h}: a stopped Feed says so in one line with one button, which leads to the row Model`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    for (const [state, words] of [['usedUp', 'sed up until'], ['noPrice', 'Stopped: no price.']] as const) {
      await page.goto(hubUrl('/feed', { state }));
      const line = page.locator('[data-look="stopped"]');
      await expect(line).toContainText(words);
      await expect(line).toBeInViewport({ ratio: 1 });
      expect((await line.boundingBox())!.height).toBeLessThanOrEqual(48);
      // Nothing in it is higher than the line, so nothing is cut or lies over the card.
      expect(await line.evaluate((el) => [...el.children].every((x) => x.getBoundingClientRect().height <= el.getBoundingClientRect().height))).toBe(true);
      await expect(line.getByRole('button')).toHaveCount(1);
      // At the top of a wide page it can go on at once; on a phone that is in the menu of its name.
      if (w >= 1024) await expect(page.getByRole('button', { name: strings['top.goOn'], exact: true })).toBeInViewport({ ratio: 1 });
      await expect(page.getByRole('button', { name: strings['top.pause'], exact: true })).toHaveCount(0);
      await line.getByRole('button', { name: strings['stand.model.do'], exact: true }).click();
      const model = page.getByRole('button', { name: new RegExp(`${strings['set.model']}$`) });
      await expect(model).toBeFocused();
      await expect(model).toBeInViewport({ ratio: 1 });
      // Only the list it is in has moved.
      expect(await page.evaluate(() => [...document.querySelectorAll('*')].filter((el) => el.scrollTop > 0 && getComputedStyle(el).overflowY === 'hidden' && el.clientHeight > 1).map((el) => `${el.tagName} ${el.className}`))).toEqual([]);
    }
  });
}

for (const [w, h, left] of [[390, 844, 460], [390, 844, 330], [844, 390, 190]] as const) {
  test(`${w}x${h}: while a keyboard leaves ${left} px, the question, the field and its buttons stand above it`, async ({ page }) => {
    // Playwright has no keyboard on the screen: the page is told of one as a browser does it, by the visual viewport alone.
    await page.addInitScript(() => {
      const view = new EventTarget();
      let free = 0;
      Object.defineProperties(view, {
        height: { get: () => (free === 0 ? window.innerHeight : free) }, width: { get: () => window.innerWidth }, scale: { value: 1 },
        offsetTop: { value: 0 }, offsetLeft: { value: 0 }, pageTop: { value: 0 }, pageLeft: { value: 0 },
      });
      Object.defineProperty(window, 'visualViewport', { value: view });
      window.addEventListener('test-keyboard', (e) => { free = (e as CustomEvent<number>).detail; view.dispatchEvent(new Event('resize')); });
    });
    const keyboard = (px: number): Promise<void> => page.evaluate((n) => { window.dispatchEvent(new CustomEvent('test-keyboard', { detail: n })); }, px);
    await page.setViewportSize({ width: w, height: h });
    await page.goto(hubUrl('/feed', { state: 'running' }));
    await expect(page.locator('[data-feed-place]:not([data-early])')).toHaveCount(1);
    await page.getByRole('button', { name: strings['card.own'], exact: true }).click();
    const field = page.locator('[data-feed-place]').getByRole('textbox');
    await expect(field).toBeFocused();
    await field.fill('Only the ones people bring back');
    const use = page.getByRole('button', { name: strings['card.ownUse'], exact: true });
    const end = async (what: typeof field): Promise<number> => { const b = (await what.boundingBox())!; return b.y + b.height; };
    await keyboard(left);
    await expect.poll(() => end(use)).toBeLessThanOrEqual(left);
    expect(await end(field)).toBeLessThanOrEqual(left);
    expect((await field.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    const question = (await page.locator('[data-feed-question]').boundingBox())!;
    expect(question.y).toBeGreaterThanOrEqual(0);
    expect(question.y).toBeLessThan(left - 60);
    // What stands around them is away meanwhile. Gone again: everything stands as before, and the words are still there.
    const around = page.locator('[data-feed-what]');
    await expect(around).toBeHidden();
    await keyboard(0);
    await expect(around).toBeVisible();
    await expect(field).toHaveValue('Only the ones people bring back');
    await keyboard(left);
    await use.click();
    await expect(page.locator('[data-feed-note]')).toContainText('Only the ones people bring back');
  });
}

for (const [w, h] of [[390, 844], [320, 568]] as const) {
  test(`${w}x${h}: the question comes first, and what is decided is one line below the card`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await page.goto(hubUrl('/feed', { state: 'played' }));
    const line = page.locator('[data-feed-decided]');
    await expect(line).toBeVisible();
    const last = (await page.locator('[data-feed-last]').first().boundingBox())!;
    const box = (await line.boundingBox())!;
    expect(box.y).toBeGreaterThan(last.y + last.height);
    // As high as the note, which takes its place after an answer: nothing moves when one gives way to the other.
    expect(box.height).toBeLessThanOrEqual(56);
    await expect(line).toBeInViewport({ ratio: 1 });
  });
}
