// Playwright: an approval on a phone is read before it can be allowed. Measured before this on hoody.com and in the sample, at four
// phone sizes: the page opened at the end of the thread, "Allow once" in the middle of the screen and the command it allows above
// the edge or under a bar. Here, by what is really on top at each line (elementFromPoint), in the Bot's own chat and in an opened
// task, with a short and a long command, in English and in Arabic:
//   - as the page opens, as Show brings the card, and as the card arrives while the page is open, the whole command is on screen, or
//     its first lines with "Show all (24 lines)" under them, above "Allow once";
//   - "Allow once" is never on screen while a line of the command above it is not, and says how many lines are folded away: its first
//     tap shows them, only the next one allows;
//   - a reader who has moved down to the buttons is left there, and one who writes keeps the chat box.
import { expect, test, type Page } from '@playwright/test';
import { hubUrl, noSideScroll } from '@app/e2e';
import conv from '@kit/agent/Conversation.strings.en.json';
import strings from './strings.en.json';

const SIZES = [[390, 664], [390, 844], [360, 640], [412, 780]] as const;
const BOT = '/bots?sel=c-atlas~a1b2c3d4e5f60718293a4b5c~chief';
const LINES = Array.from({ length: 24 }, (_, i) => `site/part-${String(i + 1).padStart(2, '0')}`);
/** What the Bot's own read says of its approval, as fixtures.ts has it: one line, cut after 300 characters. The whole command is in
 *  the answer of its session (the states waitingApprove and waitingApproveLong). */
interface Asked { id: string; summary: string; cut?: true }
const SHORT_GATE: Asked = { id: 'gate-1', summary: 'bash: npm install && npm run build' };
const LONG_GATE: Asked = { id: 'gate-24', summary: `${`bash: ${LINES.map((x) => `mkdir -p ${x}`).join(' ')}`.slice(0, 300)}…`, cut: true };
/** What each place asks to run in the sample, by the words that name it. */
const SHORT = { chat: ['npm install', 'npm run build'], task: ['deploy.sh staging'] } as const;
type Place = 'chat' | 'task';

test.use({ hasTouch: true, isMobile: true, reducedMotion: 'reduce' });

const card = (page: Page) => page.locator('#hub-main [data-card-end] [data-ask-gate], [role="dialog"] [data-gate-wrap] [data-ask-gate]');
const allow = (page: Page) => card(page).locator('button[aria-keyshortcuts="Y"]');

async function open(page: Page, place: Place, size: readonly [number, number], opts: { long?: boolean; lang?: string; state?: string } = {}) {
  await page.setViewportSize({ width: size[0], height: size[1] });
  const at = new URL(hubUrl(place === 'chat' ? BOT : `${BOT}&tab=work&wsel=s-wait`, { state: place === 'task' ? 'tasksWaiting' : opts.state ?? (opts.long ? 'waitingApproveLong' : 'waitingApprove') }));
  if (opts.lang) at.searchParams.set('lang', opts.lang);
  if (opts.long && place === 'task') at.searchParams.set('askfx', 'approveLong');
  await page.goto('about:blank');
  await page.goto(at.href);
  await expect(card(page)).toBeVisible();
  // The whole command is read before anything can be allowed.
  await expect(allow(page)).toBeEnabled();
  await stands(page);
}

/** The card has come to rest: the same place five times, 100 ms apart. */
async function stands(page: Page) {
  await page.waitForTimeout(400);
  await card(page).evaluate(async (el) => {
    let same = 0;
    for (let was = Number.NaN, i = 0; same < 5 && i < 60; i += 1) {
      await new Promise((r) => setTimeout(r, 100));
      const now = el.getBoundingClientRect().top;
      same = now === was ? same + 1 : 0;
      was = now;
    }
  });
}

/** The Bot asks something else, or nothing, and none of its tasks asks: put into the page's own store (found from the page's root, as
 *  activity.line.spec.ts does). A task's request would stand in Messages in the place of the Bot's own. What was put there stays:
 *  the sample, read again a moment later, would bring its own requests back. */
