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
import de from './strings.de.json';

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
    const feed = page.locator('[data-feed-run]');
    if (w === 1440) await feed.getByRole('button', { name: run['more.settings'], exact: true }).click();
    else {
      await feed.getByRole('button', { name: run['more.button'], exact: true }).click();
      await page.getByRole('menuitem', { name: strings['top.settings'], exact: true }).click();
    }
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
    expect(await page.evaluate(() => [...document.querySelectorAll('[data-papers] *,[role="dialog"] *')].filter((el) => !el.matches('input, textarea') && el.clientWidth > 1 && el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflowX !== 'visible').map((el) => `${el.tagName} ${el.className} ${el.scrollWidth}>${el.clientWidth}`))).toEqual([]);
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
    await expect(page.getByText(first.readyBody, { exact: true })).toBeInViewport({ ratio: 1 });
    const draft = page.locator('[data-feed-sheet]');
    if (w === 1440) {
      await expect(draft.getByText(first.next.replace('{{name}}', 'Support desk'))).toBeInViewport({ ratio: 1 });
      await expect(draft.getByRole('listitem')).toHaveText([first['plan.a'], first['plan.b'], first['plan.c']]);
      await expect(draft.getByRole('listitem').last()).toBeInViewport({ ratio: 1 });
    } else {
      await expect(draft.getByRole('button', { name: first.example })).toBeVisible();
    }
    const start = page.getByRole('button', { name: strings['start.press'], exact: true });
    await expect(start).toBeInViewport({ ratio: 1 });
    // Nothing lies over it.
    await start.click({ trial: true });
  });
  test(`${w}x${h}: the field comes first and the draft stays in place after the first tap`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await page.goto(hubUrl('/feed', { state: 'firstFeed' }));
    const sheet = page.getByRole('region', { name: first.sheet });
    const answers = page.locator('[data-feed-answers] button');
    const field = page.getByRole('textbox', { name: strings['begin.words'] });
    await expect(field).toBeInViewport({ ratio: 1 });
    await expect(field).not.toBeFocused();
    await expect(answers.first()).toBeInViewport({ ratio: 1 });
    if (w === 1440) {
      await expect(sheet.getByText(first.empty)).toBeVisible();
      await expect(sheet.getByText(first.example)).toHaveCount(0);
      await expect(sheet.locator('p')).toHaveCount(0);
    } else await expect(sheet).toHaveCount(0);
    await noSideScroll(page);
    await expect(page.locator('[data-feed-place]:not([data-early])')).toHaveCount(1);
    await answers.first().click();
    await expect(sheet.locator('[data-fresh]')).toHaveText([/^my-cli$/]);
    await expect(sheet).toBeInViewport({ ratio: 1 });
    const before = await sheet.boundingBox();
    await expect(page.locator('[data-feed-place]:not([data-early])')).toHaveCount(1);
    await answers.first().click();
    await expect(page.locator('[data-feed-question]')).toHaveText(first.when);
    expect(await sheet.boundingBox()).toEqual(before);
    await noSideScroll(page);
  });
  // German and French have longer words than English: a title or an answer can take two lines on a phone and the next one takes one.
  for (const [lang, nth, words] of [['de', 1, firstDe], ['fr', 0, firstFr]] as const) {
    test(`${w}x${h} ${lang}: the question and its answers keep their place between the second and third questions`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: h });
      await page.goto(hubUrl('/feed?begin=1&bot=website-builder', { state: 'blog' }).replace('#', `&lang=${lang}#`));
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
      const [need, last, title] = nth === 0 ? [words['tool.need'], words['tool.last'], words.tool] : [words.needOwn, words.when, words.docs];
      await expect(question).toContainText(words.about.replace('{{bot}}', 'Website Builder'));
      await expect(answers).toHaveCount(3);
      await press(nth);
      await expect(question).toContainText(need);
      await expect(page.locator('[data-feed-sheet] p').first()).toHaveText(title);
      const before = await tops();
      await press(0);
      await expect(question).toContainText(last);
      expect(await tops()).toEqual(before);
    });
  }
}

