// Playwright: places across the Hub where words were cut or stood in the wrong spot because their room was a few pixels
// short. Each is measured on its own page at the width where it happened; no picture is compared.
import { expect, type Locator, type Page } from '@playwright/test';
import { hubUrl, test } from '@app/e2e';

async function open(page: Page, width: number, path: string, opts: { state?: string; realm?: 'all'; lang?: 'en' | 'ar' } = {}) {
  await page.setViewportSize({ width, height: 900 });
  const url = new URL(hubUrl(path, { state: opts.state }));
  if (opts.realm) url.searchParams.set('fxrealm', opts.realm);
  if (opts.lang) url.searchParams.set('lang', opts.lang);
  await page.goto(url.toString());
  await page.locator('#hub-main').waitFor();
  await page.evaluate(() => document.fonts.ready);
}

/** The words of an element that its own box, or one round it up to `within`, cuts at a side: how many pixels are missing. */
const cutBy = (at: Locator, within: string) =>
  at.first().evaluate((el, sel) => {
    const range = document.createRange();
    range.selectNodeContents(el);
    const words = range.getBoundingClientRect();
    let most = 0;
    for (let box: Element | null = el; box; box = box.parentElement) {
      if (getComputedStyle(box).overflowX !== 'visible') {
        const b = box.getBoundingClientRect();
        most = Math.max(most, b.left - words.left, words.right - b.right);
      }
      if (box.matches(sel)) break;
    }
    return Math.round(most);
  }, within);

for (const [width, lang] of [[390, 'en'], [360, 'ar']] as const) {
  test(`phone ${width} ${lang}: the bar gives its room to the computer's name, Skills / SDK is a row of the account menu`, async ({ hubPageCoarse: page }) => {
    await open(page, width, '/home', { lang });
    const name = page.locator('header [class*="phoneChip"] [class*="computerName"]');
    await expect(name).toHaveText('atlas');
    expect(await cutBy(name, 'header'), 'the name is whole').toBe(0);
    // Not only this short name: there is room for one three times as long.
    await name.evaluate((el) => { el.textContent = 'atlas-build-01'; });
    expect(await cutBy(name, 'header'), 'a name of 14 letters is whole').toBe(0);
    await expect(page.locator('[data-hub-topbar-part="guide:links"]')).toHaveCount(0);
    await page.locator('header [class*="account"] button').click();
    await expect(page.locator('[role="menuitem"][href$="/guide#skills"]')).toBeVisible();
  });
}

