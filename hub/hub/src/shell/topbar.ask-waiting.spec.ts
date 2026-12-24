// Playwright: the top bar's AI button says the AI's words and, while a conversation waits for the person, "waiting for
// you" after them (TopBar.tsx `.waiting`, shown from a 1150 px bar). They are two words, set apart by the waiting
// word's start margin. In Arabic, whose letters join, the AI words' last letter must keep its word-final form. It must
// never take the joining form that reaches on into "بانتظارك".
//
// Found on live at 1440 in Arabic, on some loads only: "الاصطناعي" drawn with a joining final yeh, its stroke running
// into the waiting word across the gap. Nothing in the text stopped the joining (the two are adjacent letters), so a
// load that shaped both at once joined them. A load that had shaped the AI words alone first (the waiting word not yet
// drawn) kept the old, unjoined shape. Four fresh loads of the unfixed bar drew it joined twice.
//
// So each case reads the button as drawn, on fresh loads. It also lays a copy of the button's words out beside the bar,
// shaped afresh with the waiting word in place, which is the load that joins every time. Each is measured against the
// AI words set alone in the label's own font. A joined last letter is narrower than its word-final form (7.8 px at 1440
// in the Hoody look), so the words' advance shows it. Each case also checks the two pieces as a person sees them:
// drawn (not hidden or transparent), hit where their text is drawn, inside the button both ways, on one line, whole;
// and the button's whole name for assistive tech.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { hubUrl } from '@app/e2e';
import { BASE_LOOK, DEFAULT_LOOK, LOOKS } from './looks';
import ar from './strings.ar.json';
import en from './strings.en.json';

const WORDS = { ar, en } as const;
type Lang = keyof typeof WORDS;
/** What may end the AI words before the waiting word: nothing (today: the waiting word's own box ends the joining), or
 *  one space or zero width non-joiner, should a later fix use one. */
const SEPARATORS = ['', ' ', '‌'];

async function openIn(page: Page, lang: Lang, look: string) {
  // The look is stored before the first paint, as a chosen Style is (shell/prefs.ts: hub_look_v1).
  if (look !== DEFAULT_LOOK) await page.addInitScript((l) => localStorage.setItem('hub_look_v1', l), look);
  // ?lang= on the address chooses the language for this load (app/lang-start.ts). A translation that misses the boot's
  // wait (app/lang-boot.ts, a cold dev server under load) draws English by design; the next load tries again, up to
  // three, after giving the late chunk up to 10 s to arrive. A retry reloads: a goto to the same address only moves its
  // hash.
  for (let load = 0; load < 3; load++) {
    if (load === 0) await page.goto(hubUrl('/home').replace('/?', `/?lang=${lang}&`));
    else {
      await page.waitForLoadState('networkidle', { timeout: 10_000 }).catch(() => undefined);
      await page.reload();
    }
    await page.locator('#hub-main').waitFor();
    if ((await page.evaluate(() => document.documentElement.lang)) === lang) break;
  }
  await expect(page.locator('html')).toHaveAttribute('lang', lang);
  // The look that is drawn: the base look sets no attribute, the default is there without a stored pick.
  expect(await page.evaluate(() => document.documentElement.getAttribute('data-hx-look'))).toBe(look === BASE_LOOK ? null : look);
}

