// Playwright: Copy on every message, in the Bot chat and on the person's own messages in an AI chat. Measured: with a mouse it
// is hidden until the message is hovered or the keyboard is on it, on touch it always shows and is 44 px; it covers no words;
// it takes no room (each row is as tall as without it, also under the pointer).
import { type Page, expect, test } from '@playwright/test';
import { gotoHub } from '@app/e2e';

const BOT = '/bots?sel=c-atlas~a1b2c3d4e5f60718293a4b5c~chief&list=0';
const CHAT = '/ai/c/s-old?computer=atlas.00a1&realm=f1f1f1f1f1f1f1f1f1f1f1f1';
const PLACES = [
  ['a Bot chat', BOT, '[data-activity] li[data-copy-host]', 'rhythm'],
  ['an AI chat, own messages', CHAT, '[data-copy-host]', undefined],
] as const;

/** Each message's height, its Copy, and the words its icon touches; then the heights with every Copy taken out. The words are those
 *  that scroll with the messages: a message scrolled up lies behind the page's head and tabs, and its icon covers none of theirs. */
const measure = (page: Page, sel: string) => page.evaluate((q) => {
  const hosts = [...document.querySelectorAll<HTMLElement>(q)];
  const words: DOMRect[] = [];
  let scroller = hosts[0]!.parentElement!;
  while (scroller !== document.body && !/(auto|scroll)/.test(getComputedStyle(scroller).overflowY)) scroller = scroller.parentElement!;
  const stuck = (el: Element | null): boolean => !!el && el !== scroller && (/(sticky|fixed)/.test(getComputedStyle(el).position) || stuck(el.parentElement));
  const walk = document.createTreeWalker(scroller, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) {
    const n = walk.currentNode;
    if (!n.textContent?.trim() || n.parentElement!.closest('[data-message-copy]') || stuck(n.parentElement)) continue;
    const range = document.createRange();
    range.selectNodeContents(n);
    words.push(...[...range.getClientRects()].filter((r) => r.width > 1 && r.height > 1));
  }
  const over = (a: DOMRect, b: DOMRect) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
  const rows = hosts.map((el) => {
    const button = el.querySelector<HTMLElement>('[data-message-copy] button');
    const icon = button?.querySelector('svg')?.getBoundingClientRect();
    return {
      h: el.getBoundingClientRect().height,
      shown: button ? getComputedStyle(button).opacity === '1' : null,
      press: button ? { w: button.offsetWidth, h: button.offsetHeight } : null,
      covers: icon ? words.filter((w) => over(icon, w)).length : null,
    };
  });
  // The press areas of all the messages' Copies: a tap must mean one message.
  const presses = [...document.querySelectorAll<HTMLElement>('#hub-main [data-copy-host] [data-message-copy] button')].map((b) => b.getBoundingClientRect());
  const shared = presses.filter((a, i) => presses.some((b, j) => i !== j && over(a, b))).length;
  const copies = [...document.querySelectorAll<HTMLElement>('[data-message-copy]')].map((el) => ({ el, at: el.parentElement!, next: el.nextSibling }));
  for (const c of copies) c.el.remove();
  const without = hosts.map((el) => el.getBoundingClientRect().height);
  for (const c of copies) c.at.insertBefore(c.el, c.next);
  // A Copy beyond the messages' own box is cut off there, so it cannot lie on the head, the tabs or the message field outside it.
  const clips = scroller !== document.body && !scroller.querySelector('textarea, [contenteditable="true"], [role="tablist"]');
  return { rows, without, shared, clips };
}, sel);

