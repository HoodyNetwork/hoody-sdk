// Playwright, wide and at 390 px: the Activity tab in one scroll, measured in a
// browser. The waiting card sits at the end of the thread, directly above the chat box; at 390 px the Activity head wraps so
// Archive is never cut, and after scrolling to the newest row the tab strip and the chat box are both on screen (the Bot header
// itself scrolls away on a phone); an empty or failed log leaves no blank band under the head.
import { expect, test, type Page } from '@playwright/test';
import { gotoHub } from '@app/e2e';
import strings from './strings.en.json';

const URL = '/bots?sel=c-atlas~a1b2c3d4e5f60718293a4b5c~chief';

const toEnd = (page: Page) =>
  page.evaluate(() => {
    const grid = document.querySelector('#hub-main [data-say-dock]')!.parentElement!;
    for (let el: Element | null = grid; el; el = el.parentElement) if (getComputedStyle(el).overflowY === 'auto') el.scrollTop = el.scrollHeight;
  });

for (const [width, height] of [[1440, 900], [390, 844]] as const) {
  test(`the waiting card sits directly above the chat box at the end of the thread at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await gotoHub(page, URL, { state: 'waitingApprove' });
    await expect(page.getByRole('textbox', { name: 'Message the Bot' })).toBeVisible();
    await toEnd(page);
    const g = await page.evaluate(() => {
      const dock = document.querySelector('#hub-main [data-say-dock]')!.getBoundingClientRect();
      const wrap = document.querySelector('#hub-main [data-gate-wrap]');
      const log = document.querySelector('#hub-main [data-say-dock]')!.parentElement!.querySelector('ol')!.getBoundingClientRect();
      if (!wrap) return null;
      const w = wrap.getBoundingClientRect();
      return { gap: dock.top - w.bottom, afterLog: w.top - log.bottom };
    });
    expect(g, 'a card wrap in the Activity tab').not.toBeNull();
    expect(g!.afterLog, 'after the log').toBeGreaterThanOrEqual(0);
    expect(g!.gap, 'not under the box').toBeGreaterThanOrEqual(0);
    expect(g!.gap, 'directly above the box (one gap)').toBeLessThanOrEqual(40);
  });
}

test('holds the Bot’s question across widths', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 480 });
  await gotoHub(page, URL, { state: 'waitingApprove' });
  const question = page.locator('#hub-main [data-gate-waits] h3');
  await expect(question).toBeVisible();
  await expect.poll(() => page.evaluate(() => !!document.activeElement?.closest('[data-card-end]'))).toBe(true);
  const place = async () => {
    const g = await question.evaluate(async heading => {
      await document.fonts.ready;
      for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame);
      const card = heading.closest('[data-gate-waits]')!;
      let box = card.parentElement!;
      while (getComputedStyle(box).overflowY !== 'auto') box = box.parentElement!;
      const view = box.getBoundingClientRect();
      const r = heading.getBoundingClientRect();
      return { tall: card.getBoundingClientRect().height > box.clientHeight,
        top: r.top - view.top, below: view.bottom - r.bottom };
    });
    expect(g.tall).toBe(true);
    expect(g.top).toBeGreaterThanOrEqual(0);
    expect(g.below).toBeGreaterThanOrEqual(0);
    await expect(question).toBeInViewport({ ratio: 1 });
    return g.top;
  };
  const start = await place();
  // The log is taller at this width, so the question stands lower in it, in view all the same.
  await page.setViewportSize({ width: 900, height: 480 });
  await place();
  await page.setViewportSize({ width: 1440, height: 480 });
  expect(Math.abs(await place() - start)).toBeLessThanOrEqual(1);
  // Restore the place with the first row. The next one needs the log to follow.
  const list = page.locator('#hub-main [data-activity] ol[data-reading]');
  for (const restore of [true, false]) {
    await list.evaluate((el, move) => {
      let box = el.parentElement!;
      while (getComputedStyle(box).overflowY !== 'auto') box = box.parentElement!;
      box.style.overflowAnchor = 'none';
      const before = box.scrollHeight;
      const row = document.createElement('li');
      row.style.height = '60px';
      el.append(row);
      if (move) box.scrollTop += box.scrollHeight - before;
    }, restore);
    expect(Math.abs(await place() - start)).toBeLessThanOrEqual(1);
  }
});

test('a row above a waiting request leaves its reason in view at 390x430', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 430 });
  await gotoHub(page, URL, { state: 'waitingApproveLong' });
  const card = page.locator('#hub-main [data-gate-waits]');
  await expect(card.locator('button[aria-keyshortcuts="Y"]')).toBeEnabled();
  await card.getByRole('button', { name: 'Add a reason' }).click();
  const field = card.getByRole('textbox');
  await field.fill('Wait for the tests');
  await field.evaluate(async el => {
    el.scrollIntoView({ block: 'center' });
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
  await expect(field).toBeInViewport({ ratio: 1 });
  const before = (await field.boundingBox())!.y;
  await page.locator('#hub-main [data-activity] ol[data-reading]').evaluate(async list => {
    const row = document.createElement('li');
    row.style.height = '60px';
    list.append(row);
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
  await expect(field).toBeFocused();
  await expect(field).toBeInViewport({ ratio: 1 });
  expect(Math.abs((await field.boundingBox())!.y - before)).toBeLessThanOrEqual(1);
});

test('opened, the log is at its end: the waiting card is wholly above the chat box and no Waiting-for-you bar shows at 1440 px', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await gotoHub(page, URL, { state: 'waitingApprove' });
  await expect(page.getByRole('textbox', { name: 'Message the Bot' })).toBeVisible();
  // The bar names a card that is not on screen; here the card is, so the dock carries no bar (once the page has settled).
  await expect(page.locator('#hub-main [data-say-dock] [data-needs-bar]')).toHaveCount(0);
  const g = await page.evaluate(() => {
    const dock = document.querySelector('#hub-main [data-say-dock]')!.getBoundingClientRect();
    const card = document.querySelector('#hub-main [data-card-end]')!.getBoundingClientRect();
    return { over: card.bottom - dock.top };
  });
  expect(g.over, 'the card ends above the box').toBeLessThanOrEqual(0);
});

test('at 390 px the Activity head wraps: Archive is wholly inside the pane, the head is at most two rows', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await gotoHub(page, URL, { state: 'idle' });
  const archive = page.getByRole('button', { name: 'Archive' });
  await expect(archive).toBeVisible();
  const g = await archive.evaluate((el) => {
    const head = el.closest('h3')?.parentElement ?? el.parentElement!.closest('div')!;
    const h = head.getBoundingClientRect();
    const b = el.getBoundingClientRect();
    // Rows: tops within 8 px of a row's first top are on that row (a fixed /8 grid split one row in two when the page's
    // scroll put its tops across a grid line).
    const tops = Array.from(head.children).map((c) => c.getBoundingClientRect().top).sort((x, y) => x - y);
    let rows = 0;
    let rowTop = -Infinity;
    for (const top of tops) if (top > rowTop + 8) { rows += 1; rowTop = top; }
    return { right: b.right, left: b.left, headRight: h.right, headLeft: h.left, rows };
  });
  expect(g.right, 'Archive ends inside the screen').toBeLessThanOrEqual(390);
  expect(g.right, 'Archive ends inside its head').toBeLessThanOrEqual(g.headRight + 1);
  expect(g.left, 'Archive starts inside its head').toBeGreaterThanOrEqual(g.headLeft - 1);
  expect(g.rows, 'the head is at most two rows').toBeLessThanOrEqual(2);
});

test('at 390x844, after scrolling to the newest row, the tab strip and the chat box are both on screen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await gotoHub(page, URL, { state: 'idle' });
  await expect(page.getByRole('textbox', { name: 'Message the Bot' })).toBeVisible();
  await toEnd(page);
  const g = await page.evaluate(() => {
    // The visible box: the viewport cut to the nearest scroller and to the main area less its end padding.
    const main = document.querySelector('#hub-main')!;
    const m = main.getBoundingClientRect();
    const dockEl = document.querySelector('#hub-main [data-say-dock]')!;
    let sc: Element | null = dockEl.parentElement;
    while (sc && !(getComputedStyle(sc).overflowY === 'auto' && sc.scrollHeight > sc.clientHeight)) sc = sc.parentElement;
    const r = (sc ?? main).getBoundingClientRect();
    const top = Math.max(0, r.top, m.top);
    const bottom = Math.min(window.innerHeight, r.bottom, m.bottom - (Number.parseFloat(getComputedStyle(main).paddingBlockEnd) || 0));
    const tabs = document.querySelector('#hub-main [role="tablist"]')!.getBoundingClientRect();
    const dock = dockEl.getBoundingClientRect();
    return { tabsTop: tabs.top - top, tabsBottom: tabs.bottom - bottom, dockTop: dock.top - top, dockBottom: dock.bottom - bottom };
  });
  expect(g.tabsTop, 'the tab strip\'s top is on screen').toBeGreaterThanOrEqual(-1);
  expect(g.tabsBottom, 'the tab strip\'s bottom is on screen').toBeLessThanOrEqual(1);
  expect(g.dockTop, 'the box\'s top is on screen').toBeGreaterThanOrEqual(-1);
  expect(g.dockBottom, 'the box\'s bottom is on screen').toBeLessThanOrEqual(1);
});

for (const state of ['logEmpty', 'logError'] as const) {
  for (const [width, height] of [[1440, 900], [390, 844]] as const) {
    test(`an ${state === 'logEmpty' ? 'empty' : 'unread'} log leaves no blank band under the head at ${width} px`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await gotoHub(page, URL, { state });
      const tab = page.locator('#hub-main [data-activity]');
      // The log's own heading, for screen readers only: the head is the row of the log's column that holds it.
      const head = tab.getByRole('heading', { name: strings['activity.title'], exact: true });
      await expect(head).toBeAttached();
      // An empty log over a chat box asks for the first message, where the page has those words.
      const empty = (strings as Record<string, string>)['activity.start'] ?? strings['activity.empty'];
      await expect(tab.getByText(state === 'logEmpty' ? empty : strings['activity.error'], { exact: true })).toBeVisible();
      const g = await head.evaluate((h) => {
        let row: Element = h;
        while (row.parentElement && !row.parentElement.hasAttribute('data-reading')) row = row.parentElement;
        // From the thread's start: with a task that waits it opens at that card, the state scrolled above it under the sticky head.
        for (let box = row.parentElement; box && !box.hasAttribute('data-activity'); box = box.parentElement) box.scrollTop = 0;
        const next = row.nextElementSibling;
        return { gap: next ? next.getBoundingClientRect().top - row.getBoundingClientRect().bottom : -1 };
      });
      expect(g.gap, 'the state starts right under the head').toBeGreaterThanOrEqual(0);
      expect(g.gap, 'no band between the head and the state').toBeLessThanOrEqual(24);
    });
  }
}

// Show (the Waiting-for-you bar) brings the card wholly above the sticky chat box, not merely into the scroll.
for (const [width, height] of [[1440, 900], [390, 844]] as const) {
  test(`Show puts the waiting card wholly between the top of the scroll and the chat box at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await gotoHub(page, URL, { state: 'waitingApprove' });
    await expect(page.getByRole('textbox', { name: 'Message the Bot' })).toBeVisible();
    // Opening a waiting Bot puts the keyboard on the card's first control, scrolling it into view, a moment after the box
    // shows. The scroll below comes after that, or the opening's focus would bring the card back and the bar would go.
    await expect
      .poll(() => page.evaluate(() => !!document.activeElement?.closest('#hub-main [data-card-end]')), {
        message: 'the opening puts the keyboard on the waiting card',
      })
      .toBe(true);
    // Scrolled so the card's start is just above the box: in the scroll's own box, but under the dock.
    await page.evaluate(() => {
      const dock = document.querySelector('#hub-main [data-say-dock]')!;
      const card = document.querySelector('#hub-main [data-card-end]')!;
      // The log's scroll: up from the log itself (in a browser the thread scrolls in its own box beside the dock, not
      // around it).
      let sc: Element | null = document.querySelector('#hub-main [data-activity] ol')!.parentElement;
      while (sc && !(getComputedStyle(sc).overflowY === 'auto' && sc.scrollHeight > sc.clientHeight)) sc = sc.parentElement;
      const el = (sc ?? document.scrollingElement)!;
      el.scrollTop += card.getBoundingClientRect().top - dock.getBoundingClientRect().top + 20;
    });
    const bar = page.locator('#hub-main [data-say-dock] [data-needs-bar]');
    await expect(bar).toBeVisible();
    await bar.getByRole('button', { name: 'Show' }).click();
    // The space: under the tab strip (stuck at the top on a phone) and above the box. A card taller than that space starts at
    // its top; any other card is wholly inside it. Either way the bar has done its job and goes, and its own height is the card's
    // from then on: read once it has gone and the thread has taken that room.
    await expect(bar).toHaveCount(0);
    const g = await page.evaluate(async () => {
      for (let i = 0; i < 3; i += 1) await new Promise(requestAnimationFrame);
      const dock = document.querySelector('#hub-main [data-say-dock]')!.getBoundingClientRect();
      const card = document.querySelector('#hub-main [data-card-end]')!.getBoundingClientRect();
      const tabs = document.querySelector('#hub-main [role="tablist"]')!.getBoundingClientRect();
      const m = document.querySelector('#hub-main')!.getBoundingClientRect();
      const top = Math.max(0, m.top, tabs.bottom);
      return { tall: card.height > dock.top - top, over: card.bottom - dock.top, top: card.top - top };
    });
    expect(g.top, 'the card starts in the space, under the tab strip').toBeGreaterThanOrEqual(-1);
    if (g.tall) expect(g.top, 'a tall card starts at the top of the space').toBeLessThanOrEqual(12);
    else expect(g.over, 'the card ends above the box').toBeLessThanOrEqual(0);
  });
}