type Read = {
  /** The label's text before the waiting word (the AI words, however many text nodes hold them), the waiting word's
   *  text, and the label's whole text. */
  aiText: string;
  waitingText: string;
  labelText: string;
  /** The AI words' advance as drawn in the button (their letters: a trailing separator is not counted, here or in the
   *  two copies). */
  drawn: number;
  /** The same, in a copy of the button's label laid out afresh beside it (the waiting word in place). */
  fresh: number;
  /** The AI words alone, in the label's own font. */
  alone: number;
  /** The drawn gap between the AI words and the waiting word, and the waiting word's start margin. */
  gap: number;
  margin: number;
  /** The label and the waiting word drawn: a box both ways, not hidden, not transparent (checkVisibility with opacity
   *  and CSS visibility, which reads the ancestors too). */
  shown: { label: boolean; waiting: boolean };
  /** Each piece's text inside the button's box, both ways. */
  inButton: boolean;
  /** The two pieces on one line: their drawn heights meet. */
  oneLine: boolean;
  /** No overflow either way, exactly: the label, and the waiting word (an inline one has no box of its own to read). */
  labelWhole: boolean;
  waitingWhole: boolean;
  /** Hit where each piece's text is drawn (five points across each line, five down: 12%, 30%, half, 70%, 88%): the topmost element
   *  is the label for the AI words and the waiting word for it, so no clip or cover takes a point; and each element
   *  holding the piece's text drawn and not transparent. '' or what failed. (A cover with pointer-events none is not
   *  seen: hit testing skips it.) */
  hitWords: string;
  hitWaiting: string;
};

/** The button's words, measured. Everything is read from the button as drawn first; then its two copies are added to the
 *  button out of flow and hidden, measured and removed (each in a finally). */