for (const [w, h] of [[320, 568], [360, 640]] as const) {
  test(`${w}x${h}: a new Feed on a low phone: the question is in sight, and every way to answer it can be scrolled to`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await page.goto(hubUrl('/feed?begin=1&bot=website-builder', { state: 'blog' }));
    const question = page.locator('[data-feed-question]');
    const answers = page.locator('[data-feed-answers] button');
    const note = page.locator('[data-feed-note]');
    await expect(question).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole('textbox', { name: strings['begin.words'] })).toBeInViewport({ ratio: 1 });
    // A finger scrolls the page's column from anywhere on the card: nothing on the way up to it keeps the movement for itself.
    expect(await answers.first().evaluate((el) => {
      const kept: string[] = [];
      for (let e: Element | null = el; e && !e.matches('[data-feed-run]'); e = e.parentElement) if (!/^(auto|manipulation)$|pan-y/.test(getComputedStyle(e).touchAction)) kept.push(e.className);
      return kept;
    })).toEqual([]);
    const at = (await answers.first().boundingBox())!;
    await page.mouse.move(at.x + 20, at.y + 20);
    await page.mouse.wheel(0, 600);
    const own = answers.last();
    await expect(own).toBeInViewport({ ratio: 1 });
    // Not under the line that stays at the end of the page.
    const [last, end] = [(await own.boundingBox())!, (await note.boundingBox())!];
    expect(last.y + last.height).toBeLessThanOrEqual(end.y + 1);
    // A press on a question that has just come answers nothing (still.ts).
    await expect(page.locator('[data-feed-place]:not([data-early])')).toHaveCount(1);
    await answers.nth(2).click();
    await expect(question).toContainText(first.needOwn);
    await expect(question).toBeInViewport({ ratio: 1 });
  });
}

test('at 360 px the German answers and all three navigation buttons are within reach', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto(hubUrl('/feed?begin=1&bot=website-builder', { state: 'blog' }).replace('#', '&lang=de#'));
  await expect(async () => {
    await page.locator('#hub-main').waitFor();
    const lang = await page.evaluate(() => document.documentElement.lang);
    if (lang !== 'de') await page.reload();
    expect(lang).toBe('de');
  }).toPass();
  await expect(page.getByText(firstDe.choose)).toBeVisible();
  await expect(page.locator('[data-feed-place]:not([data-early])')).toHaveCount(1);
  await page.getByRole('button', { name: firstDe.docs }).click();
  await expect(page.locator('[data-feed-question]')).toHaveText(firstDe.needOwn);
  for (const name of [de['keys.back'], de['set.over'], de['made.close']]) {
    const button = page.locator('[data-feed-run]').getByRole('button', { name, exact: true });
    await button.click({ trial: true });
    await expect(button).toBeInViewport({ ratio: 1 });
    expect(await button.evaluate((b) => b.scrollWidth <= b.clientWidth)).toBe(true);
  }
  await noSideScroll(page);
});

test('a new Feed has its own actions, and the Feed that runs is one press away behind its name', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(hubUrl('/feed?begin=1&bot=website-builder', { state: 'blog' }));
  const head = page.locator('[data-feed-run]');
  await head.getByRole('button', { name: strings['set.more'], exact: true }).click();
  await expect(page.getByRole('menuitem')).toHaveText([strings['set.over'], first.drop]);
  await page.keyboard.press('Escape');
  // The Bots are the only row there is.
  await expect(head.getByRole('tablist')).toHaveCount(0);
  await head.getByRole('button', { name: strings['top.newFeed'], exact: true }).click();
  await page.getByRole('menuitem', { name: /^blog/ }).click();
  await expect(page.locator('[data-feed-cards]')).toBeVisible();
});

test('throwing away a begun Feed takes one press and Undo brings it back', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(hubUrl('/feed?begin=1&bot=website-builder', { state: 'blog' }));
  await expect(page.locator('[data-feed-place]:not([data-early])')).toHaveCount(1);
  await page.getByRole('button', { name: first.docs }).click();
  await expect(page.getByText(first.needOwn)).toBeVisible();
  await page.locator('[data-feed-run]').getByRole('button', { name: strings['set.more'], exact: true }).click();
  await page.getByRole('menuitem', { name: first.drop }).click();
  await expect(page.getByText(first.cleared.replace('{{name}}', first.docs), { exact: true })).toBeVisible();
  await expect(page.locator('[data-feed-cards]')).toBeVisible();
  await page.getByRole('button', { name: strings['card.undo'], exact: true }).click();
  await expect(page.getByText(first.needOwn)).toBeVisible();
  await expect(page.locator('[data-feed-sheet] p').first()).toHaveText(first.docs);
});

