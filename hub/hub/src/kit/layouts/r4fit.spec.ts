// Playwright on the real layout:
// - Connect's program links (pages/computers/parts/Connect.tsx: TabA press rows) show every program's name whole on
//   phones, and no row overflows; at list widths from a phone's to a wide panel's the rows keep that, the actions beside
//   the name or on a line of their own under it, never over it, with 44px row actions on a touch screen. A program
//   address grants access, so a row draws it masked, on the line under the name, where it is cut first;
// - the Projects note outside the realm has breathing room above the table (TablePage notice slot);
// - Notifications' "Mark all read" outcome wraps inside the header instead of running past it;
// - AI Spending's credit note has its own line under the period and Add AI credit, never between them;
// - gallery grids never ask for more width than a phone has.
import fs from 'node:fs';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { gotoHub, hubUrl, noSideScroll } from '@app/e2e';
import computers from '../../pages/computers/strings.en.json';

/** A program's name as a row shows it: there, whole (no ellipsis), with its masked address under it (that one may be cut). */
const WHOLE = { named: true, address: true, cut: false };

// Arabic: the rows run right to left, and the program names are longer than the English ones.
for (const [width, lang] of [[360, 'en'], [390, 'en'], [390, 'ar']] as const) {
  test(`Connect: every program name is whole at ${width}${lang === 'en' ? '' : ` (${lang})`}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    if (lang === 'en') await gotoHub(page, '/computers?sel=atlas.00a1&tab=connect');
    else {
      // ?lang= on the address chooses the language for this load: the fixtures Hub keeps it in the address
      // (vite.config.mts drops the served page's fouc.js block) and app/lang-start.ts reads it at boot. A translation
      // that misses the boot's wait (app/lang-boot.ts WAIT_MS: a cold dev server under load) draws the page in English
      // by design and the next load tries again: up to three loads (three times the test's time), then the language is
      // asserted. A goto to the address the page is already on only moves to its hash (no new boot), so a retry
      // reloads; first it gives the late translation up to 10 s to finish arriving (the network at rest; a best effort,
      // the assertion below is the check).
      test.setTimeout(test.info().timeout * 3);
      for (let load = 0; load < 3; load++) {
        if (load === 0) await page.goto(hubUrl('/computers?sel=atlas.00a1&tab=connect').replace('/?', `/?lang=${lang}&`));
        else {
          await page.waitForLoadState('networkidle', { timeout: 10_000 }).catch(() => undefined);
          await page.reload();
        }
        await page.locator('#hub-main').waitFor();
        if ((await page.evaluate(() => document.documentElement.lang)) === lang) break;
      }
      await expect(page.locator('html')).toHaveAttribute('lang', lang);
      await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    }
    const list = page.locator('section#connect-links ul');
    await list.locator('li').first().waitFor();
    const rows = await list.evaluate((ul) =>
      [...ul.querySelectorAll<HTMLElement>(':scope > li')].map((li) => {
        // Cut: the name is not drawn (an empty box), its own ellipsis box (itself or the nearest one in its row hiding
        // its overflow) holds more than it shows, or a box between it and the nearest scroller
        // that clips an axis (hidden or clip) does not hold it on that axis. A scroller and the boxes past it only clip
        // what is scrolled away, so they are not asked. Past the row only the name's place counts: a card's edge line
        // (kit/layouts/CardEdge) lies on its border, so the card holds a pixel more than it shows, whatever the name does.
        const cutBy = (el: HTMLElement): boolean => {
          const a = el.getBoundingClientRect();
          if (a.width < 1 || a.height < 1) return true;
          let ellipsis = false;
          for (let box: HTMLElement | null = el; box; box = box.parentElement) {
            const cs = getComputedStyle(box);
            const x = /hidden|clip/.test(cs.overflowX);
            const y = /hidden|clip/.test(cs.overflowY);
            if (!x && !y) {
              if (/auto|scroll/.test(`${cs.overflowX} ${cs.overflowY}`)) break;
              continue;
            }
            if (!ellipsis && li.contains(box)) {
              ellipsis = true;
              if (box.scrollWidth > box.clientWidth) return true;
            }
            // Overflow clips at the padding edge: the box less its borders (and scrollbar).
            const o = box.getBoundingClientRect();
            const left = o.left + box.clientLeft;
            const top = o.top + box.clientTop;
            if (x && (a.left < left - 0.5 || a.right > left + box.clientWidth + 0.5)) return true;
            if (y && (a.top < top - 0.5 || a.bottom > top + box.clientHeight + 0.5)) return true;
            if (/auto|scroll/.test(`${cs.overflowX} ${cs.overflowY}`)) break;
          }
          return false;
        };
        const name = li.querySelector<HTMLElement>('strong');
        const r = li.getBoundingClientRect();
        const buttons = [...li.querySelectorAll<HTMLElement>('button:not([tabindex="-1"])')].map((b) => b.getBoundingClientRect());
        return {
          name: name ? { named: (name.textContent ?? '') !== '', address: (li.textContent ?? '').includes('https://'), cut: cutBy(name) } : null,
          overflow: li.scrollWidth - li.clientWidth,
          outside: buttons.filter((b) => b.right > r.right + 1 || b.left < r.left - 1).length,
        };
      }),
    );
    // Every program with a page (computers/links.ts KIT_PROGRAMS less Workspaces), in either language.
    expect(rows.length).toBe(10);
    for (const row of rows) {
      expect(row.name, JSON.stringify(rows)).toEqual(WHOLE);
      expect(row.overflow, JSON.stringify(rows)).toBeLessThanOrEqual(1);
      expect(row.outside, JSON.stringify(rows)).toBe(0);
    }
    await noSideScroll(page);
  });
}

// Connect's rows are flex rows (pages/computers/parts/TabA.module.css .row): the lead (mark, name, "New tab") and the actions share a line while the lead fits beside them whole, and the actions take a line of their own
// under the lead when it does not. On a touch screen each row action is a 44px target, so the rows are checked at list
// widths from a small phone's to a wide panel's, with both pointers.
const LINKS = 'section#connect-links ul';

/** Steps the viewport until the address list's content box is exactly `target` px wide (the side layout is not linear). */
async function listAt(page: Page, target: number): Promise<void> {
  let vw = target + 32;
  for (let i = 0; i < 8; i++) {
    await page.setViewportSize({ width: vw, height: 900 });
    const w = await page.locator(LINKS).evaluate((ul) => ul.clientWidth);
    if (w === target) return;
    vw += target - w;
  }
  throw new Error(`the address list never measured ${target}px`);
}

// A 360 and a 390 phone's list, wider lists, and a tab wide enough for two rows across (760; TabA.module.css
// `.rows[data-across='2']`, a running computer's links). Two actions a row fit beside the lead on every one of them.
const WIDTHS = [328, 358, 420, 640, 760];
/** The widths at which every row in the fixtures keeps its actions beside its lead. */
const ALL_BESIDE = new Set([328, 358, 420, 640]);
for (const coarse of [true, false]) {
  test.describe(coarse ? 'Connect rows on a touch screen' : 'Connect rows with a mouse', () => {
    test.use(coarse ? { hasTouch: true, isMobile: true } : {});
    for (const width of WIDTHS) {
      test(`Connect: at a ${width}px list every program name is whole and the row actions fit`, async ({ page }) => {
        await page.setViewportSize({ width: width + 32, height: 900 });
        await gotoHub(page, '/computers?sel=atlas.00a1&tab=connect');
        await page.locator(`${LINKS} li`).first().waitFor();
        await listAt(page, width);
        expect(await page.evaluate(() => matchMedia('(pointer: coarse)').matches)).toBe(coarse);
        const rows = await page.locator(LINKS).evaluate((ul) =>
          [...ul.querySelectorAll<HTMLElement>(':scope > li')].map((li) => {
            // Cut: as at the phone widths above.
            const cutBy = (el: HTMLElement): boolean => {
              const a = el.getBoundingClientRect();
              if (a.width < 1 || a.height < 1) return true;
              let ellipsis = false;
              for (let box: HTMLElement | null = el; box; box = box.parentElement) {
                const cs = getComputedStyle(box);
                const x = /hidden|clip/.test(cs.overflowX);
                const y = /hidden|clip/.test(cs.overflowY);
                if (!x && !y) {
                  if (/auto|scroll/.test(`${cs.overflowX} ${cs.overflowY}`)) break;
                  continue;
                }
                if (!ellipsis && li.contains(box)) {
                  ellipsis = true;
                  if (box.scrollWidth > box.clientWidth) return true;
                }
                // Overflow clips at the padding edge: the box less its borders (and scrollbar).
                const o = box.getBoundingClientRect();
                const left = o.left + box.clientLeft;
                const top = o.top + box.clientTop;
                if (x && (a.left < left - 0.5 || a.right > left + box.clientWidth + 0.5)) return true;
                if (y && (a.top < top - 0.5 || a.bottom > top + box.clientHeight + 0.5)) return true;
                if (/auto|scroll/.test(`${cs.overflowX} ${cs.overflowY}`)) break;
              }
              return false;
            };
            const r = li.getBoundingClientRect();
            const name = li.querySelector<HTMLElement>('strong');
            const bs = [...li.querySelectorAll<HTMLElement>('button:not([tabindex="-1"])')].map((b) => b.getBoundingClientRect());
            const overlaps = bs.filter((b, i) => bs.some((c, j) => j > i && b.left < c.right - 0.5 && c.left < b.right - 0.5 && b.top < c.bottom - 0.5 && c.top < b.bottom - 0.5)).length;
            // Where the actions sit against the lead (the row's first box: mark, name, "New tab").
            const lead = (li.firstElementChild as HTMLElement).getBoundingClientRect();
            const group = li.querySelector<HTMLElement>(':scope > [role="group"]')?.getBoundingClientRect();
            const place = !group
              ? 'none'
              : group.top >= lead.bottom - 0.5
                ? 'below'
                : group.left >= lead.right - 0.5 || group.right <= lead.left + 0.5
                  ? 'beside'
                  : 'over';
            return {
              place,
              left: Math.round(r.left),
              name: name ? { named: (name.textContent ?? '') !== '', address: (li.textContent ?? '').includes('https://'), cut: cutBy(name) } : null,
              overflow: li.scrollWidth - li.clientWidth,
              outside: bs.filter((b) => b.right > r.right + 1 || b.left < r.left - 1 || b.bottom > r.bottom + 1 || b.top < r.top - 1).length,
              // The row's actions: its buttons but the lead itself (the button that opens the program).
              buttons: bs.length - (name?.closest('button') ? 1 : 0),
              small: bs.filter((b) => b.width < 44 - 0.5 || b.height < 44 - 0.5).length,
              overlaps,
            };
          }),
        );
        const why = JSON.stringify(rows);
        expect(rows.length, why).toBeGreaterThan(0);
        // The programs with a page (computers/links.ts KIT_PROGRAMS, less Workspaces: parts/Connect.tsx OPEN): Terminal,
        // Desktop, Files, Browser, Code, Notes, SQLite, Pipe, Cron and Notifications, each with Copy and its menu (QR
        // code, Put on Board, Mount); the lead, in the size, overlap and outside checks too, is not counted here.
        expect(rows.map((row) => row.buttons), why).toEqual(Array.from({ length: 10 }, () => 2));
        if (width === 760) expect(new Set(rows.map((row) => row.left)).size, `two rows across: ${why}`).toBe(2);
        for (const row of rows) {
          if (ALL_BESIDE.has(width)) expect(row.place, why).toBe('beside');
          else expect(['beside', 'below'], why).toContain(row.place);
          expect(row.name, why).toEqual(WHOLE);
          expect(row.overflow, why).toBeLessThanOrEqual(1);
          expect(row.outside, why).toBe(0);
          expect(row.overlaps, why).toBe(0);
          if (coarse) expect(row.small, why).toBe(0);
        }
        await noSideScroll(page);
      });
    }
  });
}

test('Projects: the outside-realm note has room above the table', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await gotoHub(page, '/computers/projects', { state: 'projectOutside' });
  await page.locator('table').first().waitFor();
  // The note itself, by its words: a kit Band, a live region. The guide's own sentences name realms too.
  const note = page.locator('#hub-main [role="status"]').filter({ hasText: computers['proj.outsideNote'] });
  await expect(note).toHaveCount(1);
  await expect(note).toBeVisible();
  const m = await note.evaluate((el) => {
    const table = document.querySelector('table');
    if (!table || !(el.compareDocumentPosition(table) & Node.DOCUMENT_POSITION_FOLLOWING)) return null;
    // What stands right under the note (the guide, or the table's own frame): the first box after it that is drawn.
    let next: Element | null = null;
    for (let at: Element | null = el; at && !next && at.id !== 'hub-main'; at = at.parentElement)
      for (let s = at.nextElementSibling; s && !next; s = s.nextElementSibling) if (s.getBoundingClientRect().height > 0) next = s;
    // The table's framed box (its panel), or the table itself.
    const box = table.closest('section, [class*="wrap"]') ?? table;
    const foot = el.getBoundingClientRect().bottom;
    return { next: next ? Math.round(next.getBoundingClientRect().top - foot) : null, table: Math.round(box.getBoundingClientRect().top - foot) };
  });
  expect(m, 'the note stands above the table').not.toBeNull();
  expect(m?.next, JSON.stringify(m)).toBeGreaterThanOrEqual(8);
  expect(m?.table, JSON.stringify(m)).toBeGreaterThanOrEqual(8);
});

/** Mark all read, and yes to the question it asks with more than 20 unread. */
async function pressMarkAll(page: Page): Promise<void> {
  await page.getByRole('button', { name: /^Mark all read \(\d+\)$/ }).click();
  const ask = page.getByRole('alertdialog', { name: 'Mark the whole Inbox read?' });
  await ask.getByRole('button', { name: 'Mark all read', exact: true }).click();
  await expect(ask).toHaveCount(0);
}

test('Notifications: a failed Mark all read wraps inside the header at 390', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await gotoHub(page, '/notifications', { state: 'ack-failed' });
  await pressMarkAll(page);
  const line = page.locator('header [data-outcome="failed"]').first();
  await line.waitFor();
  const m = await line.evaluate((el) => {
    const header = el.closest('header') as HTMLElement;
    const h = header.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    return { right: Math.round(r.right), headRight: Math.round(h.right), over: header.scrollWidth - header.clientWidth, lines: Math.round(r.height) };
  });
  expect(m.right, JSON.stringify(m)).toBeLessThanOrEqual(m.headRight + 1);
  expect(m.over, JSON.stringify(m)).toBeLessThanOrEqual(1);
  await noSideScroll(page);
});

for (const width of [390, 1440]) {
  test(`Notifications: an unknown Mark all read stays visible and whole in the header at ${width} (unknown outcome unchanged)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await gotoHub(page, '/notifications', { state: 'ack-lost' });
    await pressMarkAll(page);
    const line = page.locator('header [data-outcome="pending"]').first();
    await expect(line).toBeVisible();
    await expect(line).toContainText('May have gone through');
    await expect(line).toContainText('Marking all notices read may have gone through.');
    // Nothing can be sent twice: the button is gone while the outcome is unknown; Check again reads back instead.
    await expect(page.getByRole('button', { name: 'Mark all read' })).toHaveCount(0);
    await expect(line.getByRole('button', { name: /Check again/ })).toBeVisible();
    const m = await line.evaluate((el) => {
      const header = el.closest('header') as HTMLElement;
      const h = header.getBoundingClientRect();
      const r = el.getBoundingClientRect();
      const check = [...el.querySelectorAll('button')].map((b) => b.getBoundingClientRect().right);
      return { right: Math.round(Math.max(r.right, ...check)), headRight: Math.round(h.right), left: Math.round(r.left), headLeft: Math.round(h.left) };
    });
    expect(m.right, JSON.stringify(m)).toBeLessThanOrEqual(m.headRight + 1);
    expect(m.left, JSON.stringify(m)).toBeGreaterThanOrEqual(m.headLeft - 1);
    await noSideScroll(page);
  });
}

