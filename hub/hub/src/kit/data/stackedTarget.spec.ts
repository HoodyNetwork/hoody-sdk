// Playwright: a group header's targets meet WCAG 2.5.8 (24 x 24 CSS px, or a smaller one that stands clear of its
// neighbours) on a fine pointer, where --touch-min is 0: the title button and the controls beside it. Measured on Notes
// (one header line per computer, its controls at the end: Open Notes, Computers, Try again) and on the kit gallery's
// stacked table (title buttons that wrap, so their height is auto), then axe target-size on the Notes list. On a coarse
// pointer every one of them is at least --touch-min tall and axe stays clean.
import AxeBuilder from '@axe-core/playwright';
import { type Locator, type Page, expect, test } from '@playwright/test';
import { gotoHub } from '@app/e2e';
import notesStrings from '../../pages/notes/strings.en.json';

const TARGET = 24;
const STACKED = '[data-group-header="stacked"]';
/** Notes' list, marked by the test once found: the one table on the page whose group lines hold controls. */
const NOTES = '[data-notes-list]';

/** Every box of the locator's matches, with what each says (for the failure message). */
async function boxes(loc: Locator) {
  const out: { name: string; x: number; y: number; w: number; h: number }[] = [];
  for (const el of await loc.all()) {
    const b = await el.boundingBox();
    if (!b) continue; // reason: a control the row has not laid out (a collapsed group) is not a target
    out.push({ name: (await el.innerText()).trim(), x: b.x, y: b.y, w: b.width, h: b.height });
  }
  return out;
}
type Target = Awaited<ReturnType<typeof boxes>>[number];

/** What WCAG 2.5.8 asks: 24 x 24, or, for a smaller target, a 24 px circle on its middle that meets no other target and
 *  no other small target's circle. Returns what breaks it. */
function tooSmall(all: Target[]): string[] {
  const R = TARGET / 2;
  const small = (t: Target) => t.w < TARGET - 0.01 || t.h < TARGET - 0.01;
  const mid = (t: Target) => ({ x: t.x + t.w / 2, y: t.y + t.h / 2 });
  return all.filter(small).flatMap((t) => {
    const c = mid(t);
    return all
      .filter((o) => o !== t)
      .filter((o) => {
        const near = Math.hypot(Math.max(o.x - c.x, 0, c.x - (o.x + o.w)), Math.max(o.y - c.y, 0, c.y - (o.y + o.h)));
        const m = mid(o);
        return near < R || (small(o) && Math.hypot(m.x - c.x, m.y - c.y) < TARGET);
      })
      .map((o) => `${t.name} (${Math.round(t.w)} x ${Math.round(t.h)}) stands too close to ${o.name}`);
  });
}

/** The group title buttons: on the header rows (no data-row-id), so a row's own expand button is not one, nor the info
 *  button inside a header's text. */
const titles = (table: Locator) => table.locator(':scope > tbody > tr:not([data-row-id]) > td > span > button[aria-expanded]');
const extras = (table: Locator) => table.locator('[data-group-extra-end] :is(a[href], button)');
/** Every target of the header rows, the info buttons too. */
const headerTargets = (table: Locator) => table.locator(':scope > tbody > tr:not([data-row-id]) :is(a[href], button)');

async function notes(page: Page, state?: string) {
  await gotoHub(page, '/notes', state ? { state } : {});
  const table = page.locator('#hub-main table').filter({ has: page.locator('[data-group-extra-end]') }).first();
  await expect(table.locator('[data-group-extra-end]').getByText(notesStrings['action.openNotes'], { exact: true }).first()).toBeVisible({ timeout: 30_000 }); // reason: each computer's line draws its own Open Notes
  await expect(page.locator('[data-skeleton]')).toHaveCount(0, { timeout: 20_000 });
  await table.evaluate((el) => el.setAttribute('data-notes-list', ''));
  return table;
}

const targetSize = async (page: Page) =>
  (await new AxeBuilder({ page }).include(NOTES).withRules(['target-size']).analyze()).violations.flatMap((v) => v.nodes.map((n) => n.html));

const touchMinOf = (page: Page) =>
  page.evaluate(() => {
    const el = document.createElement('div');
    el.style.height = 'var(--touch-min)';
    document.body.append(el);
    const h = el.getBoundingClientRect().height;
    el.remove();
    return h;
  });

