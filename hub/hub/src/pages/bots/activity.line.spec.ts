// Playwright, wide and at 390 px: the Bot chat's activity line, measured in a browser. Measured live before this:
// three "working" signals stood at once (the thread's working row, the header's live pill and Stop). Here:
//   - the activity line keeps one height whatever it says (empty, or the Bot at work), so the chat box keeps its place;
//   - at work, the line says so with its Stop, the thread draws no second working row, and the header has no Stop;
//   - on a phone, with a task that waits and a queue beside the work, every part keeps its room and none reaches under Stop.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { gotoHub, hubUrl, noSideScroll } from '@app/e2e';
import strings from './strings.en.json';

const URL = '/bots?sel=c-atlas~a1b2c3d4e5f60718293a4b5c~chief';
const SIZES = [[1440, 900], [390, 844]] as const;

const dock = (page: Page) => page.locator('#hub-main [data-say-dock]');
/** At the end of the conversation, where the answer will stand; none in the dock. */
const line = (page: Page) => page.locator('#hub-main [data-activity] [data-line-slot] [data-activity-line]');
const said = (page: Page) => line(page).getByRole('status').first(); // reason: the line's words; the second region, the tasks' own, is spoken only
const box = (page: Page) => page.getByRole('textbox', { name: strings['say.label'] });

const geometry = (page: Page) =>
  page.evaluate(() => {
    const d = document.querySelector('#hub-main [data-say-dock]')!.getBoundingClientRect();
    const l = document.querySelector('#hub-main [data-line-slot] [data-activity-line]')!.getBoundingClientRect();
    const t = document.querySelector('#hub-main [data-say-dock] textarea')!.getBoundingClientRect();
    return { dockH: d.height, lineH: l.height, boxTop: t.top - d.top };
  });

test.describe.configure({ mode: 'serial' });
const seen: Record<string, Awaited<ReturnType<typeof geometry>>> = {};