// Across the layout's phone breakpoint another element scrolls the log; a reader who scrolled up there is never
// pulled back to the end by the next resize.
for (const [from, to] of [[[1440, 900], [390, 844]], [[390, 844], [1440, 900]]] as const) {
  test(`scrolled up after a resize from ${from[0]} to ${to[0]} px, the next resize leaves the reader where they are`, async ({ page }) => {
    await page.setViewportSize({ width: from[0], height: from[1] });
    await gotoHub(page, URL, { state: 'waitingApprove' });
    await expect(page.getByRole('textbox', { name: 'Message the Bot' })).toBeVisible();
    await page.setViewportSize({ width: to[0], height: to[1] });
    await expect(page.getByRole('textbox', { name: 'Message the Bot' })).toBeVisible();
    const scroller = () =>
      page.evaluate(() => {
        let sc: Element | null = document.querySelector('#hub-main [data-activity] ol')!.parentElement;
        while (sc && !(getComputedStyle(sc).overflowY === 'auto' && sc.scrollHeight > sc.clientHeight)) sc = sc.parentElement;
        const el = (sc ?? document.scrollingElement)!;
        return { top: el.scrollTop, end: el.scrollHeight - el.clientHeight };
      });
    await page.mouse.move(to[0] / 2, to[1] / 2);
    await page.mouse.wheel(0, -100000);
    await expect.poll(async () => (await scroller()).top, { message: 'scrolled to the top' }).toBeLessThanOrEqual(1);
    await page.setViewportSize({ width: to[0] - 10, height: to[1] - 20 });
    await expect(page.getByRole('textbox', { name: 'Message the Bot' })).toBeAttached();
    // Two frames for the resize to be observed and acted on.
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    const g = await scroller();
    expect(g.end, 'the thread is longer than the screen').toBeGreaterThan(100);
    expect(g.top, 'still at the top').toBeLessThanOrEqual(1);
  });
}

