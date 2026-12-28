// Playwright: what a person must be able to press or read is really on the screen. Things only a browser can tell, all wrong
// once:
//   - a choice far down in Settings pushed the whole page up, and nobody could scroll it back;
//   - a name that was typed in Settings and not saved was gone after a look at something else;
//   - the words of a refused change stood one letter per line in the drawer of a phone;
//   - Start stood below the edge of the start page;
//   - on a phone the last row of a card touched the Hub's bar;
//   - on a low phone the first question of a new Feed was not to be seen, nor its last answer, and no finger could scroll there;
//   - in German and French that question moved with a tap, for one title of the draft takes two lines and another takes one;
//   - a second press right after the first answered the next card, which nobody had seen yet;
//   - on a phone on its side, and at 200 %, an answer lay under something else;
//   - the keyboard of a phone lay over the field for one's own words.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { hubUrl, noSideScroll } from '@app/e2e';
import firstDe from './parts/First.strings.de.json';
import first from './parts/First.strings.en.json';
import firstFr from './parts/First.strings.fr.json';
import run from './parts/Run.strings.en.json';
import strings from './strings.en.json';

const SIZES = [[1440, 900], [390, 844], [360, 640]] as const;

/** Boxes that hide what is over their edge and have moved: nobody could scroll them back. (The boxes of one pixel are words for
 *  screen readers.) */
const pushedUp = (page: Page): Promise<string[]> => page.evaluate(() => [...document.querySelectorAll('*')]
  .filter((el) => el.scrollTop > 0 && getComputedStyle(el).overflowY === 'hidden' && el.clientHeight > 1)
  .map((el) => `${el.tagName} ${el.className} ${el.scrollTop}`));

for (const [w, h] of [[1440, 900], [390, 844]] as const) {
  test(`${w}x${h}: what is typed in Settings is saved by closing them`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await page.goto(hubUrl('/feed?sheet=settings', { state: 'played' }));
    const name = page.getByRole('textbox', { name: strings['start.name'], exact: true });
    await name.fill('Candles and soap');
    // The first Escape leaves the field.
    await expect(async () => { await page.keyboard.press('Escape'); await expect(name).toHaveCount(0, { timeout: 700 }); }).toPass();
    // The Feed itself has it: its menu says so, and Settings do.
    await page.locator('[data-feed-run]').getByRole('button', { name: run['more.button'], exact: true }).click();
    await page.getByRole('menuitem', { name: strings['top.settings'], exact: true }).click();
    await expect(name).toHaveValue('Candles and soap');
  });
}

// (At 1024 they stood in a narrow frame at the side; now they have the same drawer as at 1440.)
for (const [w, h, beside] of [[1440, 900, true], [1024, 768, true], [844, 390, true], [390, 844, false], [320, 568, false]] as const) {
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
    // Nor does the drawer they stand in, or any box in it. (The boxes of one pixel are words for screen readers.)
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
    expect(await pushedUp(page)).toEqual([]);
  });
  test(`${w}x${h}: a refused change can be read, whole and across its place`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await page.goto(hubUrl('/feed?sheet=made', { state: 'clash' }));
    await page.getByRole('list', { name: strings['made.title'], exact: true }).getByRole('button', { name: 'Open Your landing page', exact: true }).click();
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
    await expect(written).toHaveText([/^my-cli$/]);
    await expect(page.locator('[data-feed-place]').getByText(strings['begin.step'].replace('{{n}}', '2'))).toBeVisible();
    expect(await edges()).toEqual(before);
    await noSideScroll(page);
  });
  // German and French have longer words than English: a title or an answer can take two lines on a phone and the next one takes one.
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
      const [about, need, last, title] = nth === 1 ? [words.aboutExamples, words['tool.need'], words['tool.last'], words.tool] : [words.aboutExamples, words['ship.need'], words.when, words.ship];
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
    // A press on a question that has just come answers nothing (still.ts).
    await expect(page.locator('[data-feed-place]:not([data-early])')).toHaveCount(1);
    await answers.nth(2).click();
    await expect(question).toContainText(first['issues.need']);
    await expect.poll(async () => Math.round((await question.boundingBox())!.y - top)).toBe(0);
  });
}

/** The card on the screen: one place in the column of cards, and the only one whose parts can be pressed. */
const now = (page: Page): Locator => page.locator('[data-now]');
/** Waits until a card stands on its place, and long enough that a press on it counts (useStops.ts). */
const rests = async (page: Page): Promise<string> => {
  await expect(now(page)).toHaveCount(1);
  await expect(page.locator('[data-moving]')).toHaveCount(0);
  await page.waitForTimeout(350);
  return (await now(page).getAttribute('aria-label')) ?? '';
};
/** Goes on by the key; through a card that is higher than the page it takes more than one press. */
const goOn = async (page: Page): Promise<void> => {
  const was = await rests(page);
  await expect(async () => {
    await page.keyboard.press('ArrowDown');
    await expect(now(page)).not.toHaveAttribute('aria-label', was, { timeout: 1200 });
  }).toPass({ timeout: 15_000 });
};
/** Every button of the card on the screen can be pressed: nothing lies over it, and nothing cuts it. */
const allPress = async (page: Page): Promise<void> => {
  for (const b of await now(page).getByRole('button').all()) {
    await b.scrollIntoViewIfNeeded();
    await expect(b).toBeInViewport({ ratio: 0.98 });
    await b.click({ trial: true });
  }
};