const gate = (page: Page, asked: Asked | null) => page.evaluate((what) => {
  interface Client { getQueryCache(): { findAll(): { queryKey: unknown[]; state: { data: unknown }; fetch: () => Promise<unknown> }[] }; setQueryData(k: unknown[], d: unknown): void }
  interface Fiber { memoizedProps?: { client?: Client } | null; child?: Fiber | null; sibling?: Fiber | null }
  const next = what === null ? null : { ...what, generation: 2, type: 'confirm', tool: null, advanced: null, session: 'sess-chief' };
  const put = (v: unknown, deep: number): unknown => {
    if (!v || typeof v !== 'object' || deep > 4) return v;
    if (Array.isArray(v)) return v.some((x) => !!x && typeof x === 'object' && 'asks' in x) ? v.map((x: object) => ({ ...x, asks: [] })) : v;
    const o = v as Record<string, unknown>;
    if ('gate' in o && String(o['key']).endsWith('~chief')) return { ...o, gate: next };
    let out = o;
    for (const [k, x] of Object.entries(o)) {
      const n = put(x, deep + 1);
      if (n !== x) out = { ...out, [k]: n };
    }
    return out;
  };
  let client: Client | undefined;
  for (const el of [document.body, ...document.body.querySelectorAll('*')]) {
    const key = Object.keys(el).find((k) => k.startsWith('__reactContainer$'));
    const todo: Fiber[] = key ? [(el as unknown as Record<string, Fiber>)[key]!] : [];
    while (todo.length && !client) {
      const f = todo.pop()!;
      if (typeof f.memoizedProps?.client?.getQueryCache === 'function') client = f.memoizedProps.client;
      if (f.sibling) todo.push(f.sibling);
      if (f.child) todo.push(f.child);
    }
    if (client) break;
  }
  if (!client) throw new Error('the page\'s store was not found');
  let changed = 0;
  for (const q of client.getQueryCache().findAll()) {
    const v = put(q.state.data, 0);
    if (v !== q.state.data) { client.setQueryData(q.queryKey, v); q.fetch = () => Promise.resolve(q.state.data); changed += 1; }
  }
  if (!changed) throw new Error('no Bot in the page\'s store takes a request');
}, asked);

interface Seen { shown: string[]; hidden: string[]; folded: string[]; allow: boolean; more: string | null; focus: boolean; at: string }
/** Each part of the command by whether it is really on top on screen, or under the card's fold; and whether any of Allow once is. */
const look = (page: Page, words: readonly string[]): Promise<Seen> => card(page).evaluate((el, asked) => {
  const top = (x: number, y: number, box: Element) => {
    const at = x >= 0 && y >= 0 && x < innerWidth && y < innerHeight ? document.elementFromPoint(x, y) : null;
    return !!at && (box === at || box.contains(at));
  };
  const out = { shown: [] as string[], hidden: [] as string[], folded: [] as string[] };
  // The card's text as one, with where each piece begins: a command is drawn in many pieces (its colours).
  const pieces: { n: Node; from: number }[] = [];
  let all = '';
  const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    pieces.push({ n, from: all.length });
    all += n.textContent ?? '';
  }
  const pieceAt = (i: number) => pieces.filter((p) => p.from <= i).at(-1)!;
  for (const word of asked) {
    const from = all.indexOf(word);
    if (from < 0) throw new Error(`not on the card: ${word}`);
    const range = document.createRange();
    const a = pieceAt(from);
    const z = pieceAt(from + word.length - 1);
    range.setStart(a.n, from - a.from);
    range.setEnd(z.n, from + word.length - z.from);
    const rects = [...range.getClientRects()];
    const block = a.n.parentElement!.closest('[data-folded] pre, [data-folded] > *')?.getBoundingClientRect();
    if (block && rects.some((r) => r.top >= block.bottom - 1)) out.folded.push(word);
    else out[rects.every((r) => top(r.left + r.width / 2, r.top + r.height / 2, el)) ? 'shown' : 'hidden'].push(word);
  }
  const button = el.querySelector('button[aria-keyshortcuts="Y"]')!;
  const b = button.getBoundingClientRect();
  const more = el.querySelector('[data-folded]')?.nextElementSibling;
  const m = more?.getBoundingClientRect();
  return {
    ...out,
    allow: [2, b.height / 2, b.height - 2].some((y) => top(b.left + b.width / 2, b.top + y, button)),
    more: more && m && top(m.left + m.width / 2, m.top + m.height / 2, more) ? (more.textContent ?? '') : null,
    focus: document.activeElement === button,
    // For the message of a red run: the card, the way to the rest and Allow once, from the screen's top.
    at: `screen ${innerHeight}, card ${Math.round(el.getBoundingClientRect().top)} to ${Math.round(el.getBoundingClientRect().bottom)}, Show all ${m ? `${Math.round(m.top)} to ${Math.round(m.bottom)}` : 'none'}, Allow once ${Math.round(b.top)} to ${Math.round(b.bottom)}`,
  };
}, words);

