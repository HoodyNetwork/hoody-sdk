// Playwright: the Bot chat reads as one column (the rhythm fixture: choices, a task update, a one-word reply, a report, a
// summary with headings and a table, a chat app's message, the next approval). Measured in the browser, wide with the
// list hidden, beside the list, and on a phone:
// - one start edge: every row, the person's plate, the Bot's prose, the table, the waiting card and the chat box start at
//   the same x (within 1 px), and the rows are as wide as the chat box;
// - more space between turns than within one: a turn is --sp-7 (32 px) wide, on a phone too, and a task row stands
//   under its message at most three quarters of that away (--sp-6, 24 px: the message's Copy); the first row has none;
// - every message has its sender line and its time above its words;
// - prose keeps a reading measure (at most about 80 characters a line) and a heading is never smaller than the body;
// - nothing runs past the screen's end on a phone, and the table fits the column;
// - the dock's bars (Waiting for you, Jump to newest) cover no text: scrolled up, they sit under the thread's box, in the
//   column, as wide as the chat box;
// - a message in the other direction (Arabic in an English Hub, English in an Arabic one) keeps the start edge.
// The relations and tokens are pinned in activity.rhythm.test.ts and activity.reading.test.tsx.
import { expect, test, type Page } from '@playwright/test';
import { gotoHub, noSideScroll } from '@app/e2e';

const URL = '/bots?sel=c-atlas~a1b2c3d4e5f60718293a4b5c~chief';

const measure = (page: Page) =>
  page.evaluate(() => {
    const dock = document.querySelector('#hub-main [data-say-dock]');
    const act = dock?.closest('[data-activity]');
    const ol = act?.querySelector('ol');
    if (!dock || !act || !ol) return null;
    const box = (el: Element | null | undefined) => (el ? el.getBoundingClientRect() : null);
    const rows = [...ol.querySelectorAll(':scope > li')] as HTMLElement[];
    // The chat box: the dock's row that holds the text box (no class name: a build hashes them).
    const say = box([...dock.children].find((c) => c.querySelector('textarea')));
    // Characters on the longest line of a paragraph that wraps (its last line left out): each character's line, by its box.
    const measureOf = (p: HTMLElement) => {
      const per = new Map<number, number>();
      const walk = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
      const range = document.createRange();
      for (let n = walk.nextNode(); n; n = walk.nextNode()) {
        const s = n.textContent ?? '';
        for (let i = 0; i < s.length; i++) {
          range.setStart(n, i);
          range.setEnd(n, i + 1);
          const r = range.getClientRects()[0];
          if (!r) continue;
          const line = Math.round(r.top / 4);
          per.set(line, (per.get(line) ?? 0) + 1);
        }
      }
      const lines = [...per.entries()].sort((a, b) => a[0] - b[0]).map((e) => e[1]);
      return Math.max(0, ...lines.slice(0, -1));
    };
    const ps = [...ol.querySelectorAll<HTMLElement>(':scope > li p')];
    const body = ps[0] ? Number.parseFloat(getComputedStyle(ps[0]).fontSize) : 0;
    return {
      vw: document.documentElement.clientWidth,
      say: say ? { l: say.left, w: say.width } : null,
      rows: rows.map((li, i) => {
        const r = li.getBoundingClientRect();
        const prev = rows[i - 1]?.getBoundingClientRect();
        const authored = !li.hasAttribute('data-kind');
        const byline = authored ? li.firstElementChild : null;
        return {
          l: r.left, w: r.width, gap: prev ? Math.round(r.top - prev.bottom) : null, space: li.getAttribute('data-space'), authored,
          sender: byline ? (byline.textContent ?? '').trim().length > 0 : null, time: byline ? !!byline.querySelector('time') : null,
          // A message's words. A task's report is prose too, inside its card's inset (taskReport.spec.ts).
          prose: authored ? box(li.querySelector('[data-presentation]'))?.left ?? null : null,
          senderAbove: byline ? byline.getBoundingClientRect().bottom <= (box(byline.nextElementSibling)?.top ?? Infinity) + 0.5 : null,
        };
      }),
      tables: [...act.querySelectorAll('table')].map((t) => ({ l: t.getBoundingClientRect().left, w: t.getBoundingClientRect().width, wrap: t.parentElement!.getBoundingClientRect().width, scroll: t.parentElement!.scrollWidth - t.parentElement!.clientWidth })),
      card: box(act.querySelector('[data-card-end] > *'))?.left ?? null,
      measures: ps.filter((p) => p.getBoundingClientRect().height > Number.parseFloat(getComputedStyle(p).lineHeight) * 1.5).map(measureOf),
      body,
      // The kit draws a reply's headings as p[role="heading"] (never an h element inside the log).
      headings: [...ol.querySelectorAll<HTMLElement>('h1, h2, h3, h4, h5, h6, [role="heading"]')].map((h) => Number.parseFloat(getComputedStyle(h).fontSize)),
    };
  });

