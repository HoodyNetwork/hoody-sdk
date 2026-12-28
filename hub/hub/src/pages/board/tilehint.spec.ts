// Playwright: while a program has the keys, its tile's head says how to get out. Those words are never cut, in any language,
// on a phone by touch and in a head too short for the whole sentence with a mouse. Boxes need a real browser, not jsdom.
import { expect, test, type Page } from '@playwright/test';
import { gotoHub } from '@app/e2e';
import ar from './strings.ar.json';
import de from './strings.de.json';
import en from './strings.en.json';
import es from './strings.es.json';
import fr from './strings.fr.json';
import id from './strings.id.json';
import it from './strings.it.json';
import ja from './strings.ja.json';
import ko from './strings.ko.json';
import pt from './strings.pt-BR.json';
import tr from './strings.tr.json';
import zh from './strings.zh-Hans.json';

const NOTES = '/board?add=notes-1&cid=c0a7150000000000000000a1&open=node&user=u0000000000000000000000a1&node=n0000000000000000000000b2';
const LANGS = { ar, de, en, es, fr, id, it, ja, ko, 'pt-BR': pt, tr, 'zh-Hans': zh };

/** Puts `text` in place of the words that say how to leave (`now`), and answers whether every line of it lies inside the
 *  hint, the head and before the head's buttons. */
async function whole(page: Page, now: string, text: string) {
  return page.evaluate(([now, text]) => {
    const leave = [...document.querySelectorAll<HTMLElement>('[data-hub-keys=frame] > :first-child span')].find((e) => e.children.length === 0 && (e.dataset.was ?? e.textContent) === now);
    if (!leave) return 'no hint';
    leave.dataset.was = now;
    leave.textContent = text;
    const hint = leave.parentElement!.getBoundingClientRect();
    const head = leave.closest('[data-hub-keys=frame]')!.firstElementChild!.getBoundingClientRect();
    const range = document.createRange();
    range.selectNodeContents(leave);
    const out = [...range.getClientRects()].filter((r) => r.left < hint.left - 1 || r.right > hint.right + 1 || r.top < Math.max(hint.top, head.top) - 1 || r.bottom > Math.min(hint.bottom, head.bottom) + 1);
    if (out.length > 0) return `cut: ${JSON.stringify(out[0])} in ${JSON.stringify(hint)}`;
    // The head's buttons, its last child, stand beside the words and inside the head.
    const buttons = leave.closest('[data-hub-keys=frame]')!.firstElementChild!.lastElementChild!.getBoundingClientRect();
    const over = Math.max(hint.right - buttons.left, buttons.right - head.right);
    return over <= 1 ? 'whole' : `the buttons lack ${over.toFixed(1)} px`;
  }, [now, text] as const);
}

test.describe('by touch on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test('"Tap outside to leave" is whole in every language', async ({ page }) => {
    await gotoHub(page, NOTES);
    await expect(page.getByText(en['tile.hintTouch'])).toBeVisible({ timeout: 60_000 });
    for (const [lang, words] of Object.entries(LANGS)) expect(await whole(page, en['tile.hintTouch'], words['tile.hintTouch']), lang).toBe('whole');
  });
});

test.describe('with a mouse', () => {
  test('a head too short for the sentence keeps the way out whole in every language', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await gotoHub(page, NOTES);
    const leave = page.getByText(en['tile.leaveTab']);
    await expect(leave).toBeVisible({ timeout: 60_000 });
    await expect(page.getByText(en['tile.keysGo'])).toBeInViewport({ ratio: 1 });
    // The narrowest tile that still shows a hint: among others 480 px (BoardView NARROW_TILE), alone on the Board in the
    // middle of Home 445 px. Either sentence can stand there (a program that passes Ctrl+Alt+B on, and one that does not).
    const cut: string[] = [];
    for (const width of [480, 445]) {
      await page.locator('[data-hub-keys=frame]').evaluate((e: HTMLElement, w) => { e.style.width = `${w}px`; e.style.right = 'auto'; }, width);
      for (const [lang, words] of Object.entries(LANGS)) {
        for (const key of ['tile.leaveTab', 'tile.leaveKeys'] as const) {
          const is = await whole(page, en['tile.leaveTab'], words[key]);
          if (is !== 'whole') cut.push(`${width} px, ${lang}, ${key}: ${is}`);
        }
      }
    }
    expect(cut).toEqual([]);
  });
});