for (const [name, url, sel, state] of PLACES) {
  test(`${name}, with a mouse: Copy shows on hover and on focus, covers nothing and moves nothing`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await gotoHub(page, url, state ? { state } : {});
    const messages = page.locator(sel);
    await expect(messages.first()).toBeVisible();
    await page.mouse.move(2, 2);
    const rest = await measure(page, sel);
    expect(rest.rows.length).toBeGreaterThan(1);
    expect(rest.clips, 'the messages scroll in a box of their own, which cuts Copy off at its edges').toBe(true);
    expect(rest.rows.map((r) => r.shown), 'hidden at rest').toEqual(rest.rows.map(() => false));
    expect(rest.rows.map((r) => r.covers), 'covers no words').toEqual(rest.rows.map(() => 0));
    expect(rest.rows.map((r) => r.h), 'each message is as tall as without it').toEqual(rest.without);
    const last = rest.rows.length - 1;
    await messages.nth(last).hover({ position: { x: 5, y: 5 } });
    const hovered = await measure(page, sel);
    expect(hovered.rows.map((r) => r.shown), 'only on the message under the pointer').toEqual(rest.rows.map((_, i) => i === last));
    expect(hovered.rows.map((r) => r.h), 'nothing moves on hover').toEqual(rest.rows.map((r) => r.h));
    await page.mouse.move(2, 2);
    await messages.first().locator('[data-message-copy] button').focus();
    expect((await measure(page, sel)).rows[0]!.shown, 'with the keyboard on it').toBe(true);
    // The drawing (not its button) stands on the edge of the words, the same for the person's message and for the answer.
    const edges = await page.evaluate((q) => {
      const left = (el: Element) => el.getBoundingClientRect().left;
      const off = [...document.querySelectorAll(q)].flatMap((el) => {
        const icon = el.querySelector('[data-message-copy="under"] svg path');
        // (Under the person's own words, which stand at the end, on that edge.)
        return icon ? [el.matches('[data-mine]') ? icon.getBoundingClientRect().right - el.getBoundingClientRect().right : left(icon) - left(el)] : [];
      });
      const feet = [...document.querySelectorAll('#hub-main button[aria-label="Copy"]:first-child')].filter((b) => !b.closest('[data-message-copy], figure, pre'));
      return { off: [...off, ...feet.map((b) => left(b.querySelector('svg path')!) - left(b.parentElement!))], under: off.length };
    }, sel);
    if (state) expect(edges.under, 'every message has its Copy under it').toBe(rest.rows.length);
    expect(edges.off.length).toBeGreaterThan(0);
    for (const px of edges.off) expect(Math.abs(px), 'px from the edge of the words').toBeLessThanOrEqual(1);
  });

  test(`${name}, on touch: Copy always shows, is 44 px to press and covers nothing`, async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    await gotoHub(page, url, state ? { state } : {});
    await expect(page.locator(sel).first()).toBeVisible();
    const { rows, without, shared, clips } = await measure(page, sel);
    expect(clips, 'the messages scroll in a box of their own, which cuts Copy off at its edges').toBe(true);
    expect(shared, 'no two messages\' Copies share a place to tap').toBe(0);
    expect(rows.map((r) => r.shown)).toEqual(rows.map(() => true));
    for (const r of rows) expect(Math.min(r.press!.w, r.press!.h)).toBeGreaterThanOrEqual(44);
    expect(rows.map((r) => r.covers)).toEqual(rows.map(() => 0));
    expect(rows.map((r) => r.h)).toEqual(without);
    // The size alone does not say who takes the tap: ask the page, just inside the four corners of each.
    const taken = await page.evaluate((q) => [...document.querySelectorAll<HTMLElement>(q)].flatMap((el, i) => {
      const button = el.querySelector<HTMLElement>('[data-message-copy] button')!;
      button.scrollIntoView({ block: 'center' });
      const b = button.getBoundingClientRect();
      return [[b.left + 3, b.top + 3], [b.right - 3, b.top + 3], [b.left + 3, b.bottom - 3], [b.right - 3, b.bottom - 3]]
        .filter(([x, y]) => !button.contains(document.elementFromPoint(x!, y!)))
        .map(([x, y]) => `message ${i}: ${Math.round(x! - b.left)},${Math.round(y! - b.top)}`);
    }), sel);
    expect(taken, 'the whole press area is the Copy\'s').toEqual([]);
    // Right under a person's Copy stands the logo of the Bot's reply: the icon as drawn (its box has an empty rim) keeps 8 px from it.
    const gaps = await page.evaluate((q) => [...document.querySelectorAll<HTMLElement>(q)].flatMap((el) => {
      const icon = el.querySelector('[data-message-copy="under"] svg path')?.getBoundingClientRect();
      const logo = el.nextElementSibling?.querySelector('svg[data-size="reply"]')?.getBoundingClientRect();
      return !el.querySelector('svg[data-size="reply"]') && icon && logo ? [logo.top - icon.bottom] : [];
    }), sel);
    if (state) expect(gaps.length).toBeGreaterThan(0);
    for (const gap of gaps) expect(gap).toBeGreaterThanOrEqual(8);
    // One edge: the icon's lines start where the message does (under the person's own words they end where those do).
    const off = await page.evaluate((q) => [...document.querySelectorAll<HTMLElement>(q)].flatMap((el) => {
      const copy = el.querySelector('[data-message-copy="under"]');
      if (!copy) return [];
      const [icon, box] = [copy.querySelector('svg path')!.getBoundingClientRect(), el.getBoundingClientRect()];
      return [Math.abs(el.matches('[data-mine]') ? icon.right - box.right : icon.left - box.left)];
    }), sel);
    // Under an answer in an AI chat Copy is the first control of the answer's foot.
    if (!state) off.push(...await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('#hub-main button[aria-label="Copy"]:first-child')]
      .filter((b) => !b.closest('[data-message-copy], figure, pre'))
      .map((b) => Math.abs(b.querySelector('svg path')!.getBoundingClientRect().left - b.parentElement!.getBoundingClientRect().left))));
    expect(off.length).toBeGreaterThan(0);
    for (const px of off) expect(px, 'px from the message\'s edge').toBeLessThanOrEqual(1);
    // Nothing of an icon reaches past the messages' box: one pixel is enough for it to scroll sideways, and an Arabic Hub opens so.
    const side = await page.locator(sel).first().evaluate((el) => {
      let box = el.parentElement!;
      while (box !== document.body && !/(auto|scroll)/.test(getComputedStyle(box).overflowY)) box = box.parentElement!;
      return box.scrollWidth - box.clientWidth;
    });
    expect(side, 'px the messages can be scrolled sideways').toBe(0);
    await ctx.close();
  });
}