for (const [name, width, height, path] of [['wide, list hidden', 1440, 900, `${URL}&list=0`], ['beside the list', 1440, 900, URL], ['phone', 390, 844, URL]] as const) {
  test(`the Bot chat reads as one column, ${name}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await gotoHub(page, path, { state: 'rhythm', theme: 'dark' });
    await expect(page.locator('#hub-main ol').getByText('Starting both now', { exact: false })).toBeVisible();
    const m = await measure(page);
    expect(m, 'a thread with rows and a chat box').not.toBeNull();
    const edge = m!.say!.l;
    const turn = 32;
    for (const [i, r] of m!.rows.entries()) {
      expect(Math.abs(r.l - edge), `row ${i} starts at the column's start`).toBeLessThanOrEqual(1);
      expect(Math.abs(r.w - m!.say!.w), `row ${i} is as wide as the chat box`).toBeLessThanOrEqual(1);
      if (r.prose !== null) expect(Math.abs(r.prose - edge), `row ${i}'s words start at the column's start`).toBeLessThanOrEqual(1);
      if (r.authored) {
        expect(r.sender && r.time, `row ${i} has its sender line and time`).toBe(true);
        expect(r.senderAbove, `row ${i}: the sender line above the words`).toBe(true);
      }
      if (i === 0) expect(r.space).toBe('first');
      if (r.space === 'turn') expect(Math.abs((r.gap ?? 0) - turn), `row ${i}: a turn's space`).toBeLessThanOrEqual(1);
      if (r.space === 'attach') {
        // The room of the message's Copy; the row still belongs to its message.
        expect(Math.abs((r.gap ?? 0) - 24), `row ${i}: under its message`).toBeLessThanOrEqual(1);
        expect(r.gap ?? 0).toBeLessThanOrEqual(0.75 * turn + 1);
      }
    }
    expect(m!.rows.filter((r) => r.space === 'turn').length, 'the fixture has turns to measure').toBeGreaterThan(3);
    // What is measured below is there: the summary's table, its two headings, prose that wraps.
    expect(m!.tables.length, 'the summary\'s table').toBe(1);
    expect(m!.headings.length, 'the summary\'s two headings').toBe(2);
    expect(m!.measures.length, 'paragraphs that wrap').toBeGreaterThan(0);
    expect(m!.rows.filter((r) => r.prose !== null).length, 'messages drawn as prose').toBeGreaterThan(5);
    expect(m!.rows.filter((r) => r.space === 'attach').length, 'the fixture has an attachment row to measure').toBeGreaterThan(0);
    // The rhythm state waits on an approval (rhythmGate): its card is drawn at the thread's end.
    expect(m!.card, 'the waiting card is drawn').not.toBeNull();
    expect(Math.abs(m!.card! - edge), 'the waiting card starts at the column\'s start').toBeLessThanOrEqual(1);
    for (const t of m!.tables) {
      expect(Math.abs(t.l - edge), 'the table starts at the column\'s start').toBeLessThanOrEqual(1);
      expect(t.scroll, 'the table fits the column (no sideways scroll for this one)').toBeLessThanOrEqual(1);
    }
    // Nothing runs past the screen's end (the page scrolls in #hub-main: app/e2e.ts noSideScroll).
    await noSideScroll(page);
    for (const n of m!.measures) expect(n, 'a full line holds at most about 80 characters').toBeLessThanOrEqual(82);
    for (const h of m!.headings) expect(h, 'a heading is never smaller than the body').toBeGreaterThanOrEqual(m!.body);
  });
}