/** The card on the screen: one place in the column of cards, and the only one whose parts can be pressed. */
const now = (page: Page): Locator => page.locator('[data-now]');
/** Waits until a card stands on its place, and long enough that a press on it counts (useStops.ts). */
const rests = async (page: Page): Promise<string> => {
  await expect(now(page)).toHaveCount(1);
  await expect(page.locator('[data-moving]')).toHaveCount(0);
  await page.waitForTimeout(350);
  return (await now(page).getAttribute('aria-label')) ?? '';
};
/** By the page's own clock: when each press was made and when the page took it, and when the movement to the next card began. */
interface Times { made: number[]; taken: number[]; goes: number }
const noteTimes = (page: Page): Promise<void> => page.evaluate(() => {
  const times: Times = { made: [], taken: [], goes: Number.MAX_VALUE };
  (window as unknown as { times: Times }).times = times;
  window.addEventListener('click', (e) => { times.made.push(e.timeStamp); times.taken.push(performance.now()); }, true);
  new MutationObserver(() => { times.goes = Math.min(times.goes, performance.now()); })
    .observe(document.querySelector('[data-feed-cards]')!, { attributeFilter: ['data-moving'] });
});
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

for (const [width, height] of [[360, 780], [390, 844], [1280, 720], [1440, 900], [1992, 1100]] as const) {
  test(`${width}x${height}: one open question, two quiet rows and at most twelve card actions`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto(hubUrl('/feed', { state: 'running' }));
    const feed = page.locator('[data-feed-run]');
    await expect(feed.locator('[data-feed-preview]')).toHaveCount(2);
    await expect(feed.locator('[data-feed-preview] svg')).toHaveCount(2);
    await expect(feed.locator('[data-feed-row-name]')).toHaveCount(0);
    const card = now(page).locator('[data-feed-card]');
    const widthOfCard = (await card.boundingBox())!.width;
    if (width === 1992) expect(widthOfCard).toBeGreaterThan(720);
    const panel = feed.getByRole('complementary', { name: strings['top.label'] });
    if (width >= 1280) {
      await expect(panel.locator('[data-feed-preview]')).toHaveCount(2);
      const side = (await panel.boundingBox())!;
      const question = (await card.boundingBox())!;
      expect(side.x).toBeGreaterThan(question.x + question.width);
      expect(side.y).toBeCloseTo(question.y, 0);
      await expect(panel.getByText(run['earlier.title'])).toBeVisible();
    } else await expect(panel).toHaveCount(0);
    for (const row of await feed.locator('[data-feed-preview]').all()) {
      if (width < 1280) expect((await row.boundingBox())!.width).toBeCloseTo(widthOfCard, 0);
      const bot = row.locator(':scope > span').first();
      await expect(bot).toHaveText('Support desk');
      expect((await bot.boundingBox())!.width).toBeLessThanOrEqual(1);
    }
    await expect(feed.locator('[data-feed-answers]')).toHaveCount(1);
    await expect(now(page).locator('[data-feed-answers] button').first()).toBeInViewport({ ratio: 1 });
    const own = card.getByRole('button', { name: run['card.own'] }).locator('svg');
    const later = card.getByRole('button', { name: run['card.goLater'] }).locator('svg');
    await expect(own).toBeVisible();
    await expect(later).toBeVisible();
    const edge = (await card.locator('[data-feed-answers]').boundingBox())!;
    const arrow = (await later.boundingBox())!;
    expect(Math.abs((await own.boundingBox())!.x - edge.x)).toBeLessThanOrEqual(2);
    expect(Math.abs(arrow.x + arrow.width - edge.x - edge.width)).toBeLessThanOrEqual(2);
    expect(await card.locator('button, a').count()).toBeLessThanOrEqual(12);
    await noSideScroll(page);
  });
}