/** Each message with files: where its Copy is, how many of the files' own buttons it reaches, and the places on those buttons that
 *  something else would take. A long file name puts the buttons on a line of their own, at the edge where Copy is: here the
 *  names are taken out and the buttons put there. */
const fileTaps = (page: Page) => page.evaluate(() => [...document.querySelectorAll<HTMLElement>('[data-activity] li[data-copy-host] > [data-message-copy]')].map((box) => {
  const copy = box.querySelector<HTMLElement>('button')!;
  const files = box.previousElementSibling as HTMLElement;
  for (const list of files.querySelectorAll<HTMLElement>('ul')) list.style.display = 'none';
  const buttons = [...files.querySelectorAll<HTMLElement>('button')].filter((b) => b.offsetWidth > 0);
  for (const b of buttons) b.parentElement!.style.justifyContent = 'flex-start';
  copy.scrollIntoView({ block: 'center' });
  const c = copy.getBoundingClientRect();
  const at = buttons.map((b) => ({ b, r: b.getBoundingClientRect() }));
  const icon = copy.querySelector('svg')!.getBoundingClientRect();
  return {
    meets: at.filter(({ r }) => r.left < c.right - 4 && c.left < r.right - 4 && r.top < c.bottom - 4 && c.top < r.bottom - 4).length,
    lost: at.flatMap(({ b, r }) => [[r.left + 3, r.top + 3], [r.right - 3, r.top + 3], [r.left + 3, r.bottom - 3], [r.right - 3, r.bottom - 3]]
      .filter(([x, y]) => !b.contains(document.elementFromPoint(x!, y!)))).length,
    icon: copy.contains(document.elementFromPoint(icon.left + icon.width / 2, icon.top + icon.height / 2)),
  };
}));

