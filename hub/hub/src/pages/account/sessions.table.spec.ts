// Sign-in sessions grow in the settings page. Both themes keep the current browser marked, the menu on each
// other active session, and every key count, address, country and end reason in view at widths from 390 to 1920.
import { type Page, expect, test } from '@playwright/test';
import { gotoHub, noSideScroll } from '@app/e2e';
import kitStrings from '@kit/strings.en.json';
import strings from './strings.en.json';

type Theme = 'light' | 'dark';
const SEC = '[data-section="sessions"]';
const ROWS = `${SEC} table tbody tr[data-row-id]`;

async function open(page: Page, width: number, theme: Theme) {
  await page.goto('about:blank');
  await page.setViewportSize({ width, height: 1000 });
  await gotoHub(page, '/account', { theme });
  // reason: the account page mounts late on a loaded host; the rows prove the sessions read landed
  await expect(page.locator(ROWS).first()).toBeVisible({ timeout: 30_000 });
}

/** The list expands in place and keeps the first six rows. */
async function showMore(page: Page) {
  const rows = page.locator(ROWS);
  await expect(rows).toHaveCount(6);
  const first = await rows.evaluateAll((items) => items.map((item) => item.getAttribute('data-row-id')));
  const more = page.locator(SEC).getByRole('button', { name: 'Show more' });
  await expect(more).toBeVisible();
  expect(await more.evaluate((button) => {
    const box = button.closest('[data-table-frame]')!.querySelector('[data-plan-width]')!;
    return button.getBoundingClientRect().top >= box.getBoundingClientRect().bottom - 1;
  })).toBe(true);
  await more.click();
  await expect(rows).toHaveCount(12);
  await expect(more).toHaveCount(0);
  expect(await rows.evaluateAll((items) => items.slice(0, 6).map((item) => item.getAttribute('data-row-id')))).toEqual(first);
}

/** A token as the page resolves it, in the form getComputedStyle gives for `prop`. */
const token = (page: Page, name: string, prop: 'color' | 'background-color' = 'color') =>
  page.evaluate(
    ([n, p]) => {
      const probe = document.createElement('i');
      probe.style.setProperty(p!, `var(${n})`);
      document.querySelector('#hub-main')!.append(probe);
      const cs = getComputedStyle(probe);
      const v = p === 'color' ? cs.color : cs.backgroundColor;
      probe.remove();
      return v;
    },
    [name, prop],
  );

const look = (page: Page) =>
  page.locator(`${SEC} [data-table-frame]`).evaluate(
    (frame, [thisWords, menuLabel]) => {
      const box = frame.querySelector<HTMLElement>('[data-plan-width]')!;
      const rows = [...frame.querySelectorAll<HTMLElement>('tbody tr[data-row-id]')];
      const marked = rows.filter((r) => r.dataset.mark !== undefined);
      const mark = marked[0];
      const first = mark?.querySelector('td');
      const pill = mark ? [...mark.querySelectorAll<HTMLElement>('span')].find((x) => x.textContent?.trim() === thisWords && x.className.includes('pill')) : undefined;
      const plain = rows.find((r) => r !== mark)?.querySelector('td');
      const rowMenus = rows.filter((r) => r.querySelector(`button[aria-label="${menuLabel}"]`)).length;
      const danglingDot = rows.some((r) => /·\s*[\u{1F1E6}-\u{1F1FF}]{2}/u.test(r.textContent ?? ''));
      return {
        boxMax: getComputedStyle(box).maxHeight,
        boxH: box.clientHeight,
        heights: rows.map((r) => r.offsetHeight),
        scrolls: box.scrollHeight > box.clientHeight + 1,
        rows: rows.length,
        marks: marked.map((r) => r.dataset.mark),
        markShadow: first ? getComputedStyle(first).boxShadow : '',
        markWash: first ? getComputedStyle(first).backgroundColor : '',
        plainWash: plain ? getComputedStyle(plain).backgroundColor : '',
        pillText: pill?.textContent?.trim() ?? '',
        pillCase: pill ? getComputedStyle(pill).textTransform : '',
        rowMenus,
        danglingDot,
      };
    },
    [strings['s.this'], kitStrings['table.rowActions']],
  );

/** Text the section cuts: an element with its own text whose box clips it (overflow not visible and content wider or
 * taller than the box). The kit's screen-reader-only text (absolute, clipped to nothing) is skipped. */