const read = (button: Locator): Promise<Read> =>
  button.evaluate((b) => {
    const label = b.querySelector<HTMLElement>('[data-btn-label]')!;
    const waiting = label.querySelector<HTMLElement>(':scope > span')!;
    const upTo = (l: HTMLElement, w: Element) => {
      const r = document.createRange();
      r.setStart(l, 0);
      r.setEndBefore(w);
      return r;
    };
    // The AI words' own letters: the run before the waiting word without the one separator a fix may end it with (a
    // space or a zero width non-joiner). A space is measured mid-line in the button, but a lone copy's line ends there
    // and drops it, so the advances compare the letters only. The range ends inside whichever text node holds the last
    // letter (the words may be split over several).
    const letters = (l: HTMLElement, w: Element) => {
      const run = upTo(l, w);
      let keep = run.toString().replace(/[ ‌]$/, '').length;
      const r = document.createRange();
      r.setStart(l, 0);
      const walk = document.createTreeWalker(l, NodeFilter.SHOW_TEXT);
      for (let n = walk.nextNode(); n && !w.contains(n); n = walk.nextNode()) {
        const len = n.textContent?.length ?? 0;
        if (keep <= len) {
          r.setEnd(n, keep);
          return r;
        }
        keep -= len;
      }
      return run;
    };
    const all = (e: Node) => {
      const r = document.createRange();
      r.selectNodeContents(e);
      return r;
    };
    const shown = (e: Element) => {
      const r = e.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && e.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true });
    };
    const alpha = (c: string) => {
      const m = /rgba?\(([^)]*)\)/.exec(c);
      const p = m ? m[1]!.split(/[\s,/]+/).filter(Boolean) : [];
      return p.length > 3 ? parseFloat(p[3]!) : 1;
    };
    // Hit at points across each line of the range's text (1 px in from each end, a quarter, the middle and three
    // quarters across; 12%, 30%, half, 70% and 88% down, so a clip of a line's top or bottom part takes one). Then every element
    // holding a piece of that text is drawn and inked: a hidden or transparent child lets a point fall through to its
    // parent, which `ok` may accept.
    const hit = (range: Range, ok: (top: Element) => boolean) => {
      const lines = [...range.getClientRects()].filter((q) => q.width > 0 && q.height > 0);
      if (!lines.length) return 'no text drawn';
      for (const q of lines)
        for (const x of [q.left + 1, q.left + q.width * 0.25, (q.left + q.right) / 2, q.left + q.width * 0.75, q.right - 1])
          for (const y of [0.12, 0.3, 0.5, 0.7, 0.88].map((f) => q.top + q.height * f)) {
            const top = document.elementFromPoint(x, y);
            if (!top || !ok(top)) return `at ${Math.round(x)},${Math.round(y)}: ${top ? `${top.tagName}.${top.getAttribute('class')}` : 'outside the window'}`;
          }
      const root = range.commonAncestorContainer;
      const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      for (let n = walk.nextNode(); n; n = walk.nextNode()) {
        const h = n.parentElement;
        if (!h || !(n.textContent ?? '').trim() || !range.intersectsNode(n)) continue;
        const cs = getComputedStyle(h);
        if (!h.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return `${h.tagName}.${h.getAttribute('class')}: its text hidden`;
        if (alpha(cs.color) === 0 || alpha(cs.webkitTextFillColor) === 0) return `${h.tagName}.${h.getAttribute('class')}: its text transparent`;
      }
      return '';
    };
    // Not a letter cut at the top or the bottom. A label trimmed to its capitals (--label-box) is lower than its line on
    // purpose, so there the ink of its own text is held against the room it cuts at: capitals plus the padding.
    const tall = (e: HTMLElement) => {
      const cs = getComputedStyle(e);
      if (!cs.getPropertyValue('text-box-trim').startsWith('trim')) return e.scrollHeight <= e.clientHeight;
      const cx = document.createElement('canvas').getContext('2d')!;
      cx.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
      const ink = cx.measureText(e.textContent ?? '');
      const below = parseFloat(cs.paddingBottom);
      return ink.actualBoundingBoxDescent <= below + 0.5 && ink.actualBoundingBoxAscent <= e.clientHeight - below + 0.5;
    };
    const words = upTo(label, waiting);
    const said = all(waiting);
    const [w, k, box] = [words.getBoundingClientRect(), said.getBoundingClientRect(), b.getBoundingClientRect()];
    const rtl = getComputedStyle(label).direction === 'rtl';
    const inside = (r: DOMRect) => r.left >= box.left - 0.5 && r.right <= box.right + 0.5 && r.top >= box.top - 0.5 && r.bottom <= box.bottom + 0.5;
    const out: Read = {
      aiText: words.toString(),
      waitingText: waiting.textContent ?? '',
      labelText: label.textContent ?? '',
      drawn: letters(label, waiting).getBoundingClientRect().width,
      fresh: 0,
      alone: 0,
      gap: rtl ? w.left - k.right : k.left - w.right,
      margin: parseFloat(getComputedStyle(waiting).marginInlineStart),
      shown: { label: shown(label), waiting: shown(waiting) },
      inButton: inside(w) && inside(k),
      oneLine: Math.min(w.bottom, k.bottom) - Math.max(w.top, k.top) > 0,
      labelWhole: label.scrollWidth <= label.clientWidth && tall(label),
      waitingWhole: waiting.scrollWidth <= waiting.clientWidth && waiting.scrollHeight <= waiting.clientHeight,
      hitWords: hit(words, (top) => label.contains(top) && !waiting.contains(top)),
      hitWaiting: hit(said, (top) => waiting.contains(top)),
    };
    const aside = (el: HTMLElement) => {
      el.style.position = 'absolute';
      el.style.insetBlockStart = '0';
      el.style.insetInlineStart = '0';
      el.style.visibility = 'hidden';
      el.style.whiteSpace = 'nowrap';
      el.setAttribute('aria-hidden', 'true');
      b.append(el);
      return el;
    };
    const copy = aside(label.cloneNode(true) as HTMLElement);
    try {
      out.fresh = letters(copy, copy.querySelector(':scope > span')!).getBoundingClientRect().width;
    } finally {
      copy.remove();
    }
    const lone = aside(label.cloneNode(false) as HTMLElement);
    try {
      lone.textContent = out.aiText.replace(/[ ‌]$/, '');
      out.alone = all(lone).getBoundingClientRect().width;
    } finally {
      lone.remove();
    }
    return out;
  });