test('on touch, a file\'s own buttons keep their taps where Copy reaches them', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  const seen: Awaited<ReturnType<typeof fileTaps>> = [];
  // A person's message with files, then a reply of files only with a row close under it.
  for (const state of ['botFiles', 'botFileDeliveryUnknown']) {
    await gotoHub(page, BOT, { state });
    await expect(page.locator('[data-activity] li[data-copy-host] > [data-message-copy]').first()).toBeVisible();
    seen.push(...await fileTaps(page));
  }
  expect(seen.filter((r) => r.meets > 0).length, 'met under a message').toBeGreaterThan(1);
  expect(seen.map((r) => ({ lost: r.lost, icon: r.icon }))).toEqual(seen.map(() => ({ lost: 0, icon: true })));
  await ctx.close();
});

test('on touch, a link or a button in the last line of a message keeps its taps where Copy reaches it', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await gotoHub(page, BOT, { state: 'markdown' });
  await expect(page.locator('[data-activity] [data-presentation] ~ [data-message-copy]').first()).toBeVisible();
  // Each message gets one more line that starts with a control, as a reply that ends in a link or a code block's fold has it.
  const seen = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('[data-activity] [data-presentation] ~ [data-message-copy]')].flatMap((box) => {
    const copy = box.querySelector<HTMLElement>('button')!;
    const words = box.parentElement!.querySelector<HTMLElement>(':scope > [data-presentation]')!;
    return (['a', 'button'] as const).map((tag) => {
      const line = words.appendChild(document.createElement('div'));
      const own = line.appendChild(document.createElement(tag));
      own.textContent = 'control';
      copy.scrollIntoView({ block: 'center' });
      const c = copy.getBoundingClientRect();
      const r = own.getBoundingClientRect();
      const x = (Math.max(c.left, r.left) + Math.min(c.right, r.right)) / 2;
      const icon = copy.querySelector('svg')!.getBoundingClientRect();
      const out = {
        meets: c.top < r.bottom - 2 && c.left < r.right - 4 && r.left < c.right - 4,
        own: own.contains(document.elementFromPoint(x, r.bottom - 1.5)),
        icon: copy.contains(document.elementFromPoint(icon.left + icon.width / 2, icon.top + icon.height / 2)),
      };
      line.remove();
      return out;
    });
  }));
  const met = seen.filter((r) => r.meets);
  expect(met.length, 'Copy reaches into the last line').toBeGreaterThan(1);
  expect(met.map((r) => r.own)).toEqual(met.map(() => true));
  expect(seen.map((r) => r.icon)).toEqual(seen.map(() => true));
  await ctx.close();
});

test('on touch, a thread at its end shows the last message\'s Copy whole', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await gotoHub(page, BOT, { state: 'quietNoTasks' });
  const copy = page.locator('[data-activity] li[data-copy-host]:last-child [data-message-copy] button');
  await expect(copy).toBeVisible();
  const under = () => copy.evaluate((b) => {
    let box = b.parentElement!;
    while (box !== document.body && !/(auto|scroll)/.test(getComputedStyle(box).overflowY)) box = box.parentElement!;
    return { px: Math.round(b.getBoundingClientRect().bottom - box.getBoundingClientRect().bottom), more: box.scrollHeight - box.clientHeight };
  });
  expect((await under()).more, 'the thread is longer than its box, so its end has to be scrolled to').toBeGreaterThan(0);
  await expect.poll(async () => (await under()).px,'px of the press area under the thread\'s lower edge').toBeLessThanOrEqual(1);
  await ctx.close();
});

test('the archive: a person\'s sender line still ends at the message\'s end edge, and Copy makes no message taller', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await gotoHub(page, BOT, {});
  await page.getByRole('button', { name: 'Archive' }).click();
  const sel = '[role="dialog"] li[data-copy-host]';
  await expect(page.locator(sel).first()).toBeVisible();
  const own = await page.evaluate((q) => [...document.querySelectorAll<HTMLElement>(q)].flatMap((li) => {
    const line = li.firstElementChild as HTMLElement;
    if (getComputedStyle(line).justifyContent !== 'flex-end') return [];
    return [Math.round(li.getBoundingClientRect().right - line.children[1]!.getBoundingClientRect().right)];
  }), sel);
  expect(own.length).toBeGreaterThan(0);
  expect(own).toEqual(own.map(() => 0));
  const { rows, without } = await measure(page, sel);
  expect(rows.map((r) => r.h)).toEqual(without);
});