for (const [width, height, lines] of [[360, 780, 2], [1440, 900, 1]] as const) {
  test(`${width} shows the explanation below the question and offers the full text only when it overflows`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto(hubUrl('/feed', { state: 'running' }));
    const card = now(page);
    const reason = card.locator('[data-feed-question] + [data-feed-reason]');
    const text = 'Three people asked for one in December.';
    await expect(reason).toHaveText(text);
    const tip = card.getByRole('button', { name: /^About Installs/ });
    await expect(tip).toHaveCount(0);
    // Keep the same explanation and change how much of it fits.
    await reason.evaluate((el) => { el.style.inlineSize = 'var(--sp-10)'; });
    await expect(tip).toBeVisible();
    expect(await reason.evaluate((el) => el.clientHeight / parseFloat(getComputedStyle(el).lineHeight))).toBeCloseTo(lines, 1);
    await tip.click();
    await expect(page.getByRole('dialog')).toContainText(text);
    await page.keyboard.press('Escape');
    await reason.evaluate((el) => { el.style.inlineSize = ''; });
    await expect(tip).toHaveCount(0);
  });
}

for (const [width, height] of [[360, 780], [390, 844]] as const) {
  test(`${width} shows the first screen of both versions and returns focus to the picture after a look`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto(hubUrl('/feed', { state: 'chief' }));
    const card = now(page);
    const pagePicture = card.locator('[data-real="page"]');
    await expect(pagePicture).toBeVisible();
    expect((await pagePicture.boundingBox())!.height).toBeGreaterThanOrEqual(150);
    const answers = card.locator('[data-feed-answers] [data-variant="bubble"]');
    await expect(answers.first()).toBeInViewport({ ratio: 1 });
    await expect(answers.nth(1)).toBeInViewport({ ratio: width === 390 ? 1 : 0.1 });
    if (width === 390) await expect(answers.last()).toBeInViewport({ ratio: 1 });
    const question = 'Two first lines for it. Which one sounds like you?';
    await page.getByRole('article', { name: question }).click();
    await expect(card).toHaveAttribute('aria-label', question);
    await expect(page.locator('[data-moving]')).toHaveCount(0);
    const pictures = card.getByRole('button', { name: run['card.look'] });
    await expect(pictures).toHaveCount(2);
    for (const picture of await pictures.all()) expect((await picture.boundingBox())!.height).toBeGreaterThanOrEqual(108);
    for (const image of await card.locator('[data-real] img').all()) await expect.poll(() => image.evaluate((img) => parseFloat(img.style.blockSize))).toBeGreaterThanOrEqual(640);
    await expect(answers.first()).toBeInViewport({ ratio: 1 });
    await expect(answers.last()).toBeInViewport({ ratio: width === 390 ? 1 : 0.1 });
    const picture = pictures.first();
    if (width === 360) await picture.click();
    else await picture.press('Enter');
    const dialog = page.getByRole('dialog', { name: question });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'One command. Your app is online.' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(picture).toBeFocused();
    await expect(card.locator('[data-picked]')).toHaveCount(0);
  });
}

test('a press on a waiting row brings its answers to the top, also across another row', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(hubUrl('/feed', { state: 'running' }));
  await rests(page);
  const cards = page.locator('[data-feed-cards]');
  const first = cards.locator('[data-feed-stop="0"]');
  const row = cards.getByRole('article', { name: 'What should the paid plan cost?' });
  const preview = page.getByRole('complementary', { name: strings['top.label'] }).getByRole('button', { name: /What should the paid plan cost/ });
  await expect(preview).toBeInViewport({ ratio: 1 });
  await expect(row.locator('button, [data-feed-answers], [data-real]')).toHaveCount(0);
  const height = (await first.boundingBox())!.height;
  await preview.click();
  await expect(row).toHaveAttribute('data-now', '');
  await rests(page);
  await expect(row.getByRole('button', { name: '$9' })).toBeInViewport();
  expect(Math.abs((await row.boundingBox())!.y - (await cards.boundingBox())!.y)).toBeLessThanOrEqual(2);
  expect((await first.boundingBox())!.height).toBe(height);
  await expect(cards.locator('[data-feed-stop="1"] [data-feed-card]')).toHaveAttribute('inert', '');
  await row.getByRole('button', { name: '$9' }).focus();
  await page.keyboard.press('ArrowUp');
  await expect(now(page)).toHaveAttribute('data-feed-stop', '1');
  await rests(page);
  await expect(now(page)).toBeFocused();
  await expect(row.locator('button')).toHaveCount(0);
});