/** The rule at any moment: the button is on screen only with all of the command that is not under the fold. */
const fair = (s: Seen) => !s.allow || (s.hidden.length === 0 && (s.folded.length === 0 || s.more !== null));

async function reads(page: Page, words: readonly string[], what: string, lang?: string) {
  const s = await look(page, words);
  expect(fair(s), `${what}: Allow once only with its command: ${JSON.stringify(s)}`).toBe(true);
  expect(s.hidden, `${what}: every line of the command that is not folded is on screen`).toEqual([]);
  expect(s.focus, `${what}: the keyboard is not on Allow once`).toBe(false);
  if (words.length > 9) {
    // At most eight, fewer on a low screen (LineFold.tsx), never fewer than three.
    expect(s.shown.length, `${what}: its first lines (${s.at})`).toBeGreaterThanOrEqual(3);
    expect(s.shown, `${what}: its first lines, in order (${s.at})`).toEqual(words.slice(0, Math.min(8, s.shown.length)));
    expect(s.more ?? '', `${what}: and the way to the rest (${s.at})`).toContain('24');
    if (!lang) expect(s.more).toBe('Show all (24 lines)');
  }
}

for (const place of ['chat', 'task'] as const) for (const long of [false, true]) for (const lang of ['', 'ar']) {
  test(`${place}, a ${long ? 'long' : 'short'} command${lang ? ', Arabic' : ''}: it is on screen above Allow once as the page opens, at four phone sizes`, async ({ page }) => {
    test.setTimeout(120_000);
    const words = long ? LINES : SHORT[place];
    for (const size of SIZES) {
      const what = `${place} ${size.join('x')}`;
      await open(page, place, size, { long, lang });
      await reads(page, words, what, lang);
      await noSideScroll(page);
      // The two answers share a row between Show all and the wider choices.
      const order = await card(page).evaluate((el) => {
        const fold = el.querySelector('[data-folded]')?.nextElementSibling?.getBoundingClientRect();
        const b = [...el.querySelectorAll('button')].map((x) => x.getBoundingClientRect());
        const y = el.querySelector('button[aria-keyshortcuts="Y"]')!.getBoundingClientRect();
        const n = el.querySelector('button[aria-keyshortcuts="N"]')!.getBoundingClientRect();
        const wider = [...el.querySelectorAll('button[data-allows]:not([aria-keyshortcuts])')].map((x) => x.getBoundingClientRect().top);
        return { fold: !fold || fold.bottom <= y.top, deny: y.top === n.top && y.bottom === n.bottom, wider: wider.every((t) => t >= n.bottom), buttons: b.length };
      });
      expect(order, `${what}: Show all, Allow once beside Deny, then what allows more`).toMatchObject({ fold: true, deny: true, wider: true });
    }
  });
}