test('@stacked on a fine pointer every group header target on Notes is 24 x 24 or stands clear, and axe target-size is clean', async ({ page }) => {
  const table = await notes(page);
  const t = await boxes(titles(table));
  const x = await boxes(extras(table));
  expect(t.length, 'the Notes list has group title buttons').toBeGreaterThan(0);
  expect(x.length, 'the Notes group lines have controls').toBeGreaterThan(0);
  for (const b of t) expect(b.h, `${b.name} height`).toBeGreaterThanOrEqual(TARGET);
  // A control is a word one line tall: never lower than its line, always wider than the 24 px.
  for (const b of x) {
    expect(b.h, `${b.name} height`).toBeGreaterThanOrEqual(20);
    expect(b.w, `${b.name} width`).toBeGreaterThanOrEqual(TARGET);
  }
  expect(tooSmall(await boxes(headerTargets(table)))).toEqual([]);
  expect(await targetSize(page)).toEqual([]);
});

test('@stacked the measure bites: two short targets side by side are reported, one alone is not', () => {
  const short = (name: string, x: number): Target => ({ name, x, y: 0, w: 20, h: 20 });
  expect(tooSmall([short('a', 0), short('b', 21)]).length).toBe(2);
  expect(tooSmall([short('a', 0), short('b', 60)])).toEqual([]);
});

test('@stacked on a fine pointer the kit gallery stacked table titles are at least 24 px high', async ({ page }) => {
  await gotoHub(page, '/_kit?tab=table');
  const table = page.locator(STACKED).first();
  await table.waitFor({ timeout: 30_000 });
  const t = await boxes(titles(table));
  expect(t.length).toBeGreaterThan(0);
  for (const b of t) expect(b.h, `${b.name} height`).toBeGreaterThanOrEqual(TARGET);
});

/** The controls Notes draws only in some states (GroupNote.tsx), each named so a missing one fails: a stopped computer's
 *  Computers (default: cedar), a retryable read's Try again (mixed: harbor busy). `error` is not used: with no note
 *  anywhere the page draws its empty list, not the grouped one. */
const CONDITIONAL = [
  { state: 'default', name: notesStrings['action.computers'] },
  { state: 'mixed', name: notesStrings['action.tryAgain'] },
] as const;

for (const c of CONDITIONAL) {
  test(`@stacked on a fine pointer Notes (${c.state}) draws ${c.name} on a group's header line, clear of its neighbours`, async ({ page }) => {
    const table = await notes(page, c.state === 'default' ? undefined : c.state);
    const control = table.locator('[data-group-extra-end]').getByRole('button', { name: c.name }).first(); // reason: every computer that is not running draws its own Computers button; any one shows the size
    await expect(control, `${c.name} on a group's header line`).toBeVisible();
    const b = await control.boundingBox();
    expect(b, `${c.name} laid out`).not.toBeNull();
    expect(b!.height, `${c.name} height`).toBeGreaterThanOrEqual(20);
    expect(b!.width, `${c.name} width`).toBeGreaterThanOrEqual(TARGET);
    expect(tooSmall(await boxes(headerTargets(table)))).toEqual([]);
    expect(await targetSize(page)).toEqual([]);
  });
}

test.describe('group header targets on a coarse pointer', () => {
  test.use({ viewport: { width: 390, height: 845 }, hasTouch: true, isMobile: true });

  test('@stacked the Notes title buttons and the controls beside them keep --touch-min, and axe target-size stays clean', async ({ page }) => {
    const table = await notes(page);
    const touchMin = await touchMinOf(page);
    expect(touchMin).toBeGreaterThanOrEqual(44);
    const t = await boxes(titles(table));
    const x = await boxes(extras(table));
    expect(t.length).toBeGreaterThan(0);
    expect(x.map((b) => b.name), 'the header lines have Open Notes').toContain(notesStrings['action.openNotes']);
    for (const b of [...t, ...x]) expect(b.h, `${b.name} height`).toBeGreaterThanOrEqual(touchMin);
    expect(await targetSize(page)).toEqual([]);
  });

  test('@stacked a retryable read\'s Try again keeps the coarse --touch-min box', async ({ page }) => {
    const table = await notes(page, 'mixed');
    const retry = table.locator('[data-group-extra-end]').getByRole('button', { name: notesStrings['action.tryAgain'] }).first(); // reason: every retryable failed read draws its own Try again; the first one shows the coarse size
    await expect(retry).toBeVisible();
    expect((await retry.boundingBox())!.height).toBeGreaterThanOrEqual(await touchMinOf(page));
  });
});