test('offline the last row opens at the top without an end behind it, and the first keeps its full height', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(hubUrl('/feed', { state: 'offline' }));
  await expect(page.locator('[data-feed-line]')).toContainText('No connection.');
  const cards = page.locator('[data-feed-cards]');
  const slots = cards.locator('[data-feed-stop]');
  await expect(cards.locator('[data-feed-end]')).toHaveCount(0);
  const count = await slots.count();
  expect(count).toBeGreaterThan(4);
  const height = (await slots.first().boundingBox())!.height;
  for (let i = 1; i < count; i++) {
    await expect(page.getByRole('complementary', { name: strings['top.label'] }).locator('[data-feed-preview]').first()).toContainText((await slots.nth(i).getAttribute('aria-label'))!);
    await goOn(page);
  }
  await rests(page);
  await expect(slots.last()).toHaveAttribute('data-now', '');
  expect(Math.abs((await slots.last().boundingBox())!.y - (await cards.boundingBox())!.y)).toBeLessThanOrEqual(2);
  expect(Math.abs((await slots.first().boundingBox())!.height - height)).toBeLessThanOrEqual(1);
});

test('on a phone the line and its action clear the card by at least 16 px', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  for (const state of ['running', 'outSignedOut']) {
    await page.goto(hubUrl('/feed', { state }));
    const line = page.locator('[data-feed-line]');
    await expect(line).toContainText(state === 'running' ? 'waiting for your answer' : 'Sign in');
    const card = now(page).locator('[data-feed-card]');
    await expect(card).toBeVisible();
    const box = (await line.boundingBox())!;
    expect((await card.boundingBox())!.y - box.y - box.height).toBeGreaterThanOrEqual(16);
  }
});

test('nothing new is said once, with search below the explanation and the Map link in the line', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto(hubUrl('/feed', { state: 'nothingNew' }));
  const line = page.locator('[data-feed-line]');
  await expect(line).toHaveText(/^\d+\squestions are still open on the Map\.$/);
  await expect(page.locator('[data-feed-run]').getByText(/Nothing new/)).toHaveCount(1);
  const words = now(page).getByText(run['end.body']);
  const search = now(page).getByRole('button', { name: strings['stand.nothingNew.do'] });
  await expect(search).toBeInViewport({ ratio: 1 });
  const body = (await words.boundingBox())!;
  expect((await search.boundingBox())!.y).toBeGreaterThanOrEqual(body.y + body.height);
  await line.getByRole('link', { name: strings['stand.map'] }).click();
  await expect(page.getByRole('dialog', { name: strings['top.map'] })).toBeVisible();
});

test('a wrapped action starts under the words on either side of the page, and moves into the panel on a wide page', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto(hubUrl('/feed', { state: 'outSignedOut' }));
  const line = page.locator('[data-feed-line]');
  const words = line.locator('[data-literal]').first();
  const action = line.getByRole('button', { name: run['line.signIn'] });
  await expect(action).toBeVisible();
  // Give the button the room of a longer translation.
  await action.evaluate((el) => { el.style.minInlineSize = 'calc(2 * var(--sp-10) + var(--sp-3))'; });
  // With a second action, as after visiting a Bot's sign-in, both start on the same row under the sentence.
  for (const two of [false, true]) {
    if (two) await action.evaluate((el) => {
      const other = el.cloneNode(true) as HTMLElement;
      other.textContent = 'Send again';
      el.after(other);
    });
    for (const dir of ['ltr', 'rtl']) {
      await line.evaluate((el, side) => { el.setAttribute('dir', side); }, dir);
      const a = (await action.boundingBox())!;
      const w = (await words.boundingBox())!;
      expect(a.y).toBeGreaterThanOrEqual(w.y + w.height);
      const start = (b: typeof a): number => dir === 'rtl' ? b.x + b.width : b.x;
      expect(Math.abs(start(a) - start(w))).toBeLessThanOrEqual(1);
      if (two) expect((await line.getByRole('button').last().boundingBox())!.y).toBeCloseTo(a.y, 0);
    }
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  const panel = page.getByRole('complementary', { name: strings['top.label'] });
  await expect(panel.locator('[data-feed-line]')).toBeVisible();
  await expect(action).toBeInViewport({ ratio: 1 });
  await expect(words).toBeInViewport({ ratio: 1 });
});