for (const [width, height] of SIZES) {
  test(`nothing in flight: the line is empty and keeps its height at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await gotoHub(page, URL, { state: 'quietNoTasks' });
    await expect(box(page)).toBeVisible();
    await expect(line(page)).toHaveCount(1);
    await expect(said(page)).toHaveText('');
    seen[`quiet${width}`] = await geometry(page);
    expect(seen[`quiet${width}`]!.lineH, 'the empty line keeps its height').toBeGreaterThanOrEqual(32);
  });

  test(`a draft that grows line by line leaves the thread at its end at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await gotoHub(page, URL, { state: 'quietNoTasks' });
    await expect(page.locator('#hub-main [data-activity] ol li[data-seq]').first()).toBeVisible();
    const gap = () => page.evaluate(() => {
      let p = document.querySelector('#hub-main [data-activity] ol')!.parentElement;
      while (p && !/(auto|scroll)/.test(getComputedStyle(p).overflowY)) p = p.parentElement;
      const sc = p ?? document.scrollingElement!;
      return { left: Math.round(sc.scrollHeight - sc.clientHeight - sc.scrollTop), over: sc.scrollHeight - sc.clientHeight };
    });
    await expect.poll(async () => (await gap()).left).toBeLessThanOrEqual(1);
    expect((await gap()).over, 'the thread is taller than its box').toBeGreaterThan(200);
    await box(page).focus();
    for (let i = 1; i <= 6; i += 1) {
      if (i > 1) await page.keyboard.press('Shift+Enter');
      await page.keyboard.type(`line ${i}`);
      await expect.poll(async () => (await gap()).left, `after line ${i}`).toBeLessThanOrEqual(1);
    }
  });

  test(`at work the line says so with Stop, in the same height, and the chat box keeps its place at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await gotoHub(page, URL, { state: 'workingNoTasks' });
    await expect(said(page)).toHaveText(strings['line.working']);
    await expect(line(page).getByRole('button', { name: 'Stop Chief' })).toBeVisible();
    // No second working row in the thread, and no Stop on the header.
    await expect(page.locator('#hub-main [data-working-slot]')).toHaveCount(0);
    await expect(page.locator('#hub-main [data-detail-scroll] header').first().getByRole('button', { name: strings['bot.stop'], exact: true })).toHaveCount(0);
    const working = await geometry(page);
    const quiet = seen[`quiet${width}`];
    expect(quiet, 'the quiet case ran first').toBeDefined();
    expect(Math.abs(working.lineH - quiet!.lineH), 'line height').toBeLessThanOrEqual(1);
    expect(Math.abs(working.dockH - quiet!.dockH), 'dock height').toBeLessThanOrEqual(1);
    expect(Math.abs(working.boxTop - quiet!.boxTop), 'chat box place in the dock').toBeLessThanOrEqual(1);
  });
}

// On a phone, with a task it works on, one that waits on the person, a queued message and the time: the one that waits stands
// alone, whole ("1 task needs approval"), and nothing reaches Stop. Seen before this: "Working ..." and "1 task ...", both cut.
for (const lang of ['en', 'de', 'ar', 'es', 'fr', 'id', 'it', 'ja', 'ko', 'pt-BR', 'tr', 'zh-Hans'] as const) test.describe(`all four in ${lang}`, () => {
 test.use({ storageState: { cookies: [], origins: [{ origin: new globalThis.URL(hubUrl('/')).origin, localStorage: [{ name: 'hub.v3.lang', value: lang }] }] } });
 for (const [width, height, state] of [[390, 844, 'working'], [320, 700, 'working'], [390, 844, 'the Bot waits too']] as const) test(`work, an approval, a queue and the time in one line: ${lang}, ${width} px, ${state}`, async ({ page }) => {
  await page.setViewportSize({ width, height });
  await gotoHub(page, URL, state === 'working' ? { state } : {});
  await expect(page.locator('html')).toHaveAttribute('lang', new RegExp(`^${lang}`));
  await expect(line(page).locator('[data-line-end]')).toBeVisible();
  await expect(line(page).locator('button[data-bg-work]')).toBeVisible();
  const got = await line(page).evaluate((el) => {
    const rtl = getComputedStyle(el).direction === 'rtl';
    const span = (of: Element) => { const r = of.getBoundingClientRect(); return rtl ? [-r.right, -r.left] : [r.left, r.right]; };
    const words = el.querySelector('[role="status"]')!;
    const button = el.querySelector('button[data-bg-work]')!;
    const label = button.querySelector('[data-btn-label]')!;
    const letters = document.createRange();
    letters.selectNodeContents(label);
    const rest = [...el.querySelectorAll('[data-line-time], bdi')].filter((b) => !words.contains(b)).map((b) => b.getBoundingClientRect().width);
    return { parts: [button, ...el.querySelectorAll('[data-line-end]')].map(span), rest, words: [words.getBoundingClientRect().width, words.textContent], name: button.getAttribute('aria-label') ?? '', label: { all: label.textContent, cut: letters.getBoundingClientRect().width - label.getBoundingClientRect().width } };
  });
  expect(got.parts[1]![0]!, `Stop starts after what waits: ${JSON.stringify(got.parts)}`).toBeGreaterThanOrEqual(got.parts[0]![1]! - 0.5);
  expect(got.words[0], 'the words of the work are out of sight').toBeLessThanOrEqual(1);
  expect(got.words[1], 'and still said').not.toBe('');
  expect(got.rest.every((w) => w === 0), 'so are the time and the queue').toBe(true);
  expect(got.name, 'the name of the button is whole').toContain(got.label.all!);
  // The narrowest phone may still cut a long language; the usual one never does.
  if (width === 390) expect(got.label.cut, `"${got.label.all}" is whole`).toBeLessThanOrEqual(0.5);
  console.error('waits', JSON.stringify({ lang, width, ...got.label }));
  await noSideScroll(page);
  // Nor can the thread's own box be scrolled sideways: Stop reached 8 px out of it, and an Arabic thread opened shifted.
  const over = await page.locator('[data-line-slot]').evaluate((el) => {
    let box: HTMLElement | null = el.parentElement;
    while (box && getComputedStyle(box).overflowY !== 'auto') box = box.parentElement;
    return box ? { by: box.scrollWidth - box.clientWidth, at: box.scrollLeft } : null;
  });
  expect(over, 'the thread has no room to the side').toEqual({ by: 0, at: 0 });
 });
});

// The task's name after the words, on a line too narrow for all of it. In an Arabic line the cut of the whole line is on its
// left, where a Latin name starts ("…eploy log"): the name is cut at its own end instead.
for (const dir of ['ltr', 'rtl'] as const) test(`a long task name keeps its start and loses its end, ${dir}`, async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 }); // on a phone the queue gives way, and the name after it
  await gotoHub(page, URL, { state: 'working' });
  const name = line(page).locator('bdi').first();
  await expect(name).toBeVisible();
  // The fixture's name fits here: a longer one.
  await name.evaluate((el) => { (document.createTreeWalker(el, NodeFilter.SHOW_TEXT).nextNode() as Text).data += ' of the whole last night and of every night before it since the start'; });
  await page.evaluate((d) => { document.documentElement.dir = d; }, dir);
  const seenOf = () => name.evaluate((el) => {
    const text = document.createTreeWalker(el, NodeFilter.SHOW_TEXT).nextNode()!;
    const at = (from: number) => { const r = document.createRange(); r.setStart(text, from); r.setEnd(text, from + 1); return r.getBoundingClientRect(); };
    // What cuts it: the nearest box around it that hides what is outside.
    let clip: Element = el;
    while (getComputedStyle(clip).overflowX === 'visible') clip = clip.parentElement!;
    const c = clip.getBoundingClientRect();
    const inside = (r: DOMRect) => r.left >= c.left - 1 && r.right <= c.right + 1;
    return { start: inside(at(0)), end: inside(at(text.textContent!.length - 1)) };
  });
  await expect.poll(seenOf).toEqual({ start: true, end: false });
  // The count after it keeps every letter. A box narrower than its words by a hundredth of a pixel already draws "1 que…".
  const missing = await line(page).locator('bdi').evaluateAll((all) => all.slice(1).map((el) => {
    const words = document.createRange();
    words.selectNodeContents(el);
    return words.getBoundingClientRect().width - el.getBoundingClientRect().width;
  }));
  expect(missing, 'the count').toHaveLength(1);
  expect(Math.max(...missing)).toBeLessThan(0.005);
  await noSideScroll(page);
});

// The waiting card has the keyboard when it arrives, and its focus frame shows on all four sides: the thread's scroll box cut its
// lower line off, and on a phone the one at the start too.
for (const [width, height] of SIZES) test(`the focus frame of a waiting approval is whole at ${width} px`, async ({ page }) => {
  await page.setViewportSize({ width, height });
  await gotoHub(page, URL, { state: 'waitingApprove' });
  const card = page.locator('#hub-main [data-card-end] [data-ask-gate]');
  await expect(card).toBeFocused();
  const cut = () => card.evaluate((el) => {
    const style = getComputedStyle(el);
    const out = parseFloat(style.outlineOffset) + parseFloat(style.outlineWidth);
    let box = el.parentElement!;
    while (box !== document.body && !/(auto|scroll)/.test(getComputedStyle(box).overflowY)) box = box.parentElement!;
    const b = box.getBoundingClientRect();
    const c = el.getBoundingClientRect();
    const over = (px: number) => Math.max(0, Math.round(px));
    return { drawn: style.outlineStyle !== 'none', left: over(b.left - c.left + out), right: over(c.right + out - b.left - box.clientWidth), below: over(c.bottom + out - b.bottom) };
  });
  await expect.poll(cut).toEqual({ drawn: true, left: 0, right: 0, below: 0 });
});

// While an approval waits, a tap meant for Deny must not land on Allow once: the line keeps its height through a lost and a
// regained connection, so the dock's top edge, on which the card stands, does not move by a pixel. (A line that took no room
// while it was empty moved the card by one button. What the card itself says while the browser is offline
// moves it by that line; a press in that moment is the next tests' matter.)
for (const [width, height] of SIZES) test(`a waiting approval stands still while the connection goes and comes back at ${width} px`, async ({ page, context }) => {
  await page.setViewportSize({ width, height });
  await gotoHub(page, URL, { state: 'waitingApprove' });
  const deny = page.locator('#hub-main [data-card-end]').getByRole('button', { name: /^Deny/ });
  await expect(deny).toBeVisible();
  const at = async () => ({ dock: await page.evaluate(() => document.querySelector('#hub-main [data-say-dock]')!.getBoundingClientRect().top), deny: (await deny.boundingBox())!.y, line: (await geometry(page)).lineH });
  let before = await at();
  await expect.poll(async () => { const now = await at(); const same = now.dock === before.dock && now.deny === before.deny; before = now; return same; }, { intervals: [500] }).toBe(true);
  await page.waitForLoadState('networkidle');
  await context.setOffline(true);
  await expect(said(page)).not.toHaveText('');
  await page.waitForTimeout(500);
  const gone = await at();
  await context.setOffline(false);
  await expect(said(page)).toHaveText(strings['status.waiting']);
  await page.waitForTimeout(500);
  const back = await at();
  test.info().annotations.push({ type: 'moved', description: JSON.stringify({ width, before, gone, back }) });
  console.error('moved', JSON.stringify({ width, before, gone, back }));
  expect(gone.dock, 'the connection goes').toBe(before.dock);
  expect(back.dock, 'and comes back').toBe(before.dock);
  expect(back.deny, 'Deny is where it was').toBe(before.deny);
});

/** A new message of the Bot, no approval any more, or another one (in the first one's place, or in the empty one), put into the
 *  page's own store (the built page has no module to import, so the store is found from the page's root). */
const arrives = (page: Page, what: 'message' | 'approval' | 'no approval') => page.evaluate((kind) => {
  // The approvals taken away, by their Bot.
  const kept = ((window as unknown as { testGates?: Map<string, { id?: string }> }).testGates ??= new Map<string, { id?: string }>());
  interface Client { getQueryCache(): { findAll(): { queryKey: unknown[]; state: { data: unknown } }[] }; setQueryData(k: unknown[], d: unknown): void }
  interface Fiber { memoizedProps?: { client?: Client } | null; child?: Fiber | null; sibling?: Fiber | null }
  const put = (v: unknown, deep: number): unknown => {
    if (!v || typeof v !== 'object' || deep > 4) return v;
    if (Array.isArray(v)) {
      const next = v.map((x) => put(x, deep + 1));
      return next.some((x, i) => x !== v[i]) ? next : v;
    }
    const o = v as Record<string, unknown>;
    const rows = o['rows'];
    const last = Array.isArray(rows) ? (rows[rows.length - 1] as { seq?: number; text?: string } | undefined) : undefined;
    if (kind === 'message' && Array.isArray(rows) && last?.seq === 113 && typeof last.text === 'string') return { ...o, rows: [...(rows as unknown[]), { ...last, seq: 114, text: 'One more message.' }] };
    // The sample's session has the call of the first approval only; the next one brings its whole text, without which nothing is allowed.
    const nextOf = (g: { id?: string; summary?: string }) => ({ ...g, id: `${g.id}-next`, text: String(g.summary).replace(/^bash: /, '') });
    const gate = o['gate'] as { id?: string; summary?: string } | null | undefined;
    if (kind !== 'message' && typeof gate?.id === 'string' && typeof gate.summary === 'string') {
      kept.set(String(o['uid']), gate);
      return { ...o, gate: kind === 'approval' ? nextOf(gate) : null };
    }
    const gone = kept.get(String(o['uid']));
    if (kind === 'approval' && gate === null && gone) return { ...o, gate: nextOf(gone) };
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
    const next = put(q.state.data, 0);
    if (next !== q.state.data) {
      client.setQueryData(q.queryKey, next);
      changed += 1;
    }
  }
  if (!changed) throw new Error(`nothing in the page's store takes a new ${kind}`);
}, what);