// Another Bot opened from the list while the Activity tab shows: its thread opens at its end, whatever the last one's reader did.
test('scrolled up in one Bot, the next Bot opened from the list opens at the end of its thread', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 480 });
  await gotoHub(page, URL, { state: 'waitingApprove' });
  await expect(page.getByRole('textbox', { name: 'Message the Bot' })).toBeVisible();
  const scroller = () =>
    page.evaluate(() => {
      let sc: Element | null = document.querySelector('#hub-main [data-activity] ol')!.parentElement;
      while (sc && !(getComputedStyle(sc).overflowY === 'auto')) sc = sc.parentElement;
      const el = (sc ?? document.scrollingElement)!;
      return { top: el.scrollTop, end: el.scrollHeight - el.clientHeight };
    });
  await page.evaluate(() => {
    let sc: Element | null = document.querySelector('#hub-main [data-activity] ol')!.parentElement;
    while (sc && !(getComputedStyle(sc).overflowY === 'auto')) sc = sc.parentElement;
    (sc ?? document.scrollingElement)!.scrollTop = 0;
  });
  await expect.poll(async () => (await scroller()).top).toBeLessThanOrEqual(1);
  const here = /sel=([^&]*)/.exec(page.url())?.[1];
  // The list beside the pane (1440 px): another Bot's row.
  await page.getByRole('table', { name: strings.title }).getByRole('row', { name: /Support/ }).click();
  await expect.poll(() => /sel=([^&]*)/.exec(page.url())?.[1]).not.toBe(here);
  await expect(page.getByRole('textbox', { name: 'Message the Bot' })).toBeVisible();
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const g = await scroller();
  expect(g.end, 'the new thread is longer than the screen').toBeGreaterThan(100);
  expect(g.end - g.top, 'at the end of the new thread').toBeLessThanOrEqual(24);
});

