// Playwright: the short line of a failed read (ErrorState size="compact"). Its sentence is always said whole. On a phone the
// actions stand on their own line below it, "Try again" first, each as large as a finger; with a mouse on a wide window
// everything stays on one line. Boxes need a real browser, not jsdom.
import { expect, test, type Page } from '@playwright/test';
import { gotoHub } from '@app/e2e';
import strings from '../gallery/kit2.strings.en.json';

const SENTENCE = 'The variables of atlas could not be read.';

/** The gallery's error line with a longer sentence and a second action beside its own (a copy of it), `width` px wide: where
 *  the words and the boxes of its parts really stand. */
async function measure(page: Page, width: number) {
  await gotoHub(page, '/_kit?tab=feedback');
  const line = page.getByRole('alert').filter({ hasText: strings['compact.error'] });
  await line.scrollIntoViewIfNeeded();
  return line.evaluate((el, given) => {
    const retry = el.querySelector('button')!;
    const text = retry.parentElement!.querySelector<HTMLElement>(':scope > span')!;
    text.textContent = given.sentence;
    const details = retry.cloneNode(true) as HTMLElement;
    details.textContent = 'Details';
    retry.after(details);
    (el as HTMLElement).style.inlineSize = `${given.width}px`;
    const words = (part: Element) => {
      const range = document.createRange();
      range.selectNodeContents(part);
      return range.getBoundingClientRect();
    };
    const box = (part: Element) => part.getBoundingClientRect();
    const icon = box(retry.parentElement!.firstElementChild!), line = parseFloat(getComputedStyle(text).lineHeight);
    return {
      iconAtFirstLine: Math.abs((icon.top + icon.bottom) / 2 - (words(text).top + line / 2)) <= 4,
      cut: text.scrollWidth > text.clientWidth + 1 || text.scrollHeight > text.clientHeight + 1,
      lines: Math.round(words(text).height / parseFloat(getComputedStyle(text).lineHeight)),
      below: [retry, details].map((b) => box(b).top >= words(text).bottom - 1),
      order: box(retry).right <= box(details).left,
      finger: [retry, details].every((b) => box(b).width >= 44 && box(b).height >= 44),
      whole: [retry, details].every((b) => words(b).width <= box(b).width + 1),
      outside: [text, retry, details].some((part) => Math.max(words(part).right, box(part).right) > box(el).right + 1),
    };
  }, { sentence: SENTENCE, width });
}

test.describe('on a phone', () => {
  test.use({ viewport: { width: 360, height: 800 }, hasTouch: true, isMobile: true });

  test('the sentence is said whole and its actions stand on their own line below it', async ({ page }) => {
    expect(await measure(page, 240)).toEqual({ iconAtFirstLine: true, cut: false, lines: 2, below: [true, true], order: true, finger: true, whole: true, outside: false });
  });
});

test.describe('with a mouse on a wide window', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('it stays one line where there is room', async ({ page }) => {
    expect(await measure(page, 600)).toMatchObject({ cut: false, lines: 1, below: [false, false], order: true, outside: false });
  });

  test('in a narrow place the sentence wraps beside its actions, never cut', async ({ page }) => {
    const m = await measure(page, 300);
    expect(m).toMatchObject({ cut: false, below: [false, false], order: true, whole: true, outside: false });
    expect(m.lines).toBeGreaterThan(1);
  });
});