// A message in the other direction stays on the column's start edge: an Arabic message in an English Hub, and in an Arabic
// (right to left) Hub an English one. Its sender line and its plate start where the row does; its words read in their own
// direction inside the plate (the markdown fixture's Arabic message, and the next English one).
for (const [name, width, height, dir, state, text, words] of [
  ['Arabic in an English Hub, wide', 1440, 900, 'ltr', 'markdown', 'إعادة تشغيل', 'rtl'],
  ['Arabic in an English Hub, phone', 390, 844, 'ltr', 'markdown', 'إعادة تشغيل', 'rtl'],
  ['English in a right-to-left Hub, wide', 1440, 900, 'rtl', 'rhythm', 'the 20 largest files', 'ltr'],
] as const) {
  test(`a message in the other direction keeps the start edge: ${name}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await gotoHub(page, `${URL}&list=0`, { state, theme: 'dark' });
    const message = page.locator('#hub-main ol > li').filter({ hasText: text }).first();
    await expect(message).toBeVisible();
    if (dir === 'rtl') await page.evaluate(() => { document.documentElement.dir = 'rtl'; });
    const g = await message.evaluate((li) => {
      const row = li.getBoundingClientRect();
      const plate = li.querySelector<HTMLElement>('[data-presentation="sent"]')!;
      // The sender's own box (the byline row itself spans the row).
      const byline = li.firstElementChild!.firstElementChild!.getBoundingClientRect();
      const p = plate.getBoundingClientRect();
      return {
        rtl: getComputedStyle(li).direction === 'rtl',
        rowStart: row.left, rowEnd: row.right, plateStart: p.left, plateEnd: p.right, bylineStart: byline.left, bylineEnd: byline.right,
        words: getComputedStyle(plate).direction,
      };
    });
    expect(g.rtl, 'the row keeps the interface\'s direction').toBe(dir === 'rtl');
    expect(g.words, 'the words take their own direction').toBe(words);
    if (dir === 'ltr') {
      expect(Math.abs(g.plateStart - g.rowStart), 'the plate at the column\'s start').toBeLessThanOrEqual(1);
      expect(Math.abs(g.bylineStart - g.rowStart), 'the sender line at the column\'s start').toBeLessThanOrEqual(1);
    } else {
      expect(Math.abs(g.plateEnd - g.rowEnd), 'the plate at the column\'s start (its right edge)').toBeLessThanOrEqual(1);
      expect(Math.abs(g.bylineEnd - g.rowEnd), 'the sender line at the column\'s start (its right edge)').toBeLessThanOrEqual(1);
    }
  });
}

// A six-column table (the wideTable state): on a phone it is wider than the column, so it scrolls in its own region and
// keeps every word whole (no header or cell broken mid-word); at 1440 it fits the column.
for (const [name, width, height, scrolls] of [['phone', 390, 844, true], ['wide, list hidden', 1440, 900, false]] as const) {
  test(`a six-column table keeps its words whole and ${scrolls ? 'scrolls in its own region' : 'fits'}, ${name}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await gotoHub(page, `${URL}&list=0`, { state: 'wideTable', theme: 'dark' });
    const region = page.locator('#hub-main ol > li').getByRole('region', { name: 'Table in the conversation' });
    await expect(region).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const g = await region.evaluate((r) => {
      const table = r.querySelector('table')!;
      const col = r.closest('li')!.getBoundingClientRect();
      // A cell broken mid-word draws more lines than its words need: a cell of one word must be one line.
      const words = [...table.querySelectorAll('th, td')].map((c) => {
        const content = (c.firstElementChild ?? c) as HTMLElement;
        const line = Number.parseFloat(getComputedStyle(content).lineHeight) || 20;
        return { text: (content.textContent ?? '').trim(), lines: Math.round(content.getBoundingClientRect().height / line) };
      }).filter((w) => w.text && !/\s/.test(w.text));
      return {
        overflow: r.scrollWidth - r.clientWidth,
        regionWidth: r.getBoundingClientRect().width,
        colWidth: col.width,
        broken: words.filter((w) => w.lines > 1).map((w) => w.text),
        cells: words.length,
      };
    });
    expect(g.cells, 'one-word cells, headers included').toBeGreaterThan(20);
    expect(g.broken, 'no word broken across lines').toEqual([]);
    expect(g.regionWidth, 'the region stays in the column').toBeLessThanOrEqual(g.colWidth + 1);
    if (scrolls) expect(g.overflow, 'wider than the column: it scrolls in its region').toBeGreaterThan(20);
    else expect(g.overflow, 'it fits the column').toBeLessThanOrEqual(1);
  });
}