// Add AI credit left Spending, so the
// controls line holds the period alone; the credit note keeps its own line under it and the period its whole labels.
for (const width of [360, 390, 1440]) {
  test(`AI Spending: the credit note has its own line under the controls, and the period keeps whole labels at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await gotoHub(page, '/ai/models?section=spending');
    await page.locator('#hub-main [role="radiogroup"][aria-label="Period"], #hub-main button[aria-label*="Period"]').first().waitFor(); // CSS: either presentation
    await page.waitForFunction(() => /\$|unknown|Loading/i.test(document.getElementById('hub-main')?.textContent ?? ''));
    const m = await page.evaluate(() => {
      const main = document.getElementById('hub-main')!;
      const per = main.querySelector('[role="radiogroup"][aria-label="Period"]') ?? [...main.querySelectorAll('button')].find((b) => /Period/.test(b.getAttribute('aria-label') ?? ''));
      const bar = per?.closest('[role="group"]'); // the kit Toolbar is a group
      const note = bar?.parentElement?.querySelector(':scope > :not([role="group"])');
      // A label is cut when any part of the control is narrower than its own content.
      const cut = per ? [per, ...per.querySelectorAll('*')].filter((e) => (e as HTMLElement).scrollWidth > (e as HTMLElement).clientWidth + 1).map((e) => e.textContent) : ['no period'];
      const b = (e?: Element | null) => e?.getBoundingClientRect();
      return { bar: Boolean(bar), per: b(per)?.bottom ?? 0, perRight: b(per)?.right ?? 0, barRight: b(bar)?.right ?? 0, noteTop: b(note)?.top ?? -1, note: note?.textContent ?? '', cut };
    });
    expect(m.bar, JSON.stringify(m)).toBe(true);
    expect(m.cut, JSON.stringify(m)).toEqual([]);
    expect(m.perRight, JSON.stringify(m)).toBeLessThanOrEqual(m.barRight + 1);
    expect(m.note, JSON.stringify(m)).toMatch(/credit|left|unknown|Loading/i);
    expect(m.noteTop, JSON.stringify(m)).toBeGreaterThanOrEqual(m.per - 1);
  });
}

// Every gallery tab, read from the gallery's own tab list, so a new tab is checked without editing this file.
const SRC = [path.resolve('hub/src'), path.resolve('src')].find((d) => fs.existsSync(path.join(d, 'kit/gallery/view.tsx'))) ?? path.resolve('hub/src');
const GALLERY_SRC = fs.readFileSync(path.join(SRC, 'kit/gallery/view.tsx'), 'utf8');
// Only the DetailPage tab list (its tabs={[ ... ]} block); other { id, label } lists in the file are not tabs. Any
// property order or quote style. The guard below compares this list with the tabs the gallery draws.
const TAB_BLOCK = GALLERY_SRC.slice(GALLERY_SRC.indexOf('tabs={['), GALLERY_SRC.indexOf(']}', GALLERY_SRC.indexOf('tabs={[')));
const GALLERY_TABS = [...TAB_BLOCK.matchAll(/\bid:\s*['"]([a-z0-9-]+)['"]/g)].flatMap((m) => (m[1] ? [m[1]] : []));

test('the gallery grid check reads every gallery tab', async ({ page }) => {
  // A parse that breaks, or misses one tab, goes red instead of checking fewer tabs: the list read from the source must
  // be the tabs the gallery draws, in order (each tab's data-key is its id).
  expect(GALLERY_TABS.length).toBeGreaterThanOrEqual(15);
  await gotoHub(page, '/_kit');
  await page.locator('#hub-main [role="tab"]').first().waitFor();
  const drawn = await page.locator('#hub-main [role="tab"]').evaluateAll((els) => els.map((el) => el.getAttribute('data-key')));
  expect(drawn).toEqual(GALLERY_TABS);
});

/** Waits until the asked tab is the open one and its panel has drawn its content (dataview's rows come after a delay). */
async function galleryTabReady(page: Page, tab: string): Promise<void> {
  await expect(page.locator(`#hub-main [role="tab"][data-key="${tab}"]`)).toHaveAttribute('aria-selected', 'true');
  const panel = page.locator(`#hub-main [role="tabpanel"][aria-labelledby$="-tab-${tab}"]`);
  await expect(panel).toBeVisible();
  await expect.poll(() => panel.evaluate((el) => el.childElementCount)).toBeGreaterThan(0);
  if (tab === 'dataview') await panel.locator('tbody tr').first().waitFor();
}

for (const width of [360, 390]) {
  for (const tab of GALLERY_TABS) {
    test(`gallery grid tracks fit a phone: ${tab} at ${width}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await gotoHub(page, `/_kit?tab=${tab}`);
      await galleryTabReady(page, tab);
      // Each grid's columns (and the gaps between them) fit inside the grid. What a cell holds is its own matter.
      const over = await page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>('#hub-main *')]
          .filter((el) => getComputedStyle(el).display === 'grid')
          .map((el) => {
            const cs = getComputedStyle(el);
            // An `auto-fit` column without an item is 0 px wide and has no gap, so it takes no room.
            const cols = cs.gridTemplateColumns.split(' ').map(parseFloat).filter((n) => n > 0);
            const gap = parseFloat(cs.columnGap) || 0;
            const need = cols.reduce((a, b) => a + b, 0) + gap * Math.max(0, cols.length - 1);
            const room = el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
            return { el: el.className, need: Math.round(need), room: Math.round(room) };
          })
          // Layout grids only: an icon button drawn as a 1-cell grid (Copy, 8 px of room) is not a page grid.
          .filter((g) => g.room >= 120 && g.need > g.room + 1),
      );
      expect(over).toEqual([]);
    });
  }
}