const cutText = (page: Page) =>
  page.locator(SEC).evaluate((sec) => {
    const out: string[] = [];
    for (const el of sec.querySelectorAll<HTMLElement>('*')) {
      const own = [...el.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.textContent?.trim());
      if (!own) continue;
      const cs = getComputedStyle(el);
      if (cs.position === 'absolute' && el.clientWidth <= 1) continue;
      if (el.getClientRects().length === 0) continue;
      const x = cs.overflowX !== 'visible' && el.scrollWidth > el.clientWidth + 1;
      const y = cs.overflowY !== 'visible' && el.scrollHeight > el.clientHeight + 1 && !el.matches('[data-plan-width]');
      if (x || y) out.push(`${el.tagName.toLowerCase()} "${el.textContent!.trim().slice(0, 40)}" ${el.scrollWidth}x${el.scrollHeight}>${el.clientWidth}x${el.clientHeight}`);
    }
    return out;
  });

for (const theme of ['light', 'dark'] as const) {
  for (const width of [1350, 390]) {
    test(`sessions row list at ${width}, ${theme}: expands, marked, clean meta`, async ({ page }) => {
      await open(page, width, theme);
      const initial = await look(page);
      expect(initial.boxMax).toBe('none');
      expect(initial.scrolls).toBe(false);
      expect(initial.rowMenus).toBe(5);
      if (width === 1350) expect(new Set(initial.heights).size).toBe(1);
      await showMore(page);
      const l = await look(page);
      expect(l.boxMax).toBe('none');
      expect(l.boxH).toBeGreaterThan(initial.boxH);
      expect(l.rows).toBe(12);
      expect(l.scrolls).toBe(false);
      expect(l.marks).toEqual(['acc']);
      const bar = await token(page, '--dt-mark-bar-acc');
      expect(l.markShadow).toContain(bar);
      expect(l.markShadow).toContain('3px 0px 0px 0px inset');
      expect(l.markWash).toBe(await token(page, '--dt-mark-wash-acc', 'background-color'));
      expect(l.markWash).not.toBe(l.plainWash);
      // "This browser" sits in a body-font status pill, not an all-caps mono tag.
      expect(l.pillText).toBe(strings['s.this']);
      expect(l.pillCase).not.toBe('uppercase');
      // Every other row has a frameless ⋯ menu; no dangling dot before any flag.
      expect(l.rowMenus).toBe(11);
      expect(l.danglingDot).toBe(false);
      // Every row is reachable by keyboard: the last row comes into the frame.
      await page.locator(ROWS).first().focus(); // reason: End starts at the first session and must focus the last
      await page.keyboard.press('End');
      const last = page.locator(ROWS).last();
      await expect(last).toBeFocused();
      const inFrame = await last.evaluate((tr) => {
        const box = tr.closest('[data-plan-width]')!.getBoundingClientRect();
        const r = tr.getBoundingClientRect();
        return r.top >= box.top - 1 && r.bottom <= box.bottom + 1;
      });
      expect(inFrame, 'the last row fits the expanded frame').toBe(true);
      await expect(last).toBeInViewport();
      await noSideScroll(page);
      expect(await cutText(page), 'cut text in Sign-in sessions').toEqual([]);
    });
  }
}

/** Each row's own text, in list order. */
const rowTexts = (page: Page) => page.locator(ROWS).evaluateAll((rows) => rows.map((r) => (r as HTMLElement).innerText));
// The fixture's active sessions with API keys (fixtures.ts DEVICES and `odd`): 2, 14, 1, 2, 3 and 1.
const KEYS = ['1 API key', '1 API key', '14 API keys', '2 API keys', '2 API keys', '3 API keys'];
// The fixture's ended sessions, one per reason.
const REASONS = ['user_revoked', 'expired', 'password_changed', 'others_revoked', 'two_factor_changed', 'session_cap'] as const;

for (const width of [390, 600, 720, 760, 880, 960, 1040, 1080, 1350, 1920]) {
  test(`sessions at ${width}: every row says its API keys, every ended row why it ended, nothing cut`, async ({ page }) => {
    await open(page, width, 'light');
    await showMore(page);
    const active = await rowTexts(page);
    expect(active).toHaveLength(12);
    const keys = active.flatMap((t) => t.match(/\b\d+ API keys?\b/g) ?? []).sort();
    expect(keys, 'API keys shown on every row that made some').toEqual(KEYS);
    const activeCut = await cutText(page);
    await noSideScroll(page);
    await page.locator(SEC).getByRole('radio', { name: strings['s.ended'] }).click();
    await expect(page.locator(ROWS)).toHaveCount(6, { timeout: 15_000 });
    const ended = await rowTexts(page);
    for (const r of REASONS) expect(ended.filter((t) => t.includes(strings[`s.r.${r}`])), `the row that ended with ${r}`).toHaveLength(1);
    await noSideScroll(page);
    expect(activeCut, `cut text at ${width}`).toEqual([]);
    expect(await cutText(page), `cut text in the ended list at ${width}`).toEqual([]);
  });
}
