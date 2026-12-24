// Playwright: the top bar's computer picker keeps the computer's NAME longest. When the picker is short of room, its
// state word ("Running") gives way first and the state's dot stays; the name truncates last. The picker's room is
// set by capping its box (the fixture names are short and the bar gives way elsewhere first at every window width),
// in English and in Arabic, whose state word is longer, under every offered look (a look's type scale changes both).
import { expect, test, type Locator } from '@playwright/test';
import { hubUrl } from '@app/e2e';
import { BASE_LOOK, DEFAULT_LOOK, LOOKS } from './looks';

type Fit = { box: number; name: number; nameFull: number; word: number; wordFull: number; dot: number };

/** The picker's drawn widths: its box, the name and the state word (drawn and whole), and the state dot. */
const fit = (picker: Locator): Promise<Fit> =>
  picker.evaluate((t) => {
    const name = t.querySelector('[class*="computerName"]') as HTMLElement;
    const word = t.querySelector('[class*="stateText"]') as HTMLElement;
    const dot = word.parentElement?.querySelector('[class*="dot"]') as HTMLElement | null;
    return {
      box: (t as HTMLElement).getBoundingClientRect().width,
      name: name.clientWidth,
      nameFull: name.scrollWidth,
      word: word.clientWidth,
      wordFull: word.scrollWidth,
      dot: dot ? dot.getBoundingClientRect().width : 0,
    };
  });

/** Caps the picker's box at `px` (none: no cap). */
const cap = (picker: Locator, px: number | null) =>
  picker.evaluate((t, w) => {
    (t as HTMLElement).style.maxInlineSize = w === null ? '' : `${w}px`;
  }, px);

for (const look of LOOKS) for (const lang of ['en', 'ar'] as const) {
  test(`computer picker (${look}, ${lang}): the state word gives way before the name, the dot stays`, async ({ page }) => {
    // Wide first: the whole name and word, the box the caps below cut from.
    await page.setViewportSize({ width: 1920, height: 900 });
    // The look is stored before the first paint, as a chosen Style is (shell/prefs.ts: hub_look_v1).
    if (look !== DEFAULT_LOOK) await page.addInitScript((l) => localStorage.setItem('hub_look_v1', l), look);
    // The language is a query parameter of the page address (?lang=), not of the hash path.
    const url = new URL(hubUrl('/home'));
    url.searchParams.set('lang', lang);
    await page.goto(url.toString());
    await page.locator('#hub-main').waitFor();
    await expect(page.locator('html')).toHaveAttribute('lang', lang);
    // The look that is drawn: the base look sets no attribute, the default is there without a stored pick.
    expect(await page.evaluate(() => document.documentElement.getAttribute('data-hx-look'))).toBe(look === BASE_LOOK ? null : look);
    const picker = page.locator('[data-hub-switch="computer"]');
    await expect(picker).toBeVisible();
    // Control: with room, the name and the state word are whole and the dot is drawn.
    await expect.poll(async () => (await fit(picker)).word, { message: 'the state word is drawn' }).toBeGreaterThan(0);
    const whole = await fit(picker);
    expect(whole.name, 'the name is whole with room').toBe(whole.nameFull);
    expect(whole.word, 'the state word is whole with room').toBe(whole.wordFull);
    expect(whole.dot).toBeGreaterThan(0);
    // Short by less than the state word: the word gives way, the name stays whole.
    for (const short of [8, Math.round(whole.wordFull / 2), whole.wordFull - 2]) {
      await cap(picker, Math.floor(whole.box - short));
      const f = await fit(picker);
      expect(f.name, `short by ${short}px: the name stays whole (${JSON.stringify(f)})`).toBe(f.nameFull);
      expect(f.word, `short by ${short}px: the state word gives way`).toBeLessThan(f.wordFull);
      expect(f.dot, `short by ${short}px: the dot stays`).toBeGreaterThan(0);
    }
    // Shorter still: the name truncates only once the word is gone, and the dot stays.
    for (const short of [whole.wordFull + 8, whole.wordFull + Math.round(whole.nameFull / 2)]) {
      await cap(picker, Math.floor(whole.box - short));
      const f = await fit(picker);
      expect(f.word, `short by ${short}px: the state word is gone before the name is cut (${JSON.stringify(f)})`).toBe(0);
      expect(f.name, `short by ${short}px: the name keeps some room`).toBeGreaterThan(0);
      expect(f.dot, `short by ${short}px: the dot stays`).toBeGreaterThan(0);
    }
    await cap(picker, null);
    // A common laptop window, the bar's own room (no cap): the name is whole; the dot stays.
    await page.setViewportSize({ width: 1440, height: 900 });
    await expect.poll(async () => (await fit(picker)).box, { message: 'the picker fits the 1440 bar' }).toBeLessThan(whole.box + 1);
    const laptop = await fit(picker);
    expect(laptop.name, `1440: the name is whole (${JSON.stringify(laptop)})`).toBe(laptop.nameFull);
    expect(laptop.dot, '1440: the dot stays').toBeGreaterThan(0);
  });
}