/** The waiting card against the part of its thread that is on screen: `fits` when that part has room for the whole card. */
const standsIn = (page: Page) => card(page).evaluate((el) => {
  let top = 0;
  let bottom = innerHeight;
  for (let p = el.parentElement; p; p = p.parentElement) {
    if (!/(auto|scroll)/.test(getComputedStyle(p).overflowY)) continue;
    const box = p.getBoundingClientRect();
    top = Math.max(top, box.top);
    bottom = Math.min(bottom, box.bottom);
  }
  const c = el.getBoundingClientRect();
  const heading = el.querySelector('h3')!.getBoundingClientRect().top;
  const answers = Math.max(...['Y', 'N'].map((key) => el.querySelector(`button[aria-keyshortcuts="${key}"]`)!.getBoundingClientRect().bottom));
  const asks = (el.clientWidth < 600 ? answers : c.bottom) - heading;
  const cut = (px: number) => Math.max(0, Math.round(px));
  return { fits: c.height <= bottom - top, wide: el.clientWidth >= 600, asks: asks + 8 <= bottom - top, above: cut(top - c.top), below: cut(c.bottom - bottom), from: Math.round(c.top - top) };
});
// The card grows a moment after the page opens, when its whole command has come, and the thread gets a new height for a tall one: it
// stood where the first height had put it, cut at the lower edge with its buttons off the screen.
for (const [name, touch] of [['a phone', true], ['a desktop window', false]] as const) test.describe(name, () => {
  test.use({ hasTouch: touch, isMobile: touch });
  test('chat: a card stands whole where it fits, else from heading through both answers where possible, else from its start', async ({ page }) => {
    test.setTimeout(180_000);
    const whole: string[] = [];
    const wide = touch ? [] : [[1440, 900, 'waitingApprove'], [1440, 900, 'waitingApproveLong'], [1024, 700, 'waitingApprove']] as const;
    for (const [w, h, state] of [...SIZES.map((s) => [...s, 'waitingApprove'] as const), [390, 844, 'rhythm'], [390, 1300, 'waitingApprove'], [390, 1300, 'waitingApproveLong'], ...wide] as const) {
      const what = `${w}x${h} ${state}`;
      await open(page, 'chat', [w, h], { state });
      const at = await standsIn(page);
      if (at.fits || at.asks) {
        if (at.fits || at.wide) expect(at.below, what).toBe(0);
        if (at.fits) expect(at.above, what).toBe(0);
        await expect(card(page).locator('button[aria-keyshortcuts="N"]'), what).toBeInViewport({ ratio: 1 });
        await expect(card(page).getByRole('heading', { level: 3 }), what).toBeInViewport({ ratio: 1 });
        await expect(allow(page), what).toBeInViewport({ ratio: 1 });
        whole.push(what);
      } else {
        expect(at.above, what).toBe(0);
        expect(at.from, `${what}: from its start`).toBeLessThanOrEqual(24);
      }
    }
    // Here there is room on every kind of screen.
    expect(whole).toEqual(expect.arrayContaining(['390x844 waitingApprove', '390x844 rhythm', '390x1300 waitingApprove', '390x1300 waitingApproveLong']));
  });
});
// The tests above run without motion, and so never saw this: the card's entrance drew it 4 px lower, which made the thread 4 px longer.
// As the entrance ended the browser cut the scroll by them, and with the whole command 23 px higher in the same moment (a slow
// processor) that read as the reader leaving the end: the card stayed cut, its buttons under the edge.
test.describe('with motion', () => {
  test.use({ reducedMotion: 'no-preference' });
  test('chat: the entrance of the waiting card adds nothing to the length of its thread', async ({ page }) => {
    await open(page, 'chat', [390, 844]);
    const [enters, stood] = await card(page).evaluate((el) => {
      let box = el.parentElement!;
      while (box !== document.body && !/(auto|scroll)/.test(getComputedStyle(box).overflowY)) box = box.parentElement!;
      el.style.animation = 'none';
      const rest = box.scrollHeight;
      el.style.animation = '';
      const run = el.getAnimations().at(0);
      if (!run) throw new Error('the card has no entrance');
      run.pause();
      run.currentTime = 0;
      return [box.scrollHeight, rest];
    });
    expect(enters).toBe(stood);
  });
});

test('chat: an approval that arrives while the page is open shows its command first, at four phone sizes', async ({ page }) => {
  test.setTimeout(120_000);
  for (const size of SIZES) for (const long of [false, true]) {
    await open(page, 'chat', size, { long });
    await gate(page, null);
    await expect(card(page)).toHaveCount(0);
    // The page stands at its end, on the chat box, when the next one comes.
    await expect(page.getByRole('textbox', { name: strings['say.label'] })).toBeInViewport({ ratio: 1 });
    await gate(page, long ? LONG_GATE : SHORT_GATE);
    await expect(card(page)).toBeVisible();
    await stands(page);
    await reads(page, long ? LINES : SHORT.chat, `arrives ${size.join('x')}`);
  }
});