// Back to a Bot already read (its rows drawn at once): the router's scroll restoration once put the other Bot's place on
// this thread's box (switched by the address, the list hidden; measured live: ~16,600 px above the end, "Jump to newest"
// showing). Its thread opens at its end, wide and on a phone, whatever the other Bot's reader did. On a phone the page's
// own scroll is one of the router's kept places too: the other Bot's reader scrolls it up (to the header) as well, and
// Chief's page still opens at its end, the chat box above the bottom bar.
for (const [width, height] of [[1440, 480], [390, 844]] as const) {
  test(`back to a Bot already read, its thread opens at its end at ${width} px`, async ({ page }) => {
    const phone = width < 600;
    await page.setViewportSize({ width, height });
    await gotoHub(page, `${URL}&list=0`, { state: 'markdown' });
    const log = page.locator('#hub-main [data-activity] ol');
    // Each Bot's own rows (the markdown state: Chief's thread, Support's five rows).
    const chiefRow = log.getByText('Here is yesterday:', { exact: true });
    const supportRow = log.getByText('The deploy failed because the build step ran out of memory', { exact: false });
    await expect(chiefRow).toBeVisible();
    // The thread's box (the log's scrolling ancestor in the tab) and the page's own scroll. No restoration id is read: the
    // spec measures the same on a tree without the fix.
    const place = () =>
      page.evaluate(() => {
        const act = document.querySelector('#hub-main [data-activity]');
        let box = act?.querySelector('ol')?.parentElement ?? null;
        while (box && box !== act && getComputedStyle(box).overflowY !== 'auto') box = box.parentElement;
        if (box === act) box = null;
        let outer = act?.parentElement ?? null;
        while (outer && !/(auto|scroll)/.test(getComputedStyle(outer).overflowY)) outer = outer.parentElement;
        const dock = act?.querySelector(':scope > [data-say-dock]');
        const card = act?.querySelector('[data-ask-gate]')?.getBoundingClientRect();
        const bar = [...document.querySelectorAll('nav')].map((n) => n.getBoundingClientRect()).filter((r) => r.top > innerHeight / 2).sort((a, b) => a.top - b.top)[0];
        return {
          top: box?.scrollTop ?? 0,
          end: box ? box.scrollHeight - box.clientHeight : 0,
          // A waiting card taller than the box stands from its start (kit cardPlace): how far under the box's upper edge.
          tallCard: box && card && card.height > box.clientHeight ? card.top - box.getBoundingClientRect().top : null,
          outerTop: outer?.scrollTop ?? 0,
          outerEnd: outer ? outer.scrollHeight - outer.clientHeight : 0,
          dockBottom: dock?.getBoundingClientRect().bottom ?? 0,
          barTop: bar?.top ?? innerHeight,
        };
      });
    const go = (sel: string) => page.evaluate((h) => { location.hash = h; }, `#/bots?sel=${sel}&list=0`);
    const frames = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    // Another Bot (its own rows drawn, Chief's gone), read at a place of its own: its thread's start, and on a phone the
    // page scrolled up to the Bot's header.
    await go('c-atlas~a1b2c3d4e5f60718293a4b5c~support');
    await expect(supportRow).toBeAttached();
    await expect(chiefRow).toHaveCount(0);
    await frames();
    const read = await page.evaluate((up) => {
      const act = document.querySelector('#hub-main [data-activity]');
      let box = act?.querySelector('ol')?.parentElement ?? null;
      while (box && box !== act && getComputedStyle(box).overflowY !== 'auto') box = box.parentElement;
      if (box === act) box = null;
      if (box) box.scrollTop = 0;
      let outer = act?.parentElement ?? null;
      while (outer && !/(auto|scroll)/.test(getComputedStyle(outer).overflowY)) outer = outer.parentElement;
      if (up && outer) outer.scrollTop = 40;
      return { top: box?.scrollTop ?? -1, end: box ? box.scrollHeight - box.clientHeight : 0, outerTop: outer?.scrollTop ?? -1 };
    }, phone);
    // Wide, Support's thread overflows its short box, so its start is a place of its own (the case measured live); on a phone its
    // five rows may fit, and the page's own scroll is the moved place.
    if (!phone) expect(read.end, 'Support\'s thread overflows its box').toBeGreaterThan(100);
    expect(read.top, 'Support\'s reader is at its start').toBe(0);
    if (phone) expect(read.outerTop, 'and the page scrolled up to the header').toBe(40);
    await frames();
    // Back to Chief: its rows are already read, so they are drawn as the tab mounts.
    await go('c-atlas~a1b2c3d4e5f60718293a4b5c~chief');
    await expect(chiefRow).toBeAttached();
    await expect(supportRow).toHaveCount(0);
    // Settled: the thread's box has its height (the thread overflows it) and shows its end, or a waiting card taller than the box
    // from its start; on a phone the page is at its
    // end too and the chat box above the bottom bar. (Before the tab has its height, an empty box reads as "at the end".)
    const settled = (p: Awaited<ReturnType<typeof place>>) =>
      p.end > 100 && (p.tallCard === null ? p.end - p.top <= 24 : p.tallCard >= 0 && p.tallCard <= 9) && (!phone || (p.outerEnd - p.outerTop <= 2 && p.dockBottom <= p.barTop + 1));
    await expect.poll(async () => settled(await place()), { message: 'Chief opens at its end' }).toBe(true);
    // Still there after the router's own work: its scroll restoration runs once the route has rendered (~0.5 s measured live,
    // up to ~1 s on a loaded dev server) and once moved the thread for good ("Jump to newest" showing).
    await page.waitForTimeout(2000);
    await frames();
    const p = await place();
    expect(settled(p), `still at the end of the thread: ${JSON.stringify(p)}`).toBe(true);
    if (phone) {
      expect(p.outerEnd - p.outerTop, 'the page still at its end').toBeLessThanOrEqual(2);
      expect(p.dockBottom, 'the chat box above the bottom bar').toBeLessThanOrEqual(p.barTop + 1);
    }
    await expect(page.locator('#hub-main [data-say-dock]').getByRole('button', { name: /Jump to newest/ })).toHaveCount(0);
  });
}