async function check(page: Page, lang: Lang, what: string) {
  const t = WORDS[lang];
  // The AI button: the worded one above 1024 (Control/Meta+J); the waiting word is its label's second piece.
  const button = page.locator('header button[aria-keyshortcuts$="+J"]');
  await expect(button).toHaveCount(1);
  await expect(button.locator('[data-btn-label] > span')).toHaveText(t['nav.waiting']);
  // Its name for assistive tech is the whole name (the drawn waiting word is aria-hidden; the name says it). The
  // fixture has a conversation waiting and none running (shell/askName.ts: no count), so the name is exactly this.
  await expect(button).toHaveAccessibleName(t['top.askWaiting']);
  await expect(button).toHaveAttribute('aria-label', t['top.askWaiting']);
  await page.evaluate(() => document.fonts.ready);
  // Read once the drawing has settled: two reads 300 ms apart agree.
  let r = await read(button);
  await expect
    .poll(async () => {
      const prev = r;
      await page.waitForTimeout(300);
      r = await read(button);
      return JSON.stringify(r) === JSON.stringify(prev);
    }, { message: `${what}: the button's words settle`, timeout: 20_000 })
    .toBe(true);
  // The two pieces: all the text before the waiting word is the AI words (the one separator a fix may put between them,
  // a space or a zero width non-joiner, allowed at their end, nothing else), the waiting word its own words, and the
  // label nothing more.
  expect(SEPARATORS.map((sep) => `${t['top.ask']}${sep}`), `${what}: the AI words, whole, before the waiting word`).toContain(r.aiText);
  expect(r.waitingText, `${what}: the waiting word`).toBe(t['nav.waiting']);
  expect(r.labelText, `${what}: the label holds the two pieces and nothing more`).toBe(`${r.aiText}${r.waitingText}`);
  expect(r.shown, `${what}: the label and the waiting word drawn at 1440 (a box, not hidden, not transparent)`).toEqual({ label: true, waiting: true });
  expect([r.hitWords, r.hitWaiting], `${what}: each piece hit where its text is drawn`).toEqual(['', '']);
  expect(r.oneLine, `${what}: the two pieces on one line`).toBe(true);
  expect(r.alone, `${what}: the AI words alone are drawn`).toBeGreaterThan(0);
  expect(Math.abs(r.drawn - r.alone), `${what}: the AI words end their word as drawn (${JSON.stringify(r)})`).toBeLessThanOrEqual(0.5);
  expect(Math.abs(r.fresh - r.alone), `${what}: laid out afresh, the AI words still end their word (${JSON.stringify(r)})`).toBeLessThanOrEqual(0.5);
  expect(r.gap, `${what}: the waiting word keeps its whole start margin from the AI words (${JSON.stringify(r)})`).toBeGreaterThanOrEqual(r.margin - 0.5);
  expect(r.margin, `${what}: the margin is there`).toBeGreaterThan(0);
  expect([r.inButton, r.waitingWhole, r.labelWhole], `${what}: both inside the button both ways, whole, the label not cut`).toEqual([true, true, true]);
}

test.describe('the AI button and its waiting word at 1440', () => {
  test.use({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });

  test('Arabic, default look: the AI words never join on into the waiting word, on three fresh loads', async ({ page }) => {
    test.setTimeout(test.info().timeout * 3);
    await openIn(page, 'ar', DEFAULT_LOOK);
    for (let load = 0; load < 3; load++) {
      if (load > 0) {
        // A fresh load; one that misses the translation's boot wait (drawn in English, by design) is loaded again, as
        // openIn does, up to three times.
        for (let k = 0; k < 3; k++) {
          if (k > 0) await page.waitForLoadState('networkidle', { timeout: 10_000 }).catch(() => undefined);
          await page.reload();
          await page.locator('#hub-main').waitFor();
          if ((await page.evaluate(() => document.documentElement.lang)) === 'ar') break;
        }
        await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
      }
      await check(page, 'ar', `ar load ${load}`);
    }
  });

  for (const look of LOOKS.filter((l) => l !== DEFAULT_LOOK)) {
    test(`Arabic, ${look}: the AI words never join on into the waiting word`, async ({ page }) => {
      await openIn(page, 'ar', look);
      await check(page, 'ar', `ar ${look}`);
    });
  }

  test('English, default look: the same words, gap and box', async ({ page }) => {
    await openIn(page, 'en', DEFAULT_LOOK);
    await check(page, 'en', 'en');
  });
});