test('a pause and nothing new have a ring, and a missing sign-in has the warning dot', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  for (const [state, text, warn] of [['signedOut', 'not connected', true], ['paused', 'Paused.', false], ['nothingNew', 'questions are still open', false]] as const) {
    await page.goto(hubUrl('/feed', { state }));
    const line = page.locator('[data-feed-line]');
    await expect(line).toContainText(text);
    const dot = line.locator('i[aria-hidden]').first();
    const colours = await dot.evaluate((el) => {
      const style = getComputedStyle(el);
      const ink = style.backgroundColor;
      const shadow = style.boxShadow;
      el.style.color = 'var(--hx-warn-fill)';
      return { ink, shadow, warning: style.color };
    });
    if (warn) expect(colours.ink).toBe(colours.warning);
    else {
      expect(colours.ink).toBe('rgba(0, 0, 0, 0)');
      expect(colours.shadow).toContain('inset');
    }
  }
});

test('the German Start page has room above its footer for both model rows without scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto(hubUrl('/feed', { state: 'new' }).replace('#', '&lang=de#'));
  await expect(async () => {
    await page.locator('#hub-main').waitFor();
    const lang = await page.evaluate(() => document.documentElement.lang);
    if (lang !== 'de') await page.reload();
    expect(lang).toBe('de');
  }).toPass();
  const start = page.locator('[data-feed-start]');
  await expect(start.getByText(firstDe.readyBody)).toBeInViewport({ ratio: 1 });
  const rows = start.locator('dl > div');
  await expect(rows).toHaveCount(4);
  await rows.last().evaluate((row, name) => {
    const small = row.cloneNode(true) as HTMLElement;
    row.querySelector('dd')!.textContent = 'Claude Sonnet 5.5';
    small.querySelector('dt')!.textContent = name;
    small.querySelector('dd')!.textContent = 'Claude Haiku 5.5';
    row.after(small);
  }, de['set.small']);
  const footer = start.locator('[data-feed-work]').locator('..');
  await expect(start.getByRole('button', { name: de['start.press'], exact: true })).toBeInViewport({ ratio: 1 });
  for (const row of await rows.all()) await expect(row).toBeInViewport({ ratio: 1 });
  const last = (await rows.last().boundingBox())!;
  expect((await footer.boundingBox())!.y - last.y - last.height).toBeGreaterThanOrEqual(8);
  expect(await start.evaluate((el) => el.scrollTop)).toBe(0);
});

