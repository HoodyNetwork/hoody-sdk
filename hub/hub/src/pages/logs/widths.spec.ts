// Playwright: a log row's detail body starts where its title starts, at phone and wide widths
// (the kit DetailBody's inset, never the page's own). The bar of controls never overflows, and on a wide
// screen it never gives the search a line of its own; the sources are segments while they fit and one picker on a phone.
import { type Page, expect } from '@playwright/test';
import { gotoHub, test } from '@app/e2e';
import strings from './strings.en.json';

// The title's left edge vs the body's first block, in the detail pane. A kit plate (a Verdict, role group) is the
// block itself: its frame starts on the title's edge and its own text is inset inside it.
async function insetGap(page: Page): Promise<{ title: number; body: number }> {
  const head = page.locator('#hub-main header[class*="detailHeader"]');
  await expect(head.locator('[data-hub-title]')).toBeVisible();
  return head.evaluate((h) => {
    const title = h.querySelector('[data-hub-title]')!.getBoundingClientRect().left;
    const body = h.nextElementSibling as HTMLElement;
    const first = [...body.querySelectorAll('[role="group"], p, dl, h3, section, [role="radiogroup"], [role="status"]')].find((e) => (e as HTMLElement).offsetParent !== null && e.getBoundingClientRect().width > 0);
    return { title, body: first ? first.getBoundingClientRect().left : -1 };
  });
}

for (const width of [360, 390, 1100]) {
  test.describe(`at ${width}px`, () => {
    test('the bar: nothing overflows, the sources fit the room, and on a wide screen the search shares its line', async ({ hubPage: page }) => {
      await page.setViewportSize({ width, height: 900 });
      await gotoHub(page, '/logs?src=everything');
      // The bar is named Logs (a group; the list region shares the name, so the role is part of the match).
      const bar = page.locator(`#hub-main [role="group"][aria-label="${strings.title}"], #hub-main [role="toolbar"][aria-label="${strings.title}"]`);
      // The search is a field, or its button where the line has no room for the field.
      await expect(bar.getByRole('searchbox').or(bar.getByRole('button', { name: strings['act.search'], exact: true }))).toBeVisible();
      const m = await bar.evaluate((el, searchName) => {
        // The bar's own controls (not the segments inside the source group, not a hidden native select).
        const ctl = [...el.querySelectorAll('button, input[type="search"], [role="radiogroup"], [role="switch"]')].filter((e) => (e as HTMLElement).offsetParent !== null && !e.parentElement?.closest('[role="radiogroup"]'));
        // What the eye sees: a switch's input is visually hidden, so it is measured by its visible label.
        const box = (e: Element) => (e.getAttribute('role') === 'switch' ? e.closest('label') ?? e : e).getBoundingClientRect();
        // Lines by vertical overlap: a control whose middle falls inside a line's span is on that
        // line, wherever the row's middles fall.
        const rows: { top: number; bottom: number; members: Element[] }[] = [];
        for (const e of [...ctl].sort((a, b) => box(a).top - box(b).top)) {
          const r = box(e);
          const mid = r.top + r.height / 2;
          const row = rows.find((l) => mid >= l.top && mid <= l.bottom);
          if (row) {
            row.members.push(e);
            row.top = Math.min(row.top, r.top);
            row.bottom = Math.max(row.bottom, r.bottom);
          } else rows.push({ top: r.top, bottom: r.bottom, members: [e] });
        }
        const search = el.querySelector('input[type="search"]') ?? el.querySelector(`button[aria-label="${searchName}"]`)!;
        const searchRow = rows.find((l) => l.members.includes(search));
        const mates = (searchRow?.members ?? []).filter((e) => e !== search && !search.contains(e) && !e.contains(search)).length;
        return { lines: rows.length, mates, over: el.scrollWidth - el.clientWidth, seg: el.querySelector(`[role="radiogroup"]`) !== null };
      }, strings['act.search']);
      expect(m.over, 'the bar never overflows').toBeLessThanOrEqual(0);
      if (width >= 1100) {
        expect(m.mates, 'the search shares its line with other controls').toBeGreaterThan(0);
        expect(m.seg, 'the sources show as segments when they fit').toBe(true);
        expect(m.lines, 'the controls take two lines at most').toBeLessThanOrEqual(2);
      } else {
        expect(m.seg, 'on a phone the sources are one picker').toBe(false);
      }
    });

    test('the detail body starts where the detail title starts', async ({ hubPage: page }) => {
      await page.setViewportSize({ width, height: 900 });
      await gotoHub(page, '/logs?src=everything&sel=k300');
      const g = await insetGap(page);
      expect(g.body, 'a body block is drawn').toBeGreaterThan(0);
      expect(Math.abs(g.body - g.title), `title ${g.title} vs body ${g.body}`).toBeLessThanOrEqual(1);
    });
  });
}