// Usual windows, a small phone with the bars of its browser, a phone on its side, and 200 % on two usual windows.
const CARD_SIZES = [[1920, 1080, 'whole'], [1440, 900, 'whole'], [1024, 768, 'whole'], [390, 844, 'whole'], [360, 640, 'scrolls'], [375, 553, 'scrolls'], [320, 460, 'scrolls'], [844, 390, 'scrolls'], [720, 450, 'scrolls'], [960, 540, 'scrolls']] as const;
for (const [w, h, how] of CARD_SIZES) {
  test(`${w}x${h}: from card to card the question is there at once, and every answer and the last row can be pressed`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await page.goto(hubUrl('/feed', { state: 'running' }));
    const seen: string[] = [];
    for (let i = 0; i < 4; i++) {
      seen.push(await rests(page));
      const card = now(page);
      await expect(card.locator('[data-feed-question]')).toBeVisible();
      const last = card.locator('[data-feed-last]');
      if (how === 'whole') {
        // Without a movement of one's own: the question, all its answers and the last row.
        await expect(card.locator('[data-feed-question]')).toBeInViewport({ ratio: 1 });
        for (const b of await card.getByRole('button').all()) await expect(b).toBeInViewport({ ratio: 1 });
      }
      // The answers stand right above the last row, and that does not touch the end of the card.
      const [answers, row, all] = [(await card.locator('[data-feed-answers]').boundingBox())!, (await last.boundingBox())!, (await card.locator('[data-feed-card]').boundingBox())!];
      expect(row.y - answers.y - answers.height).toBeGreaterThanOrEqual(0);
      expect(row.y - answers.y - answers.height).toBeLessThanOrEqual(24);
      expect(all.y + all.height - row.y - row.height).toBeGreaterThanOrEqual(8);
      await allPress(page);
      await noSideScroll(page);
      await goOn(page);
    }
    expect(new Set(seen).size).toBe(4);
  });
}

for (const [w, h] of [[1440, 900], [390, 844], [320, 568]] as const) {
  for (const state of ['take', 'forYou', 'draftCard', 'notice', 'idea', 'cardWords', 'cardText']) {
    test(`${w}x${h}: ${state}: every button of the card can be pressed`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: h });
      await page.goto(hubUrl('/feed', { state }));
      await rests(page);
      await allPress(page);
      await noSideScroll(page);
    });
  }
  test(`${w}x${h}: a question of three lines and a fourth answer push nothing out of reach`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await page.goto(hubUrl('/feed', { state: 'running' }));
    await rests(page);
    await page.evaluate(() => {
      const card = document.querySelector('[data-now]')!;
      const heading = card.querySelector('[data-feed-question] :is(h2, h3)')!;
      const line = parseFloat(getComputedStyle(heading).lineHeight);
      heading.textContent = 'Which';
      while (Math.round(heading.getBoundingClientRect().height / line) < 3) heading.textContent += ' of them';
      const answers = card.querySelector('[data-feed-answers]')!;
      answers.append(answers.lastElementChild!.cloneNode(true));
      answers.setAttribute('data-count', String(answers.children.length));
    });
    await page.waitForTimeout(300);
    await allPress(page);
    const question = now(page).locator('[data-feed-question]');
    await question.scrollIntoViewIfNeeded();
    await expect(question).toBeInViewport({ ratio: 0.98 });
    await noSideScroll(page);
  });
}

for (const [w, h] of [[1440, 900], [390, 844]] as const) {
  test(`${w}x${h}: two presses in the same place, one right after the other, answer one card`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    for (const gap of [60, 300, 500]) {
      await page.goto('about:blank');
      await page.goto(hubUrl('/feed', { state: 'running' }));
      const was = await rests(page);
      const at = (await now(page).locator('[data-feed-answers] button').first().boundingBox())!;
      await page.mouse.click(at.x + at.width / 2, at.y + at.height / 2);
      await page.waitForTimeout(gap);
      await page.mouse.click(at.x + at.width / 2, at.y + at.height / 2);
      await expect(now(page)).not.toHaveAttribute('aria-label', was);
      await rests(page);
      // The card that came is still to be answered, and only the first one has an answer.
      await expect(now(page).locator('[data-feed-answers] button').first(), `${gap} ms`).toBeVisible();
      await expect(page.locator('[data-answered]'), `${gap} ms`).toHaveCount(1);
    }
  });
  test(`${w}x${h}: two presses on Next in the same place, one right after the other, pass no card that nobody has seen`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await page.goto(hubUrl('/feed', { state: 'running' }));
    const was = await rests(page);
    const next = now(page).getByRole('button', { name: run['card.goLater'], exact: true });
    const at = (await next.boundingBox())!;
    const second = await page.locator('[data-feed-stop="1"]').getAttribute('aria-label');
    await page.mouse.click(at.x + at.width / 2, at.y + at.height / 2);
    await page.waitForTimeout(100);
    await page.mouse.click(at.x + at.width / 2, at.y + at.height / 2);
    await expect(now(page)).not.toHaveAttribute('aria-label', was);
    expect(await rests(page)).toBe(second);
  });
  test(`${w}x${h}: a key that is held down waits for each card`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await page.goto(hubUrl('/feed', { state: 'running' }));
    await rests(page);
    const from = Number(await now(page).getAttribute('data-feed-stop'));
    // As a held key repeats: thirty times a second, for a second.
    for (let i = 0; i < 30; i++) { await page.keyboard.down('ArrowDown'); await page.waitForTimeout(33); }
    await page.keyboard.up('ArrowDown');
    await rests(page);
    const gone = Number(await now(page).getAttribute('data-feed-stop')) - from;
    expect(gone).toBeGreaterThanOrEqual(1);
    expect(gone).toBeLessThanOrEqual(6);
  });
}