/** Opens the waiting Bot and lets its card stand; every button of it can be seen. */
const waits = async (page: Page, width: number, height: number, state = 'waitingApprove') => {
  await page.setViewportSize({ width, height });
  await gotoHub(page, URL, { state });
  const allow = page.locator('#hub-main [data-card-end]').getByRole('button', { name: /^Allow once/ });
  await expect(allow).toBeVisible();
  await stands(allow);
  await inSight(page, 'opened');
  return allow;
};
const decided = async (allow: Locator) => (await allow.count()) === 0 || (await allow.isDisabled());
/** Waits as a person does who looks at the card: until Allow once has been drawn in one place for longer than both guards ask. A
 *  fixed time would begin before the card is drawn: a loaded machine took 3.6 s for that. */
const stands = (allow: Locator) => allow.evaluate((el, ms) => new Promise<void>((done) => {
  let at = Number.NaN;
  let since = 0;
  const look = () => {
    const top = el.getBoundingClientRect().top;
    if (!(Math.abs(top - at) <= 1)) {
      at = top;
      since = performance.now();
    } else if (performance.now() - since > ms) {
      done();
      return;
    }
    requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
}), 900);
/** Every button of the waiting card is above the dock and below the thread's own top. */
const inSight = async (page: Page, when: string) => {
  const cut = await page.evaluate(() => {
    const all = [...document.querySelectorAll('#hub-main [data-card-end] [data-ask-gate] button')].map((b) => b.getBoundingClientRect());
    let p = document.querySelector('#hub-main [data-card-end]')!.parentElement!;
    while (!/(auto|scroll)/.test(getComputedStyle(p).overflowY)) p = p.parentElement!;
    const v = p.getBoundingClientRect();
    return { buttons: all.length, cut: all.filter((b) => b.top < v.top - 1 || b.bottom > v.bottom + 1).length };
  });
  expect(cut.buttons, `${when}: the card has its buttons`).toBeGreaterThanOrEqual(2);
  expect(cut.cut, `${when}: buttons out of sight`).toBe(0);
};
/** Waits in the page for an Allow once that can be pressed and could not a frame before (another card's, or the same one ready
 *  again), and presses in that very frame: a press sent from the test could come too late. Await it before what makes the button
 *  come, so the page is watching by then; what it returns waits for the press and answers where Deny stood before, where Allow
 *  once is now. */
interface Watching { testPress?: Promise<{ deny: number; allow: number }> }
const pressAsItComes = async (page: Page, how: ('Enter' | 'tap' | 'tap Deny')[]) => {
  await page.evaluate(watchAndPress, how);
  return () => page.evaluate(() => (window as unknown as Watching).testPress!);
};
const watchAndPress = (presses: string[]) => void ((window as unknown as Watching).testPress = new Promise((done) => {
  const button = (name: string) => [...document.querySelectorAll<HTMLButtonElement>('#hub-main [data-card-end] button')].find((b) => (b.textContent ?? '').startsWith(name));
  const ready = () => { const b = button('Allow once'); return b && !b.disabled && !b.closest('[inert], [aria-hidden="true"]') ? b : undefined; };
  const top = (b?: HTMLElement) => Math.round(b?.getBoundingClientRect().top ?? -1);
  const tap = (el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    const at = { bubbles: true, cancelable: true, composed: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, button: 0, detail: 1 };
    const finger = { ...at, pointerId: 1, pointerType: 'mouse', isPrimary: true, width: 1, height: 1 };
    el.dispatchEvent(new PointerEvent('pointerdown', { ...finger, buttons: 1, pressure: 0.5 }));
    el.dispatchEvent(new MouseEvent('mousedown', { ...at, buttons: 1 }));
    el.dispatchEvent(new PointerEvent('pointerup', finger));
    el.dispatchEvent(new MouseEvent('mouseup', at));
    el.dispatchEvent(new MouseEvent('click', at));
  };
  const enter = (el: HTMLElement) => {
    el.focus();
    for (const k of ['keydown', 'keyup']) el.dispatchEvent(new KeyboardEvent(k, { key: 'Enter', code: 'Enter', bubbles: true, cancelable: true, composed: true }));
  };
  const old = ready();
  const deny = top(button('Deny'));
  const look = () => {
    const now = ready();
    if (!now || now === old) {
      requestAnimationFrame(look);
      return;
    }
    const allow = top(now);
    for (const p of presses) {
      if (p === 'Enter') enter(now);
      else if (p === 'tap') tap(now);
      else tap(button('Deny')!);
    }
    done({ deny, allow });
  };
  look();
}));

// Two approvals one after the other: the second stands where the first stood, its Allow once under the finger that has just
// tapped. In its first moment (kit useGateArm, 600 ms) nothing answers it, not Enter and not Deny; a later press does.
for (const [width, height] of SIZES) test(`a double click or a double Enter decides only the first of two approvals at ${width} px`, async ({ page }) => {
  const allow = await waits(page, width, height);
  await allow.click();
  await expect.poll(() => decided(allow), 'the first is decided').toBe(true);
  const pressed = await pressAsItComes(page, ['Enter', 'tap', 'tap Deny']);
  await arrives(page, 'approval');
  const places = await pressed();
  console.error('second', JSON.stringify({ width, ...places }));
  await stands(allow);
  await inSight(page, 'the second approval');
  await expect(allow, 'the second approval still waits').toBeEnabled();
  await allow.click();
  await expect.poll(() => decided(allow), 'a press after that moment counts').toBe(true);
});

// The browser goes offline and comes back: the choices open again in the moment the card comes down by the line it said, so a press
// aimed at Deny can land on Allow once. That press allows nothing (kit useStandingPress); a later one does.
for (const [width, height] of SIZES) test(`back online, a press on Allow once in the moment the choices open again allows nothing at ${width} px`, async ({ page, context }) => {
  const allow = await waits(page, width, height);
  // The page's later parts (its drawers) are loaded: one that cannot be fetched while offline takes the whole page down.
  await page.waitForLoadState('networkidle');
  await context.setOffline(true);
  await expect(allow, 'the choices wait').toBeDisabled();
  await page.waitForTimeout(700);
  await inSight(page, 'offline');
  const pressed = await pressAsItComes(page, ['tap']);
  await context.setOffline(false);
  const places = await pressed();
  await inSight(page, 'back online');
  console.error('online', JSON.stringify({ width, ...places }));
  await stands(allow);
  await expect(allow, 'nothing was allowed').toBeEnabled();
  await allow.click();
  await expect.poll(() => decided(allow), 'a press after that moment counts').toBe(true);
});

// A drawer closes over the waiting card: the second click of a double click on its Close button lands on what was under it.
for (const [width, height] of SIZES) test(`an approval uncovered by a closing drawer is not allowed by a press in that moment at ${width} px`, async ({ page }) => {
  const allow = await waits(page, width, height);
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.press('s');
  const drawer = page.getByRole('dialog', { name: strings['settings.title'].replace('{{name}}', 'Chief') });
  await expect(drawer).toBeVisible();
  await page.waitForTimeout(1000);
  const pressed = await pressAsItComes(page, ['tap']);
  await drawer.locator('header').getByRole('button', { name: 'Close', exact: true }).click();
  await pressed();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await stands(allow);
  await inSight(page, 'uncovered');
  await expect(allow, 'nothing was allowed').toBeEnabled();
  await allow.click();
  await expect.poll(() => decided(allow), 'a press after that moment counts').toBe(true);
});

// A message above the waiting card leaves the card where it is, so a press on its way counts: the button never seemed to move.
for (const [width, height] of SIZES) test(`a message that arrives does not hold back a press on Allow once at ${width} px`, async ({ page }) => {
  const allow = await waits(page, width, height);
  const b = (await allow.boundingBox())!;
  await arrives(page, 'message');
  await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
  await expect(page.locator('#hub-main [data-activity] ol li[data-seq="114"]')).toBeAttached();
  await expect.poll(() => decided(allow), 'the press counts').toBe(true);
});

// An approval that comes where there was none, under a finger on its way to something else.
for (const [width, height] of SIZES) test(`an approval that comes to an empty place is not allowed by a press in that moment at ${width} px`, async ({ page }) => {
  // No task asks either: its request would take the empty place.
  const allow = await waits(page, width, height, 'waitingApproveOnly');
  await arrives(page, 'no approval');
  await expect(allow).toHaveCount(0);
  // Longer than the wait after an approval that went: the one that comes has a moment of its own (kit useGateArm), for Deny too.
  await page.waitForTimeout(1200);
  const pressed = await pressAsItComes(page, ['tap', 'tap Deny']);
  await arrives(page, 'approval');
  await pressed();
  await stands(allow);
  await inSight(page, 'the approval has come');
  await expect(allow, 'nothing was allowed or denied').toBeEnabled();
  await allow.click();
  await expect.poll(() => decided(allow), 'a press after that moment counts').toBe(true);
});

// Where the bar's room is counted 9 px too large beside Jump to newest (that row gets its hairline back as the bar goes), the bar
// goes and comes without end for a reader who stops where the card's first line is just hidden.
test('beside Jump to newest the bar settles wherever the reader stops near the card', async ({ page }) => {
  test.slow(); // reason: 17 places, watched for one second each
  await page.setViewportSize({ width: 390, height: 844 });
  await gotoHub(page, URL, { state: 'waitingApprove' });
  await expect(page.locator('#hub-main [data-card-end]')).toBeVisible();
  await page.waitForTimeout(1500);
  // The reader stops with the card's start `under` px below the thread's lower edge.
  const stop = (under: number) => page.evaluate((px) => {
    const c = document.querySelector('#hub-main [data-card-end]')!;
    let p = c.parentElement!;
    while (!/(auto|scroll)/.test(getComputedStyle(p).overflowY)) p = p.parentElement!;
    p.scrollTop += c.getBoundingClientRect().top - p.getBoundingClientRect().bottom - px;
  }, under);
  const bar = dock(page).locator('[data-needs-bar]');
  await stop(150);
  await expect(bar).toHaveCount(1);
  // A new message while the reader is up.
  await arrives(page, 'message');
  const jump = dock(page).getByRole('button', { name: /Jump to newest/ });
  await expect(jump).toBeVisible();
  // What the thread gets as the bar goes: its lower edge with the bar, and with the card's first lines in sight.
  const edge = () => page.evaluate(() => {
    let p = document.querySelector('#hub-main [data-card-end]')!.parentElement!;
    while (!/(auto|scroll)/.test(getComputedStyle(p).overflowY)) p = p.parentElement!;
    return p.getBoundingClientRect().bottom;
  });
  const withBar = await edge();
  await stop(-60);
  await expect(bar).toHaveCount(0);
  await expect(jump).toBeVisible();
  const free = Math.round(await edge() - withBar);
  expect(free, 'the bar takes room of the thread').toBeGreaterThan(24);
  const turns: Record<number, number> = {};
  // 24 px of the card count as in sight: the bar turns there.
  for (let under = free - 24 - 4; under <= free - 24 + 12; under += 1) {
    await stop(150);
    await expect(bar).toHaveCount(1);
    await expect(jump).toBeVisible();
    // How often the bar comes or goes in the time after the reader stops there.
    turns[under] = await page.evaluate(async (px) => {
      const d = document.querySelector('#hub-main [data-say-dock]')!;
      let was = d.querySelector('[data-needs-bar]') !== null;
      let n = 0;
      const seen = new MutationObserver(() => {
        const now = d.querySelector('[data-needs-bar]') !== null;
        if (now !== was) n += 1;
        was = now;
      });
      seen.observe(d, { childList: true });
      const c = document.querySelector('#hub-main [data-card-end]')!;
      let p = c.parentElement!;
      while (!/(auto|scroll)/.test(getComputedStyle(p).overflowY)) p = p.parentElement!;
      p.scrollTop += c.getBoundingClientRect().top - p.getBoundingClientRect().bottom - px;
      await new Promise((r) => setTimeout(r, 1000));
      seen.disconnect();
      return n;
    }, under);
  }
  console.error('turns', free, JSON.stringify(turns));
  expect(Object.entries(turns).filter(([, n]) => n > 1), 'px the card starts under the edge: changes of the bar in a second').toEqual([]);
  expect(new Set(Object.values(turns)).size, 'the places cover both: the bar stays, the bar goes').toBe(2);
});

// "Waiting for you" counted its own room, so it stayed beside a card that stands whole without it, and cut the card's question
// off.
test("at 390 px the Bot's approval stands whole above the chat box, without the bar that names it", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await gotoHub(page, URL, { state: 'waitingApprove' });
  await expect(page.locator('#hub-main [data-card-end]')).toBeVisible();
  const cut = () => page.evaluate(() => {
    const c = document.querySelector('#hub-main [data-card-end]')!;
    let p = c.parentElement;
    while (p && !/(auto|scroll)/.test(getComputedStyle(p).overflowY)) p = p.parentElement;
    const v = p!.getBoundingClientRect();
    const b = c.getBoundingClientRect();
    return { above: Math.max(0, Math.round(v.top - b.top)), below: Math.max(0, Math.round(b.bottom - v.bottom)) };
  });
  await expect.poll(cut, 'the whole card is on screen').toEqual({ above: 0, below: 0 });
  await noSideScroll(page);
  await expect(dock(page).locator('[data-needs-bar]')).toHaveCount(0);
});