for (const [width, touch] of [[1440, false], [390, true]] as const) {
  test(`${width}: "atlas is ready" has its words at the start, the drawing under Hide with the same end edge; the computer's card ends in its own padding`, async ({ hubPage, hubPageCoarse }) => {
    const page = touch ? hubPageCoarse : hubPage;
    await open(page, width, '/home', { state: 'newAccount', realm: 'all' });
    await page.locator('section').filter({ has: page.getByRole('heading', { name: 'Start here' }) }).getByRole('button', { name: /more|options|actions/i }).click();
    await page.getByRole('menuitem', { name: /^Hide/ }).click();
    const panel = page.locator('[aria-labelledby="home-welcome-lead"]');
    await panel.locator('[data-intro-picture] svg').waitFor();
    const at = await panel.evaluate((el) => {
      const box = (x: Element | null | undefined) => x!.getBoundingClientRect();
      const words = (x: Element | null) => {
        const range = document.createRange();
        range.selectNodeContents(x!);
        return range.getBoundingClientRect();
      };
      const hide = box([...el.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Hide'));
      const art = box(el.querySelector('[data-intro-picture] svg'));
      return { card: box(el), hide, art, lead: words(el.querySelector('#home-welcome-lead')).left, action: box(el.querySelector('[class*="actions"] :is(a, button)')).left };
    });
    expect(at.hide.top).toBeGreaterThanOrEqual(at.card.top);
    expect(at.hide.right).toBeLessThanOrEqual(at.card.right);
    expect(Math.abs(at.hide.right - at.art.right), 'the drawing ends where Hide ends').toBeLessThanOrEqual(2);
    expect(at.art.top - at.hide.bottom, 'air under Hide').toBeGreaterThanOrEqual(12);
    expect(Math.abs(at.lead - at.action), 'the words start where the buttons start').toBeLessThanOrEqual(2);
    if (!touch) return;
    // The card's side padding is its bottom padding: the link's touch room does not come on top.
    const foot = page.locator('[class*="widgetFoot"]').first();
    await foot.scrollIntoViewIfNeeded();
    const room = await foot.evaluate((el) => {
      const link = el.querySelector('a')!;
      const range = document.createRange();
      range.selectNodeContents(link);
      const words = range.getBoundingClientRect();
      const card = el.closest('section')!.getBoundingClientRect();
      return { bottom: card.bottom - words.bottom, side: words.left - card.left };
    });
    expect(room.bottom).toBeLessThanOrEqual(room.side + 6);
  });
}

test('phone: Home\'s ⋯ stands level with the title, with "What is Hoody?" under it and without', async ({ hubPageCoarse: page }) => {
  await open(page, 390, '/home', { state: 'newAccount' });
  const reopen = page.locator('[data-home-reopen][data-home-header]:visible');
  const place = () =>
    page.locator('#hub-main').evaluate((main) => {
      const more = [...main.querySelectorAll('[data-home-header] button[aria-haspopup]')].map((x) => x.getBoundingClientRect()).find((b) => b.width > 0)!;
      const title = main.querySelector('h1')!.getBoundingClientRect();
      return { top: Math.round(more.top - title.top), over: more.top < title.bottom && title.top < more.bottom };
    });
  await reopen.waitFor();
  const under = await place();
  await reopen.getByRole('button').click();
  await page.locator('[aria-labelledby="home-welcome-lead"]').waitFor();
  await expect(reopen).toHaveCount(0);
  const without = await place();
  expect(under.top, 'the same place in both').toBe(without.top);
  expect(Math.abs(under.top), 'at the top of the title').toBeLessThanOrEqual(8);
  expect(under.over).toBe(true);
});

test('phone: the SSH command stands whole on one line',async ({ hubPageCoarse: page }) => {
  await open(page, 390, '/computers?sel=atlas.00a1');
  const code = page.locator('#hub-main code', { hasText: /^ssh / }).first();
  await code.waitFor();
  const lines = await code.evaluate((el) => {
    const range = document.createRange();
    range.selectNodeContents(el);
    return new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size;
  });
  expect(lines).toBe(1);
});

test('phone, a purchase: the mark before "tick the box first" stands beside the words, not above them', async ({ hubPageCoarse: page }) => {
  await open(page, 390, '/billing?checkout=rent&item=mkt_sin_m&days=30');
  const reason = page.locator('footer [data-text-button]').filter({ hasText: /\S/ }).first();
  await reason.waitFor();
  const off = await reason.evaluate((el) => {
    const range = document.createRange();
    range.selectNodeContents(el);
    const words = range.getBoundingClientRect();
    const mark = el.parentElement!.querySelector(':scope > svg')!.getBoundingClientRect();
    return Math.abs((mark.top + mark.bottom) / 2 - (words.top + words.bottom) / 2);
  });
  expect(off, 'px between the middle of the mark and of the words').toBeLessThanOrEqual(3);
});

test('AI accounts, Hoody AI alone: how many Bots use it is never cut', async ({ hubPage: page }) => {
  await open(page, 1440, '/ai/models', { state: 'empty' });
  const count = page.locator('#hub-main td').filter({ hasText: /^\d+ Bots?$/ }).first();
  await count.waitFor();
  expect(await count.evaluate((el) => Math.max(...[el, ...el.querySelectorAll('*')].map((x) => x.scrollWidth - x.clientWidth)))).toBeLessThanOrEqual(1);
});

test('Email domains: how many addresses use a domain stands in the table beside the menu, and no cell is cut', async ({ hubPage: page }) => {
  await open(page, 1440, '/mail/domains');
  await page.locator('#hub-main th').filter({ hasText: /^Addresses$/ }).first().waitFor();
  const cut = await page.locator('#hub-main td').evaluateAll((all) =>
    all.filter((el) => Math.max(...[el, ...el.querySelectorAll('*')].map((x) => x.scrollWidth - x.clientWidth)) > 1).map((el) => el.textContent));
  expect(cut).toEqual([]);
});

test('Email addresses: a mailbox\'s storage stands in the table beside the menu, and no cell is cut', async ({ hubPage: page }) => {
  await open(page, 1440, '/mail/addresses');
  // Under "Delivers to": a mailbox delivers to its own storage, with how full it is below.
  await page.locator('#hub-main td').filter({ hasText: /^Its own storage\s*[\d.,]+\s[KMG]?i?B of [\d.,]+\s[KMG]?i?B$/ }).first().waitFor();
  const cut = await page.locator('#hub-main td').evaluateAll((all) =>
    all.filter((el) => Math.max(...[el, ...el.querySelectorAll('*')].map((x) => x.scrollWidth - x.clientWidth)) > 1).map((el) => el.textContent));
  expect(cut).toEqual([]);
});

test('Scripts beside an open one: a last word that wraps stands close under the line above it', async ({ hubPage: page }) => {
  await open(page, 1440, '/scripts?sel=atlas.00a1~weather.ts');
  await page.locator('#hub-main [class*="listMeta"]').first().waitFor();
  const gaps = await page.locator('#hub-main [class*="listMeta"]').evaluateAll((all) =>
    all.flatMap((line) => {
      const boxes = [...line.children].filter((x) => x.textContent?.trim()).map((x) => {
        const range = document.createRange();
        range.selectNodeContents(x);
        return range.getBoundingClientRect();
      });
      return boxes.slice(1).map((b, i) => b.top - boxes[i]!.bottom).filter((gap) => gap > 0).map(Math.round);
    }),
  );
  expect(gaps.length, 'some of these rows wrap').toBeGreaterThan(0);
  expect(Math.max(...gaps), `the free room between two lines of one row: ${gaps.join(', ')}`).toBeLessThanOrEqual(18);
});

test('VMs on an Arabic phone: a VM\'s size wraps and is never cut, and the number of CPUs stands after the memory', async ({ hubPageCoarse: page }) => {
  await open(page, 360, '/vms', { lang: 'ar' });
  const fields = page.locator('#hub-main [class*="listMeta"] > [class*="listItem"]');
  await fields.first().waitFor();
  const over = await fields.evaluateAll((all) => all.map((x) => x.scrollWidth - x.clientWidth));
  expect(over.every((n) => n <= 1), over.join(', ')).toBe(true);
  // "32 GB RAM · 8 CPUs" was drawn with the 8 right beside the 32 ("RAM · 8 32 GB"): read from the right, RAM comes before the 8.
  const at = await fields.filter({ hasText: /RAM · \u2066?8/ }).first().evaluate((el) => {
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      const text = walk.currentNode.textContent ?? '';
      const found = /RAM · \u2066?8/.exec(text);
      if (!found) continue;
      const left = (from: number, to: number) => {
        const range = document.createRange();
        range.setStart(walk.currentNode, from);
        range.setEnd(walk.currentNode, to);
        return range.getBoundingClientRect().left;
      };
      const end = found.index + found[0].length;
      return { ram: left(found.index, found.index + 3), count: left(end - 1, end) };
    }
    return null;
  });
  expect(at).not.toBeNull();
  expect(at!.count).toBeLessThan(at!.ram);
});

test('New Bot: the hidden code with the key ends at its frame', async ({ hubPage: page }) => {
  await open(page, 1440, '/bots?drawer=new&initial=c-atlas');
  const drawer = page.getByRole('dialog', { name: 'New Bot' });
  await drawer.locator('[data-sg-row]', { hasText: 'Public link' }).locator('span[aria-hidden="true"]').first().click();
  await drawer.getByRole('button', { name: 'Create Bot' }).click();
  const code = page.locator('[data-concealed]');
  await code.waitFor();
  const out = await code.evaluate((el) => {
    const frame = el.closest('[class*="secretBox"]')!;
    const f = frame.getBoundingClientRect();
    const c = el.getBoundingClientRect();
    return { past: Math.round(Math.max(f.left - c.left, c.right - f.right, f.top - c.top, c.bottom - f.bottom)), cut: getComputedStyle(frame).overflowX };
  });
  expect(out.past).toBeLessThanOrEqual(0);
  expect(out.cut).not.toBe('visible');
});
