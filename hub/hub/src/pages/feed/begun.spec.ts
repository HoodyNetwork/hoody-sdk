// Playwright: a new Feed that is begun in a Bot's tab "Feed", in the whole Hub. Wrong once: "Start" there led to another page, and
// whoever left before the third answer began again. begun.test.tsx has the rest, and pages/bots/besideFeed.test.tsx that what is
// written to the Bot stays; here is what only a browser can tell: the address of the Bots page, a real reload, and that the answers and their
// last row stand whole.
import { expect, test, type Locator } from '@playwright/test';
import { hubUrl, noSideScroll } from '@app/e2e';
import kit from '@kit/strings.en.json';
import firstDe from './parts/First.strings.de.json';
import first from './parts/First.strings.en.json';
import de from './strings.de.json';
import strings from './strings.en.json';

const BOT = `/bots?sel=${encodeURIComponent('c0a7150000000000000000a1~f1f1f1f1f1f1f1f1f1f1f1f1~scout')}&tab=feed`;

for (const [w, h] of [[1440, 900], [390, 844]] as const) {
  test(`${w}x${h}: from Start to the first card, with a reload between: the address stays the Bot's, and no answer is cut or lost`, async ({ page }) => {
    test.slow(); // three loads of the whole Hub and all three questions
    await page.setViewportSize({ width: w, height: h });
    // A Hub that serves no Feed page has no such tab either.
    await page.goto(hubUrl('/feed'));
    const missing = page.getByText(kit['page.notFound.title'], { exact: true });
    await expect(missing.or(page.locator('[data-hub-title]')).first()).toBeAttached();
    test.skip(await missing.count() > 0, 'this Hub serves no Feed page');
    await page.goto('about:blank');
    await page.goto(hubUrl(BOT, { state: 'besideNone' }));
    const press = async (name: string | RegExp): Promise<void> => {
      const button = page.getByRole('button', { name, exact: true });
      await expect(button).toBeVisible();
      // A press right after a question came belongs to the one before it, and is let go (still.ts).
      await expect(page.locator('[data-early]')).toHaveCount(0);
      await button.click();
    };
    // The Bot is in no Feed yet: what one looks like stands there, and the way to start one.
    await expect(page.locator('[data-try-card]')).toBeVisible();
    await press('Start a Feed with Scout');
    // The sheet begins with the first answer. From then on the answers keep their place.
    const top = async (): Promise<number> => Math.round((await page.locator('[data-feed-answers] button').first().boundingBox())!.y);
    const clear = async (): Promise<number> => {
      const own = (await page.getByRole('button', { name: strings['card.own'], exact: true }).boundingBox())!;
      return (await page.locator('[data-feed-note]').boundingBox())!.y - own.y - own.height;
    };
    // Not only that nothing is early: that is also so before the first question is drawn.
    await expect(page.locator('[data-feed-place]:not([data-early])')).toHaveCount(1);
    await expect(page.locator('[data-feed-note]')).toContainText(first.long);
    const field = page.getByRole('textbox', { name: strings['begin.words'] });
    await expect(field).toBeInViewport({ ratio: 1 });
    if (w === 390) await expect(field).not.toBeFocused();
    await field.fill('A release checklist');
    await field.press('Enter');
    await expect(page.getByRole('button', { name: first['need.page'], exact: true })).toBeVisible();
    await expect(page.locator('[data-feed-question]')).toHaveText(first.needOwn);
    await press(strings['set.over']);
    await expect(field).toHaveValue('');
    await expect(page.getByText(first.cleared.replace('{{name}}', 'A release checklist'), { exact: true })).toBeVisible();
    await page.getByRole('button', { name: strings['card.undo'], exact: true }).click();
    await expect(page.locator('[data-feed-question]')).toHaveText(first.needOwn);
    await expect(page.locator('[data-feed-sheet] p').first()).toHaveText('A release checklist');
    await page.reload();
    await expect(page.getByRole('button', { name: first['need.page'] })).toBeVisible();
    const before = await top();
    await press(first['need.page']);
    await expect(page.getByRole('button', { name: first['when.never'], exact: true })).toBeVisible();
    // On a phone the sentence about who may give work comes between the third question and its answers, on a wide page it stands at the foot.
    if (w === 390) expect(await top()).toBeGreaterThan(before);
    else expect(await top()).toBe(before);
    // Wrong once on a phone: the line at the foot lay over the last way to answer. It is seen whole without scrolling, and nothing lies over it.
    expect(await clear()).toBeGreaterThanOrEqual(0);
    await expect(page.getByRole('button', { name: strings['card.own'], exact: true })).toBeInViewport({ ratio: 1 });
    await press(strings['card.own']);
    const own = page.getByRole('textbox', { name: strings['card.ownLabel'] });
    await own.fill('Before the release');
    await press(strings['set.over']);
    await expect(field).toHaveValue('');
    await page.getByRole('button', { name: strings['card.undo'], exact: true }).click();
    await expect(own).toHaveValue('Before the release');
    await expect(page.locator('[data-feed-sheet] p').first()).toHaveText('A release checklist');
    await expect(page.locator('[data-feed-sheet] [data-fresh]')).toHaveText(first['need.page']);
    await press(strings['card.ownCancel']);
    await press(first['when.never']);
    await press(strings['start.press']);
    // Its first card, in the same tab.
    const card = page.locator('[data-now]');
    await expect(card.locator('[data-feed-answers] button').first()).toBeVisible();
    await expect(card.locator('[data-feed-next]').getByRole('button')).toBeVisible();
    await expect(page).toHaveURL(/#\/bots\?.*tab=feed&feed=feed_/);
    await noSideScroll(page);
  });
}

/** The corners of a part that are out of the window or lie under something else. Being in the window alone does not tell that. */
const seen = (part: Locator): Promise<string[]> => part.evaluate((el) => {
  const r = el.getBoundingClientRect();
  const at = { topLeft: [r.left + 2, r.top + 2], topRight: [r.right - 2, r.top + 2], bottomLeft: [r.left + 2, r.bottom - 2], bottomRight: [r.right - 2, r.bottom - 2], middle: [(r.left + r.right) / 2, (r.top + r.bottom) / 2] } as const;
  return Object.entries(at).filter(([, [x, y]]) => {
    const on = document.elementFromPoint(x, y);
    // A round corner shows what the part itself lies on, inside the column that scrolls.
    return !on || !(el.contains(on) || (on.contains(el) && el.closest('[data-feed-run]')?.contains(on)));
  }).map(([name]) => name);
});

// The answer to the third question makes the first Feed, and from then on fewer people may give the Bots work. A Bot's tab leaves the
// least room on a phone, and the bars of its browser take more of it. Without a sign-in the same place says what is missing; 420 is
// what an open keyboard leaves of a phone.
for (const [lang, words, page_] of [['en', first, strings], ['de', firstDe, de]] as const) {
  for (const [w, h, isIn] of [[390, 844, true], [375, 667, true], [360, 640, true], [375, 667, false], [360, 420, false]] as const) {
    test(`${w}x${h} ${lang}: ${isIn ? 'what the third answer changes' : 'that no sign-in is ready'} is on the screen before it is pressed`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: h });
      await page.goto((isIn ? hubUrl(`${BOT}&feed=new`, { state: 'besideNone' }) : hubUrl('/feed', { state: 'noModel' })).replace('#', `&lang=${lang}#`));
      const missing = page.getByText(kit['page.notFound.title'], { exact: true });
      const field = page.getByRole('textbox', { name: page_['begin.words'] });
      // A slow server's page comes in English by design, and the next load tries the language again (app/lang-boot.ts).
      await expect(async () => {
        await page.locator('#hub-main').waitFor();
        const isIt = await page.evaluate(() => document.documentElement.lang) === lang;
        if (!isIt) await page.reload();
        expect(isIt).toBe(true);
      }).toPass({ timeout: 60_000 });
      await expect(missing.or(field).first()).toBeAttached();
      test.skip(await missing.count() > 0, 'this Hub serves no Feed page');
      const still = page.locator('[data-feed-place]:not([data-early])');
      await expect(still).toHaveCount(1);
      await field.fill('A release checklist');
      await field.press('Enter');
      const need = page.getByRole('button', { name: words['need.page'], exact: true });
      await expect(need).toBeVisible();
      await expect(still).toHaveCount(1);
      await need.click();
      await expect(page.locator('[data-feed-question]')).toHaveText(words.when);
      await expect(still).toHaveCount(1);
      const says = isIn ? page.locator('[data-feed-work] > span') : page.locator('[data-feed-left]').getByText(page_['stand.signedOut'], { exact: true });
      await expect(says).toHaveText(isIn ? words.work : page_['stand.signedOut']);
      // Nothing is scrolled up to here: the question, the sentence and the answers are there to be read, and nothing lies over them. Only
      // the lowest phones scroll to the last answer.
      const answers = await page.locator('[data-feed-answers] button').all();
      expect(answers).toHaveLength(3);
      for (const part of [page.locator('[data-feed-question]'), says, ...answers.slice(0, h < 667 ? 2 : 3)]) expect(await seen(part)).toEqual([]);
      const own = page.getByRole('button', { name: page_['card.own'], exact: true });
      // The head of a Bot takes one row more where its words are long: a low phone then scrolls to the last way to answer.
      if (h < 667 || (isIn && h === 667)) await own.scrollIntoViewIfNeeded();
      expect(await seen(own)).toEqual([]);
      if (h !== 420) return;
      // Pressed so far down that the reason is out of sight: the press makes nothing, and brings the reason back.
      await own.click();
      await page.getByRole('textbox', { name: page_['card.ownLabel'] }).fill('Friday before noon');
      const use = page.locator('[data-feed-place]').getByRole('button', { name: page_['card.next'], exact: true });
      // The open keyboard of a low phone, and scrolled until the button is the first thing on the screen, as far as the page goes.
      await page.setViewportSize({ width: w, height: 300 });
      await use.evaluate((el) => el.scrollIntoView({ block: 'start' }));
      expect(await seen(says)).not.toEqual([]);
      await use.click();
      await expect.poll(() => seen(says)).toEqual([]);
    });
  }
}