// Stop at the line's end, its word on the message box's edge. The count shows whole on a wide line; on a phone it gives way to the
// tasks' button (kit ActivityLine).
for (const [width, facts] of [[1440, true], [360, false], [320, false]] as const) test(`at work, Stop's word ends where the line does, clear of what it says, at ${width} px; the count of queued messages ${facts ? 'shows' : 'gives way'}`, async ({ page }) => {
  await page.setViewportSize({ width, height: 844 });
  await gotoHub(page, URL, { state: 'working' });
  await expect(said(page)).toHaveText('Working on: Read deploy log');
  await expect(line(page).getByText('1 queued')).toBeVisible({ visible: facts });
  const g = await line(page).evaluate((l) => {
    const r = (el: Element) => el.getBoundingClientRect();
    const stop = r(l.querySelector('[data-line-end]')!);
    const words = l.querySelector('[role="status"]')!;
    const body = r(words.parentElement!);
    // How much of the count is cut off: its letters against the box they stand in.
    const count = [...l.querySelectorAll('bdi')].find((b) => !words.contains(b));
    const said = [words, ...(count ? [count] : [])].map(r).filter((b) => b.width > 0);
    const letters = document.createRange();
    if (count) letters.selectNodeContents(count);
    const cut = said[1] ? Math.max(0, letters.getBoundingClientRect().width - said[1].width) : 0;
    const word = document.createRange();
    word.selectNodeContents(l.querySelector('[data-line-end]')!);
    return { line: r(l).width, gap: stop.left - body.right, end: r(l).right - word.getBoundingClientRect().right, words: said[0]!.width, count: said[1]?.width ?? 0, cut };
  });
  console.error('line', JSON.stringify({ width, ...g }));
  expect(g.cut, 'the count is whole').toBeLessThan(0.005);
  expect(g.gap, 'px from what is said to Stop').toBeGreaterThanOrEqual(0);
  expect(Math.abs(g.end), "px from the word's end to the line's").toBeLessThanOrEqual(1);
  await noSideScroll(page);
});