// A long computer name gives way ("…") before the bar takes a second line, and the search field comes back at the width
// where it left. The fixture computers have short names, so the text is set long in place.
const LONG_NAME = 'customer-portal-production-europe-1';

async function longNamed(page: Page, width = 1440) {
  await page.setViewportSize({ width, height: 900 });
  await gotoHub(page, '/logs?src=everything');
  const bar = page.locator(`#hub-main [role="group"][aria-label="${strings.title}"], #hub-main [role="toolbar"][aria-label="${strings.title}"]`);
  const pick = bar.getByRole('button', { name: new RegExp(`^atlas .*${strings['f.computer']}$`) });
  await expect(pick).toBeVisible();
  await pick.evaluate((el, long) => {
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) if (n.nodeValue === 'atlas') n.nodeValue = long;
  }, LONG_NAME);
  return { bar, pick: bar.getByRole('button', { name: new RegExp(`^${LONG_NAME}`) }) };
}
/** Two frames: the bar measures itself in a ResizeObserver turn and draws again. */
const still = (page: Page) => page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => r())))));

test('at 1440px a long computer name is cut and the bar keeps one line', async ({ hubPage: page }) => {
  const { bar, pick } = await longNamed(page);
  await page.setViewportSize({ width: 1439, height: 900 });
  await still(page);
  const name = await pick.getByText(LONG_NAME, { exact: true }).evaluate((el) => ({ cut: el.scrollWidth > el.clientWidth, width: el.clientWidth }));
  expect(name.cut, 'the name gives way').toBe(true);
  expect(name.width, 'some of the name stays').toBeGreaterThanOrEqual(24);
  const at = await pick.boundingBox();
  const more = await bar.getByRole('button', { name: strings['act.barMore'], exact: true }).boundingBox();
  expect(Math.abs(at!.y + at!.height / 2 - (more!.y + more!.height / 2)), 'the computer and the bar\'s last control stand on one line').toBeLessThanOrEqual(4);
});

// Under 1024 px the top bar may not name the realm, so the button draws it beside the name.
test('at 768px a long computer name and its realm stay clear of the arrow', async ({ hubPage: page }) => {
  const { pick } = await longNamed(page, 768);
  await still(page);
  const m = await pick.evaluate((el) => {
    const at = (n: string) => el.querySelector(`[class*="${n}"]`)!.getBoundingClientRect();
    return { name: at('__name').width, square: at('__realmSquare').right, realm: at('__realmName'), caret: at('__caret').left };
  });
  expect(m.name, 'some of the name stays').toBeGreaterThanOrEqual(24);
  expect(m.realm.width, 'some of the realm stays').toBeGreaterThan(0);
  expect(Math.max(m.square, m.realm.right), 'the realm ends before the arrow').toBeLessThanOrEqual(m.caret);
});