// What grows above the tab after the page opened (the alert band, the Bot's header) moves the page's end. A browser without
// scroll anchoring keeps the old place and says nothing: the chat box went under the bottom bar by the grown height.
const pagePlace = (page: Page) =>
  page.evaluate(() => {
    const m = document.getElementById('hub-main')!;
    return { top: m.scrollTop, end: m.scrollHeight - m.clientHeight, off: Math.abs(m.scrollHeight - m.clientHeight - m.scrollTop) };
  });
/** Chief on a phone, opened at the page's end, in a browser that does no scroll anchoring. */
async function openPhone(page: Page) {
  await page.setViewportSize({ width: 390, height: 844 });
  await gotoHub(page, URL, { state: 'markdown' });
  await expect(page.locator('#hub-main [data-activity] ol').getByText('Here is yesterday:', { exact: true })).toBeVisible();
  await expect.poll(async () => { const p = await pagePlace(page); return p.end > 100 && p.off <= 2; }, { message: 'opened at its end' }).toBe(true);
  await page.evaluate(() => {
    document.getElementById('hub-main')!.style.overflowAnchor = 'none';
    // The Bot's pane, over its header: it stays through a change of tab.
    document.querySelector('#hub-main [data-activity]')!.parentElement!.parentElement!.setAttribute('data-spec-pane', '');
  });
}
/** A band drawn at the top of the Bot's pane; returns the page's place once it grew and two frames passed. */
async function growAbove(page: Page, px: number) {
  const before = (await pagePlace(page)).end;
  await page.evaluate((h) => {
    const band = document.createElement('div');
    band.style.height = `${h}px`;
    band.style.flex = 'none';
    document.querySelector('[data-spec-pane]')!.prepend(band);
  }, px);
  await expect.poll(async () => (await pagePlace(page)).end, { message: 'the page grew' }).toBeGreaterThan(before + px / 2);
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
}
test('at 390 px, content grown above the tab keeps the chat box above the bottom bar without scroll anchoring', async ({ page }) => {
  await openPhone(page);
  await growAbove(page, 120);
  await expect.poll(async () => (await pagePlace(page)).off, { message: 'the page is at its new end' }).toBeLessThanOrEqual(2);
});
for (const by of ['the wheel', 'no input (a screen reader, a scrollbar)'] as const) {
  test(`at 390 px, a reader who scrolled up by ${by} stays there when content grows above the tab`, async ({ page }) => {
    await openPhone(page);
    if (by === 'the wheel') {
      // Over the header, which the page scrolls (the thread under the pointer would take the wheel itself).
      await page.locator('#hub-main').getByRole('tab', { name: strings['activity.title'] }).hover();
      await page.mouse.wheel(0, -150);
    } else {
      await page.evaluate(() => { document.getElementById('hub-main')!.scrollTop -= 150; });
    }
    await expect.poll(async () => (await pagePlace(page)).off, { message: 'scrolled up' }).toBeGreaterThan(100);
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    const place = (await pagePlace(page)).top;
    await growAbove(page, 120);
    await growAbove(page, 80);
    expect((await pagePlace(page)).top, 'the reader\'s place').toBe(place);
  });
}
test('at 390 px, the tab once left no longer moves the page, whose outer box stays', async ({ page }) => {
  await openPhone(page);
  // By the address: no press ends the opening first, so an observer left behind would move the page.
  await page.evaluate((h) => { location.hash = h; }, `#${URL}&tab=work`);
  await expect(page.locator('#hub-main [data-activity]')).toHaveCount(0);
  await expect(page.locator('[data-spec-pane]'), 'the pane is the same one').toHaveCount(1);
  await page.evaluate(() => { document.getElementById('hub-main')!.scrollTop = 0; });
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  await growAbove(page, 900);
  const p = await pagePlace(page);
  expect(p.end, 'there is an end to go to').toBeGreaterThan(300);
  expect(p.top).toBe(0);
});