// The notice that the Bot could not be refreshed comes above the tabs: on a phone, where the page scrolls as one, it pushed the
// chat box under the bottom bar. Any growth above the tabs stands for it here: in the Bot's own pane, or
// above it, where the page puts its own notice (the list could not be refreshed: kit ListDetailPage `banner`, before its panes).
for (const where of ['in the pane', 'above the pane'] as const) test(`at 390 px something that grows ${where} leaves the chat box on screen; a reader who moved the page up stays there`, async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await gotoHub(page, URL, { state: 'workingNoTasks' });
  await expect(box(page)).toBeVisible();
  // The page's own scroll (`up`: moved up by that much first), and whether the chat box is what stands at its place on screen.
  const place = (up = 0) => page.evaluate((by) => {
    let p = document.querySelector('[data-bot-pane]')!.parentElement;
    while (p && !/(auto|scroll)/.test(getComputedStyle(p).overflowY)) p = p.parentElement;
    const sc = p ?? document.scrollingElement!;
    if (by) sc.scrollTop -= by;
    const t = document.querySelector('#hub-main [data-say-dock] textarea')!.getBoundingClientRect();
    const at = document.elementFromPoint(t.left + t.width / 2, t.bottom - 4);
    const head = document.querySelector('[data-bot-pane] > :first-child')!.getBoundingClientRect();
    return { atEnd: sc.scrollHeight - sc.clientHeight - sc.scrollTop <= 1, top: Math.round(sc.scrollTop), head: Math.round(head.top), below: head.bottom - sc.getBoundingClientRect().top, shown: at instanceof HTMLTextAreaElement };
  }, up);
  const grow = (px: number) => page.evaluate(([h, inPane]) => {
    const pane = document.querySelector<HTMLElement>('[data-bot-pane]')!;
    if (inPane) {
      pane.querySelector<HTMLElement>(':scope > :first-child')!.style.marginBottom = `${h}px`;
      return;
    }
    const panes = pane.closest('section')!.parentElement!;
    let notice = document.querySelector<HTMLElement>('#test-notice');
    if (!notice) {
      notice = document.createElement('div');
      notice.id = 'test-notice';
      panes.before(notice);
    }
    notice.style.cssText = `flex: none; height: ${h}px`;
  }, [px, where === 'in the pane'] as const);
  await expect.poll(() => place()).toMatchObject({ atEnd: true, shown: true });
  await box(page).click();
  const before = await place();
  await grow(96);
  await expect.poll(() => place(), 'the page went on to its new end').toMatchObject({ atEnd: true, shown: true });
  expect((await place()).top, 'and that end is further down').toBeGreaterThan(before.top + 80);
  const up = await place(100);
  expect(up.below, 'the pane\'s head is what the reader sees first').toBeGreaterThan(0);
  await page.waitForTimeout(200);
  await grow(160);
  await page.waitForTimeout(400);
  // Where it stands on screen, not the scroll's own number: what grows above the screen's edge moves that number, and the reader sees nothing of it.
  expect(Math.abs((await place()).head - up.head), 'px the reader\'s own place moved').toBeLessThanOrEqual(1);
});