for (const place of ['chat', 'task'] as const) {
  test(`${place}: Show brings the command, not the buttons, at four phone sizes`, async ({ page }) => {
    test.setTimeout(120_000);
    for (const size of SIZES) {
      await open(page, place, size, { long: true });
      // The conversation's own bar: behind an open task the Tasks tab names the request in a line of its own.
      const bar = page.locator(place === 'task' ? '[role="dialog"] [data-needs-bar]' : '[data-needs-bar]');
      // At the very end of the page and of the thread the card's start is above the edge and its buttons are in sight: nothing
      // names it a second time.
      await card(page).evaluate((el) => {
        for (let p: HTMLElement | null = el.parentElement; p; p = p.parentElement) if (/(auto|scroll)/.test(getComputedStyle(p).overflowY)) p.scrollTop = p.scrollHeight;
      });
      await stands(page);
      await expect(bar, `at the end ${size.join('x')}`).toHaveCount(0);
      // Up at the oldest messages, the page still on the chat box: how much of the card is left in sight.
      const left = await card(page).evaluate((el) => {
        let p = el.parentElement!;
        while (!/(auto|scroll)/.test(getComputedStyle(p).overflowY)) p = p.parentElement!;
        p.scrollTop = 0;
        const a = p.getBoundingClientRect(), b = el.getBoundingClientRect();
        return Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      });
      const show = bar.getByRole('button', { name: 'Show', exact: true });
      if (place === 'task' && left >= 100) {
        // A short task: its card starts on the first screen, so nothing has to bring it.
        await stands(page);
        await expect(bar).toHaveCount(0);
        continue;
      }
      await expect(show).toBeVisible();
      await show.tap();
      await stands(page);
      await reads(page, LINES, `Show ${place} ${size.join('x')}`);
      await expect(bar).toHaveCount(0);
    }
  });

  test(`${place}: Show all opens the rest in place, and a reader who has moved down to the buttons is left there`, async ({ page }) => {
    await open(page, place, [390, 664], { long: true });
    await card(page).getByRole('button', { name: 'Show all (24 lines)' }).tap();
    await stands(page);
    const s = await look(page, LINES);
    expect(s.folded).toEqual([]);
    expect(s.shown.slice(0, 5), 'the beginning has not moved away').toEqual(LINES.slice(0, 5));
    expect(fair(s), JSON.stringify(s)).toBe(true);
    await allow(page).evaluate((el) => el.scrollIntoView({ block: 'center' }));
    await stands(page);
    const at = (await allow(page).boundingBox())!.y;
    await page.setViewportSize({ width: 390, height: 650 });
    await stands(page);
    expect(Math.abs((await allow(page).boundingBox())!.y - at), 'a new size does not take the reader back').toBeLessThanOrEqual(16);
  });

  test(`${place}: the first tap on Allow once shows the rest of the command, only the next one allows`, async ({ page }) => {
    for (const size of [[390, 664], [390, 844]] as const) {
      await open(page, place, size, { long: true });
      const toButton = async () => {
        await allow(page).evaluate((el) => el.scrollIntoView({ block: 'center' }));
        await stands(page);
        // Longer than a button has to have stood before a tap on it counts (kit useStandingPress).
        await page.waitForTimeout(600);
      };
      await toButton();
      const left = card(page).getByRole('button', { name: 'Show all (24 lines)' });
      await expect(left).toBeInViewport({ ratio: 1 });
      // Right above the buttons, and nothing says it a second time.
      const says = (await left.boundingBox())!;
      const gap = (await allow(page).boundingBox())!.y - (says.y + says.height);
      expect(gap).toBeGreaterThanOrEqual(0);
      expect(gap, 'Show all stands at the buttons').toBeLessThanOrEqual(16);
      await expect(card(page).getByText(/more lines$/)).toHaveCount(0);
      await noSideScroll(page);
      await allow(page).tap();
      await expect(card(page).getByText(conv['agent.openedAll'])).toHaveCount(1);
      await expect(left).toHaveCount(0);
      await stands(page);
      expect((await look(page, LINES)).folded, `nothing is folded any more at ${size.join('x')}`).toEqual([]);
      await expect(allow(page), 'nothing was allowed').toBeEnabled();
      await toButton();
      await noSideScroll(page);
      await allow(page).tap();
      await expect.poll(async () => (await allow(page).count()) === 0 || (await allow(page).isDisabled()), 'the next tap allows').toBe(true);
      // The answer has arrived before the page is left: a page left before that says, rightly, "Your answer may have gone through".
      await expect(allow(page)).toHaveCount(0);
    }
  });
}