test('Start shares one column for the values and keeps the small model name on one line', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto(hubUrl('/feed', { state: 'new' }));
  const table = page.locator('[data-feed-start] dl');
  await expect(table.getByText(strings['set.model'], { exact: true })).toBeVisible();
  // As with two different providers, the longest label decides the width for all the rows.
  for (const word of [strings['set.small'], de['set.small']]) {
    const label = table.locator('dt').last();
    await label.evaluate((el, name) => { el.textContent = name; }, word);
    await expect.poll(() => label.evaluate((el) => el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight))).toBeCloseTo(1, 1);
    const values = await table.locator('dd').evaluateAll((all) => all.map((el) => el.getBoundingClientRect().x));
    expect(new Set(values).size).toBe(1);
    const box = (await label.boundingBox())!;
    expect(values[0]! - box.x - box.width).toBeGreaterThanOrEqual(8);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  // The old frame, padding, label and gap took 126 px together.
  const path = table.locator('dd:has(bdi)');
  expect((await path.boundingBox())!.width).toBeGreaterThanOrEqual((await table.boundingBox())!.width - 126);
  await noSideScroll(page);
});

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
    for (const gap of [60, 300]) {
      // On a slow computer the second press comes later than it was sent. Once the next card has stood its 250 ms such a press
      // counts, and rightly: then nothing was tried, and it is pressed again.
      const late: string[] = [];
      let isJudged = false;
      while (!isJudged && late.length < 3) {
        await page.goto('about:blank');
        await page.goto(hubUrl('/feed', { state: 'running' }));
        const was = await rests(page);
        const at = (await now(page).locator('[data-feed-answers] button').first().boundingBox())!;
        await noteTimes(page);
        await page.mouse.click(at.x + at.width / 2, at.y + at.height / 2);
        await page.waitForTimeout(gap);
        await page.mouse.click(at.x + at.width / 2, at.y + at.height / 2);
        await expect(now(page)).not.toHaveAttribute('aria-label', was);
        await rests(page);
        const { made, taken, goes } = await page.evaluate(() => (window as unknown as { times: Times }).times);
        expect(taken).toHaveLength(2);
        // The next card stands later than the movement to it begins, so within 250 ms of that beginning no press may count.
        if (taken[1]! >= goes + 250) {
          late.push(`${Math.round(made[1]! - made[0]!)} ms`);
          continue;
        }
        isJudged = true;
        // The card that came is still to be answered, and only the first one has an answer.
        await expect(now(page).locator('[data-feed-answers] button').first(), `${gap} ms`).toBeVisible();
        await expect(page.locator('[data-answered]'), `${gap} ms`).toHaveCount(1);
      }
      expect(isJudged, `this computer is too slow to press twice within ${gap} ms, it took ${late.join(', ')}`).toBe(true);
    }
  });
  test(`${w}x${h}: a card that has just come takes no press for 250 ms`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await page.goto(hubUrl('/feed', { state: 'running' }));
    const was = await rests(page);
    // The page's clock stands still and its timers run on, so it is the same moment however long a press takes to get there.
    const start = await page.evaluate(() => Date.now());
    await page.clock.setFixedTime(start);
    await now(page).locator('[data-feed-answers] button').first().click();
    await expect(now(page)).not.toHaveAttribute('aria-label', was);
    const second = await rests(page);
    // Its own first answer: on a phone it stands elsewhere than the last card's. All three presses go to this one place, so the
    // one that counts shows that the two before it were on the button too.
    const at = (await now(page).locator('[data-feed-answers] button').first().boundingBox())!;
    for (const [after, answers] of [[0, 1], [249, 1], [250, 2]] as const) {
      await page.clock.setFixedTime(start + after);
      await page.mouse.click(at.x + at.width / 2, at.y + at.height / 2);
      // Long enough for an answer to be seen that must not be there.
      await page.waitForTimeout(300);
      await expect(page.locator('[data-answered]'), `${after} ms`).toHaveCount(answers);
      if (answers === 1) expect(await rests(page), `${after} ms`).toBe(second);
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
    // Every movement that begins from rest (useStops.ts marks the area while one is under way). How many cards go by hangs on how fast
    // the computer is; that each of them came to rest before the next one began does not.
    const cards = page.locator('[data-feed-cards]');
    await cards.evaluate((el) => {
      new MutationObserver((all) => { el.setAttribute('data-test-begun', String(Number(el.getAttribute('data-test-begun')) + all.filter((x) => x.oldValue === null).length)); })
        .observe(el, { attributeFilter: ['data-moving'], attributeOldValue: true });
    });
    // As a held key repeats: thirty times.
    for (let i = 0; i < 30; i++) { await page.keyboard.down('ArrowDown'); await page.waitForTimeout(33); }
    await page.keyboard.up('ArrowDown');
    await rests(page);
    const gone = Number(await now(page).getAttribute('data-feed-stop')) - from;
    expect(gone).toBeGreaterThanOrEqual(1);
    await expect(cards).toHaveAttribute('data-test-begun', String(gone));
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
      if (w === 1440) expect(box.x).toBeGreaterThanOrEqual(cards.x + cards.width);
      else expect(box.y + box.height).toBeLessThanOrEqual(cards.y + 1);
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