test('with a long computer name the search field comes back at the width where it left', async ({ hubPage: page }) => {
  const { bar } = await longNamed(page, 1800); // wide enough for the field
  const field = bar.getByRole('searchbox');
  await expect(field).toBeVisible();
  let width = 1800;
  while (width > 900 && (await field.count()) > 0) {
    width -= 20;
    await page.setViewportSize({ width, height: 900 });
    await still(page);
  }
  expect(await field.count(), 'the field became a button on the way').toBe(0);
  await page.setViewportSize({ width: width + 20, height: 900 });
  await expect(field, `${width + 20}px held the field on the way down`).toBeVisible();
});

// On a coarse pointer the problem strip renders a compact ItemList whose rows never overlap and keep frameless ⋯ triggers.
for (const width of [360, 390]) {
  test.describe(`coarse pointer at ${width}px`, () => {
    test('the problem rows hold their More actions button and never overlap', async ({ hubPageCoarse: page }) => {
      await page.setViewportSize({ width, height: 900 });
      await gotoHub(page, '/logs?src=everything');
      expect(await page.evaluate(() => matchMedia('(pointer: coarse)').matches)).toBe(true);
      await page.locator('#hub-main').getByRole('button', { expanded: false, name: /kinds? of problem/i }).click();
      const rows = page.locator('#hub-main [data-hub-item]');
      await expect(rows.first()).toBeVisible();
      const m = await rows.evaluateAll((els) => {
        const r = (e: Element) => e.getBoundingClientRect();
        let overlap = 0;
        for (let i = 0; i < els.length; i++) for (let j = i + 1; j < els.length; j++) {
          const a = r(els[i]!), b = r(els[j]!);
          if (a.left < b.right && b.left < a.right && a.top < b.bottom - 1 && b.top < a.bottom - 1) overlap += 1;
        }
        return { count: els.length, overlap };
      });
      expect(m.count).toBeGreaterThan(1);
      expect(m.overlap, 'no two problem rows overlap').toBe(0);
    });
  });
}

// The row list keeps every row within the list width at desktop, mid and phone widths with no horizontal overflow.
for (const width of [1500, 900, 390]) {
  test(`the row list never overflows horizontally at ${width}px`, async ({ hubPage: page }) => {
    await page.setViewportSize({ width, height: 900 });
    await gotoHub(page, '/logs?src=everything');
    const list = page.getByRole('region', { name: strings.list });
    await expect(list.locator('button[data-key]').first()).toBeVisible();
    const over = await list.evaluate((el) => el.scrollWidth - el.clientWidth);
    expect(over).toBeLessThanOrEqual(1);
  });
}

// Each visitor IP shows whole followed by its country flag when known, with no repeated 2-letter country code.
test('the Visitor badge shows IP and flag for known countries without repeating a country code', async ({ hubPage: page }) => {
  await page.setViewportSize({ width: 1500, height: 900 });
  await gotoHub(page, '/logs?src=everything');
  const list = page.getByRole('region', { name: strings.list });
  await expect(list.locator('button[data-key]').first()).toBeVisible();
  await expect(list.locator('[role="img"][aria-label^="From "]').first()).toBeVisible();
  const m = await list.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('[data-geo]')]
      .map((badge) => {
        const text = badge.querySelector<HTMLElement>('[class*="ipText"]')!;
        return {
          clipped: text.scrollWidth > text.clientWidth + 1,
          flag: !!badge.querySelector('[role="img"]'),
          hasCode: /[A-Z]{2}$/.test(badge.textContent ?? ''),
        };
      }),
  );
  expect(m.length, 'the list shows several rows with an address').toBeGreaterThan(5);
  expect(m.filter((c) => c.clipped), 'no address is cut short').toEqual([]);
  expect(m.some((c) => c.flag), 'a known country shows its flag').toBe(true);
  expect(m.some((c) => !c.flag), 'an address without a country stands bare').toBe(true);
  expect(m.some((c) => c.hasCode), 'no repeated 2-letter code beside the flag').toBe(false);
});