test('chat: an approval that arrives while the person writes leaves the chat box where it is, and Show brings it', async ({ page }) => {
  await open(page, 'chat', [390, 664], { long: true });
  await gate(page, null);
  await expect(card(page)).toHaveCount(0);
  const box = page.getByRole('textbox', { name: strings['say.label'] });
  await box.tap();
  await box.fill('One more thing');
  await gate(page, LONG_GATE);
  await expect(card(page)).toBeVisible();
  await stands(page);
  await expect(box).toBeInViewport({ ratio: 1 });
  await expect(box).toBeFocused();
  await expect(box).toHaveValue('One more thing');
  const s = await look(page, LINES);
  expect(fair(s), JSON.stringify(s)).toBe(true);
});

/** How far the page's longest scrolling box (the thread) is scrolled. */
const threadAt = (page: Page) => page.evaluate(() => {
  const room = (el: Element) => el.scrollHeight - el.clientHeight;
  const boxes = [document.scrollingElement!, ...document.querySelectorAll('#hub-main, #hub-main *')].filter((el) => el === document.scrollingElement || /(auto|scroll)/.test(getComputedStyle(el).overflowY));
  return boxes.reduce((a, b) => (room(b) > room(a) ? b : a)).scrollTop;
});

test('chat: an approval that arrives while the person reads older messages moves nothing, and Show brings it', async ({ page }) => {
  await open(page, 'chat', [390, 664], { long: true });
  await gate(page, null);
  await expect(card(page)).toHaveCount(0);
  await page.mouse.move(195, 300);
  await page.mouse.wheel(0, -900);
  await page.waitForTimeout(400);
  const was = await threadAt(page);
  await gate(page, LONG_GATE);
  const show = page.locator('[data-needs-bar]').getByRole('button', { name: 'Show', exact: true });
  await expect(show).toBeVisible();
  await page.waitForTimeout(400);
  expect(Math.abs((await threadAt(page)) - was),'the reader stays where they read').toBeLessThanOrEqual(1);
  await show.tap();
  await stands(page);
  await reads(page, LINES, 'Show from older messages');
});

test('chat: Show all stays open when the page reads the same approval again', async ({ page }) => {
  await open(page, 'chat', [390, 664], { long: true });
  await card(page).getByRole('button', { name: 'Show all (24 lines)' }).tap();
  await stands(page);
  await gate(page, { ...LONG_GATE });
  await stands(page);
  expect((await look(page, LINES)).folded).toEqual([]);
  await expect(card(page).getByRole('button', { name: 'Show less' })).toHaveCount(1);
});

test('chat: one line of 2,000 characters is folded by the lines it takes on screen, and its end can be read', async ({ page }) => {
  for (const size of SIZES) {
    await open(page, 'chat', size, { state: 'waitingApproveWide' });
    const s = await look(page, ['tar -czf', 'last-word']);
    expect(s, size.join('x')).toMatchObject({ shown: ['tar -czf'], folded: ['last-word'] });
    expect(fair(s), JSON.stringify(s)).toBe(true);
    await noSideScroll(page);
    await card(page).getByRole('button', { name: /^Show all \(\d+ lines\)$/ }).tap();
    await stands(page);
    expect((await look(page, ['last-word'])).folded).toEqual([]);
    await noSideScroll(page);
  }
});

for (const state of ['waitingApproveUnread', 'waitingApproveBegins']) test(`chat: a command that could not be read whole says so above Allow once, which waits; Deny does not (${state})`, async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 664 });
  await page.goto(hubUrl(BOT, { state }));
  const says = card(page).getByText(strings['gate.whole.beginning']);
  await expect(says).toBeVisible();
  await stands(page);
  await expect(allow(page)).toBeDisabled();
  await expect(card(page).locator('button[aria-keyshortcuts="N"]')).toBeEnabled();
  expect((await says.boundingBox())!.y).toBeLessThan((await allow(page).boundingBox())!.y);
  await noSideScroll(page);
});