// The dock's bars (the Waiting-for-you bar, Jump to newest) are rows of the dock under the thread's box, never over it:
// scrolled up, the Waiting bar shows (the card is off screen) under the box, in the column, as wide as the chat box.
// (Jump to newest shows only once something new arrives while the reader is up: it is the same kind of dock row,
// drawn flush the same way; activity.reading.test.tsx and the CSS tests pin it.)
for (const [name, width, height, path] of [['wide, list hidden', 1440, 900, `${URL}&list=0`], ['phone', 390, 844, URL]] as const) {
  test(`the dock's bars cover no text and keep the column, ${name}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await gotoHub(page, path, { state: 'rhythm', theme: 'dark' });
    await expect(page.locator('#hub-main ol').getByText('Starting both now', { exact: false })).toBeVisible();
    // The thread opens at its end and follows it until the reader moves: wait for that opening, then move up the way a
    // reader does (a wheel over the thread). Setting scrollTop before the opening settled raced it: the thread went back
    // to its end, the card on screen, and no bar.
    const at = () =>
      page.evaluate(() => {
        const ol = document.querySelector('#hub-main [data-say-dock]')!.closest('[data-activity]')!.querySelector('ol')!;
        let sc: Element | null = ol.parentElement;
        while (sc && !(sc.scrollHeight > sc.clientHeight + 1 && /(auto|scroll)/.test(getComputedStyle(sc).overflowY))) sc = sc.parentElement;
        const el = sc ?? document.scrollingElement!;
        const r = sc ? sc.getBoundingClientRect() : { left: 0, right: innerWidth, top: 0, bottom: innerHeight };
        return { end: el.scrollTop + el.clientHeight >= el.scrollHeight - 2, top: el.scrollTop, x: (r.left + r.right) / 2, y: (Math.max(r.top, 0) + Math.min(r.bottom, innerHeight)) / 2 };
      });
    await expect.poll(async () => (await at()).end, { message: 'the thread opens at its end' }).toBe(true);
    const p = await at();
    await page.mouse.move(p.x, p.y);
    await page.mouse.wheel(0, -30000);
    await expect.poll(async () => (await at()).top, { message: 'the reader moved up' }).toBeLessThan(p.top);
    const bar = page.locator('#hub-main [data-say-dock] [data-needs-bar]');
    await expect(bar).toBeVisible();
    const g = await page.evaluate(() => {
      const dock = document.querySelector('#hub-main [data-say-dock]')!;
      const ol = dock.closest('[data-activity]')!.querySelector('ol')!;
      let sc: Element | null = ol.parentElement;
      while (sc && !/(auto|scroll)/.test(getComputedStyle(sc).overflowY)) sc = sc.parentElement;
      const b = dock.querySelector('[data-needs-bar]')!.getBoundingClientRect();
      const say = [...dock.children].find((c) => c.querySelector('textarea'))!.getBoundingClientRect();
      return { threadBottom: sc!.getBoundingClientRect().bottom, barTop: b.top, barLeft: b.left, barWidth: b.width, rowLeft: ol.getBoundingClientRect().left, sayWidth: say.width };
    });
    expect(g.barTop, 'under the thread\'s box').toBeGreaterThanOrEqual(g.threadBottom - 0.5);
    expect(Math.abs(g.barLeft - g.rowLeft), 'at the column\'s start').toBeLessThanOrEqual(1);
    expect(Math.abs(g.barWidth - g.sayWidth), 'as wide as the chat box').toBeLessThanOrEqual(1);
  });
}