test('390x844: a reload asks first while own words are being written', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(hubUrl('/feed', { state: 'running' }));
  await rests(page);
  await now(page).getByRole('button', { name: run['card.own'], exact: true }).click();
  const field = now(page).locator('textarea');
  await field.pressSequentially('12 mini candles');
  const asked = page.waitForEvent('dialog');
  await page.evaluate(() => { setTimeout(() => { location.reload(); }, 0); });
  const dialog = await asked;
  expect(dialog.type()).toBe('beforeunload');
  await dialog.dismiss();
  await expect(field).toHaveValue('12 mini candles');
});

for (const [w, h] of [[1440, 900], [1024, 768], [390, 844], [320, 568], [844, 390], [720, 450], [960, 540]] as const) {
  test(`${w}x${h}: a stopped Feed says so in one line with one button, which leads to the row Model`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    for (const [state, words] of [['usedUp', 'sed up until'], ['noPrice', 'Stopped: no price.']] as const) {
      await page.goto(hubUrl('/feed', { state }));
      const line = page.locator('[data-feed-line="stopped"]');
      await expect(line).toContainText(words);
      await expect(line).toBeInViewport({ ratio: 1 });
      // Nothing of it is cut, and nothing of it lies over the card.
      expect(await line.evaluate((el) => [...el.children].every((x) => x.scrollWidth <= x.clientWidth + 1 || getComputedStyle(x).textOverflow !== 'ellipsis'))).toBe(true);
      const cards = (await page.locator('[data-feed-cards]').boundingBox())!;
      const box = (await line.boundingBox())!;
      expect(box.y + box.height).toBeLessThanOrEqual(cards.y + 1);
      await expect(line.getByRole('button')).toHaveCount(1);
      // It can go on from the menu; Pause is not there while it stands still.
      await page.locator('[data-feed-run]').getByRole('button', { name: run['more.button'], exact: true }).click();
      await expect(page.getByRole('menuitem', { name: strings['top.goOn'], exact: true })).toBeVisible();
      await expect(page.getByRole('menuitem', { name: strings['top.pause'], exact: true })).toHaveCount(0);
      await page.keyboard.press('Escape');
      await expect(page.getByRole('menuitem')).toHaveCount(0);
      await line.getByRole('button', { name: strings['stand.model.do'], exact: true }).click();
      // Not the row under it, how hard that model thinks: its name ends with the same word.
      const model = page.getByRole('button', { name: new RegExp(`(?<!· )${strings['set.model']}$`) });
      await expect(model).toBeFocused();
      await expect(model).toBeInViewport({ ratio: 1 });
      // Only the list it is in has moved.
      expect(await pushedUp(page)).toEqual([]);
    }
  });
}

for (const [w, h, left] of [[390, 844, 460], [390, 844, 330], [844, 390, 190]] as const) {
  test(`${w}x${h}: while a keyboard leaves ${left} px, the field and its buttons stand above it`, async ({ page }) => {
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
    const was = await rests(page);
    await now(page).getByRole('button', { name: run['card.own'], exact: true }).click();
    const field = now(page).getByRole('textbox');
    await expect(field).toBeFocused();
    await field.fill('Only the ones people bring back');
    const use = now(page).getByRole('button', { name: run['card.ownUse'], exact: true });
    const end = async (what: Locator): Promise<number> => { const b = (await what.boundingBox())!; return b.y + b.height; };
    await keyboard(left);
    await expect.poll(() => end(use)).toBeLessThanOrEqual(left);
    expect(await end(field)).toBeLessThanOrEqual(left);
    expect((await field.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    expect((await field.boundingBox())!.y).toBeGreaterThanOrEqual(0);
    // Gone again: the same card, and the words are still there.
    await keyboard(0);
    await expect(now(page)).toHaveAttribute('aria-label', was);
    await expect(field).toHaveValue('Only the ones people bring back');
    await keyboard(left);
    await use.click();
    await keyboard(0);
    // Sent, and it can be taken back.
    await expect(page.locator('[data-feed-line="sent"]')).toBeVisible();
    await expect(now(page)).not.toHaveAttribute('aria-label', was);
  });
}
