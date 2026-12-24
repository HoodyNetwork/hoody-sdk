// The Servers cards as drawn (parts/servers/ServerCard.tsx, parts/ServerAi.tsx), measured in both themes.
// The Servers view draws its own card (DataTable `cardRender`): an article named by the server, filling its track of
// the stacked cards' auto-fill grid (parts/servers/servers.module.css --card-track-min: at least 310 px, a third of the
// row when that is more), so three cards a row at 1440 and 1366, two at 1024 (the third under them) and one at 390, a
// column gap apart, the tracks and gaps filling the grid's whole width. A card's footer is its AI use: a closed
// disclosure whose line names the busiest lane and its percent (never an average or a total), the lanes hidden; opened,
// it lists the five lanes in order, one a line, inside the card, each its name and its reading drawn whole inside the
// lane and seen (drawn, not transparent, and hit where drawn: nothing between it and the card's face clips it). A reading
// (0 included) stands on the name's line, apart from the name, and draws a meter of that value under them, inside the
// lane: from the lane's first whole DEVICE pixel (the lane's start, or under a device pixel after it), on the rest of its
// width rounded down to a whole 10 px period (the meter's blocks are exact only so; measured raw, never rounded first; at
// 1440 and 1366 the third card's lanes start between two pixels). A lane with no reading says so in words on the line
// under its name and draws no meter. A server whose use can't be read says so, with no disclosure. The card's one
// upgrade stays visible inside its card and clear of the AI use toggle, closed and open (and of the open lanes). At 1024
// a search that moves an opened card into the other column at the same size, and back, keeps its meters on whole device
// pixels. The fixture's servers: Bright Lynx (chat at its limit: "Full: Get more AI"), Vivid Hawk (web search the
// busiest; room upgrade "Get more room"), Swift Otter (no read).
import { expect, test, type Locator, type Page } from '@playwright/test';
import { gotoHub, noSideScroll } from '@app/e2e';
import { choosePresentation } from '@app/e2e-toolbar';
import kit from '@kit/strings.en.json';
import copy from './parts/servers/Servers.strings.en.json';
import strings from './strings.en.json';

type Box = { x: number; y: number; w: number; h: number };
/** A box as drawn, unrounded (exact-pixel checks read these; a message may round them). */
const box = async (l: Locator): Promise<Box> => {
  const r = await l.evaluate((e) => e.getBoundingClientRect().toJSON() as DOMRect);
  return { x: r.x, y: r.y, w: r.width, h: r.height };
};
const overlap = (a: Box, b: Box) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 0.5 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 0.5;
const inside = (a: Box, b: Box) => a.x >= b.x - 0.5 && a.x + a.w <= b.x + b.w + 0.5 && a.y >= b.y - 0.5 && a.y + a.h <= b.y + b.h + 0.5;
const peak = (lane: 'chat' | 'search', pct: number) => copy.peak.replace('{{lane}}', strings[`aiu.lane.${lane}`]).replace('{{pct}}', String(pct));
const pct = (n: number) => strings['aiu.pct'].replace('{{pct}}', String(n));
const LANE_NAMES = (['chat', 'decisions', 'search', 'speech', 'transcription'] as const).map((l) => strings[`aiu.lane.${l}`]);

/** The fixture's cards: the closed line, each lane's reading in order (a number draws a meter), and the upgrade. */
type Card = { summary: string; lanes: Array<number | string>; upgrade: string };
const CARDS: Record<string, Card> = {
  'Bright Lynx': { summary: peak('chat', 100), lanes: [100, 80, 20, 0, strings['aiu.off']], upgrade: kit['upgrade.full'].replace('{{label}}', strings['srv.upgradeAi']) },
  'Vivid Hawk': { summary: peak('search', 90), lanes: [40, 0, 90, strings['aiu.off'], strings['aiu.unknown']], upgrade: strings['srv.upgrade'] },
};
const UNREAD = 'Swift Otter';

/** A card's AI use toggle (the disclosure's button: its title, then the busiest lane's line). */
const aiToggle = (card: Locator) => card.getByRole('button', { name: new RegExp(`^${strings['srv.col.ai']}`) });

async function open(page: Page, theme: 'light' | 'dark') {
  await gotoHub(page, '/computers/servers', { theme });
  const servers = page.getByRole('table', { name: 'Servers' });
  await expect(servers.locator('tbody tr[data-row-id]').first()).toBeVisible();
  await choosePresentation(page.locator('#hub-main'), 'cards');
  // The AI read has answered: the busiest lane's line is drawn on the first named card.
  await expect(aiToggle(servers.getByRole('article', { name: 'Bright Lynx' }))).toContainText(peak('chat', 100));
  return servers;
}

/** The card grid: its column tracks (each a finite width, 'none' would read as one NaN, and at least the 310 px
 *  minimum), where its content box starts and ends across, and the gap between columns. The tracks and the gaps between
 *  them fill the content box's whole width (no strip left over at its end). */
type Grid = { tracks: number[]; start: number; end: number; gap: number };
async function grid(servers: Locator): Promise<Grid> {
  const g = await servers.locator('tbody').evaluate((e) => {
    const s = getComputedStyle(e);
    const r = e.getBoundingClientRect();
    const gap = parseFloat(s.columnGap);
    return {
      tracks: s.gridTemplateColumns.split(' ').map(parseFloat),
      start: r.left + parseFloat(s.borderLeftWidth) + parseFloat(s.paddingLeft),
      end: r.right - parseFloat(s.borderRightWidth) - parseFloat(s.paddingRight),
      // 'normal' is no gap in a grid.
      gap: Number.isFinite(gap) ? gap : 0,
    };
  });
  expect(g.tracks.every(Number.isFinite), `a grid track, not none: ${g.tracks.join(' ')}`).toBe(true);
  for (const w of g.tracks) expect(w, 'a track at least the 310 px minimum').toBeGreaterThanOrEqual(310 - 0.5);
  const filled = g.tracks.reduce((a, w) => a + w, 0) + g.gap * (g.tracks.length - 1);
  expect(Math.abs(filled - (g.end - g.start)), `the tracks and gaps (${filled} px) fill the grid's width (${g.end - g.start} px)`).toBeLessThanOrEqual(1);
  return g;
}

/** Every card fills its track: the n-th grid item (one a server, placed in order) takes track n modulo the columns, and
 *  both the item and its one article are that track's width, the article on the item's edges. Returns the cards' boxes. */
async function cardBoxes(servers: Locator, g: Grid): Promise<Box[]> {
  const rows = await servers.locator('tbody tr[data-row-id]').all();
  expect(rows.length).toBe(3);
  const out: Box[] = [];
  for (const [i, r] of rows.entries()) {
    const card = r.getByRole('article');
    await expect(card).toHaveCount(1);
    const track = g.tracks[i % g.tracks.length]!;
    const [rb, cb] = [await box(r), await box(card)];
    expect(Math.abs(rb.w - track), `grid item ${i + 1} fills its ${track} px track`).toBeLessThanOrEqual(1);
    expect(Math.abs(cb.w - track), `card ${i + 1} fills its ${track} px track`).toBeLessThanOrEqual(1);
    expect(Math.abs(cb.x - rb.x), 'the card starts at its grid item').toBeLessThanOrEqual(1);
    expect(Math.abs(cb.x + cb.w - (rb.x + rb.w)), 'the card ends at its grid item').toBeLessThanOrEqual(1);
    out.push(cb);
  }
  return out;
}

/** Cards on one full row side by side: the same top, the first at the grid's start, each next one a column gap after
 *  the one before it ends (so none overlaps another), and the last ending at the grid's end. */
function sideBySide(row: Box[], g: Grid) {
  const across = [...row].sort((a, b) => a.x - b.x);
  for (const c of across) expect(Math.abs(c.y - across[0]!.y), 'one row').toBeLessThanOrEqual(1);
  expect(Math.abs(across[0]!.x - g.start), 'the first card at the grid start').toBeLessThanOrEqual(1);
  for (let i = 1; i < across.length; i++) {
    const end = across[i - 1]!.x + across[i - 1]!.w;
    expect(Math.abs(across[i]!.x - (end + g.gap)), `card ${i + 1} a column gap (${g.gap} px) after card ${i}`).toBeLessThanOrEqual(1);
  }
  const last = across[across.length - 1]!;
  expect(Math.abs(last.x + last.w - g.end), 'the last card of the row ends at the grid end').toBeLessThanOrEqual(1);
}

/** The element's text drawn whole: nothing overflows its box either way (an ellipsis or a clip would: its scroll size
 *  is no larger than its client size, exactly), and the text's own run lies across inside the element's box. */
const whole = (l: Locator) =>
  l.evaluate((e) => {
    const r = document.createRange();
    r.selectNodeContents(e);
    const [t, b] = [r.getBoundingClientRect(), e.getBoundingClientRect()];
    return e.scrollWidth <= e.clientWidth && e.scrollHeight <= e.clientHeight && t.left >= b.left - 0.5 && t.right <= b.right + 0.5;
  });

/** The element as a person sees it, brought to the middle of the window first: drawn (a box both ways, not hidden, not
 *  transparent: checkVisibility with opacity and CSS visibility, which reads the ancestors too), and hit at points across
 *  what it draws (each line of its text for words, 1 px in from each end, and its box for a lane or a meter, 3 px in, so
 *  clear of a meter's closing gap; and a quarter, the middle and three quarters across; 12%, 30%, half, 70% and 88% down, so a
 *  clip of a line's top or bottom part takes one): the topmost element at each is the element or inside it, so no
 *  ancestor's clip between it and the card's face (an overflow, the disclosure panel, CutFrame's clip-path polygon) and
 *  nothing drawn over it takes any of them. Then every element holding a piece of its text is drawn and its text colour
 *  not transparent. '' when seen, else what took a point or which holder is not drawn. Not seen by any of this: a cover
 *  with pointer-events none (hit testing skips it). It scrolls the page: measure boxes before, not across, these
 *  calls. */
async function seen(l: Locator, by: 'text' | 'box'): Promise<string> {
  await l.evaluate((e) => e.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' }));
  return l.evaluate((e, by) => {
    const b = e.getBoundingClientRect();
    if (!(b.width > 0 && b.height > 0) || !e.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return 'not drawn';
    let parts = [b];
    if (by === 'text') {
      const range = document.createRange();
      range.selectNodeContents(e);
      parts = [...range.getClientRects()].filter((q) => q.width > 0 && q.height > 0);
    }
    if (!parts.length) return 'no text drawn';
    const pad = by === 'text' ? 1 : 3;
    for (const q of parts)
      for (const x of [q.left + pad, q.left + q.width * 0.25, (q.left + q.right) / 2, q.left + q.width * 0.75, q.right - pad])
        for (const y of [0.12, 0.3, 0.5, 0.7, 0.88].map((f) => q.top + q.height * f)) {
          const top = document.elementFromPoint(x, y);
          if (!top || !e.contains(top)) return `at ${Math.round(x)},${Math.round(y)}: ${top ? `${top.tagName}.${top.getAttribute('class')}` : 'outside the window'}`;
        }
    // Every element holding a piece of the text is drawn and inked. A hidden or transparent child lets a point fall
    // through to `e`, which contains itself, so the points alone would not see it.
    const alpha = (c: string) => {
      const m = /rgba?\(([^)]*)\)/.exec(c);
      const p = m ? m[1]!.split(/[\s,/]+/).filter(Boolean) : [];
      return p.length > 3 ? parseFloat(p[3]!) : 1;
    };
    const walk = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      const h = n.parentElement;
      if (!h || !(n.textContent ?? '').trim()) continue;
      const cs = getComputedStyle(h);
      if (!h.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return `${h.tagName}.${h.getAttribute('class')}: its text hidden`;
      if (alpha(cs.color) === 0 || alpha(cs.webkitTextFillColor) === 0) return `${h.tagName}.${h.getAttribute('class')}: its text transparent`;
    }
    return '';
  }, by);
}

/** A whole device pixel: `v` CSS px at `dpr` lands on one (within layout precision). */
const onDevicePixel = (v: number, dpr: number) => Math.abs(v * dpr - Math.round(v * dpr)) <= 0.01;
/** Where a lane's meter must start: the lane's start, or the next whole device pixel after it (a start within a
 *  thousandth of a device pixel of a whole one is on it). Left to right. */
const meterStart = (laneX: number, dpr: number) => {
  const at = laneX * dpr;
  const near = Math.round(at);
  return (Math.abs(at - near) < 1e-3 ? near : Math.ceil(at)) / dpr;
};

/** A numeric lane's meter as drawn: its value, inside its lane, from the lane's first whole device pixel, the rest of
 *  the lane rounded down to a whole 10 px period, its top on a whole device pixel row, under the lane's words. */
async function checkMeter(lane: Locator, reading: number, what: string) {
  const dpr = await lane.page().evaluate(() => window.devicePixelRatio);
  const m = lane.locator('[role=meter]');
  await expect(m).toBeVisible();
  await expect(m).toHaveAttribute('aria-valuenow', String(reading));
  const [lb, mb] = [await box(lane), await box(m)];
  const start = meterStart(lb.x, dpr);
  const msg = `${what}: lane x ${lb.x} w ${lb.w}, meter x ${mb.x} w ${mb.w}, DPR ${dpr}`;
  expect(inside(mb, lb), `${msg}: the meter inside its lane`).toBe(true);
  expect(Math.abs(mb.x - start), `${msg}: the meter from the lane's first whole device pixel (${start})`).toBeLessThanOrEqual(0.01);
  expect(onDevicePixel(mb.x, dpr), `${msg}: on a whole device pixel`).toBe(true);
  expect(mb.w, `${msg}: a whole 10 px period of the room left in its lane`).toBe(Math.floor((lb.x + lb.w - start + 1e-6) / 10) * 10);
  expect(onDevicePixel(mb.y, dpr), `${msg}: on a whole device pixel row`).toBe(true);
}

/** The card's upgrade: the expected one, visible inside its card and clear of the AI use toggle, and of every lane
 *  (`lanes`, the open disclosure's lane boxes, read in the same scroll position). */
async function checkUpgrade(card: Locator, want: string, lanes: Box[] = []) {
  const up = card.locator('[data-upgrade]');
  await expect(up).toHaveCount(1);
  await expect(up).toBeVisible();
  await expect(up).toHaveAccessibleName(want);
  const ub = await box(up);
  expect(inside(ub, await box(card)), 'the upgrade inside its card').toBe(true);
  expect(overlap(ub, await box(aiToggle(card))), 'the upgrade clear of AI use').toBe(false);
  for (const [i, lb] of lanes.entries()) expect(overlap(ub, lb), `the upgrade clear of the open lane ${LANE_NAMES[i]}`).toBe(false);
}

/** A named card's AI use, closed then opened, as drawn. */
async function checkCard(card: Locator, want: Card) {
  const toggle = aiToggle(card);
  // The lanes of this disclosure only (the panel the toggle controls), not any other list on the card.
  const panel = await toggle.getAttribute('aria-controls');
  expect(panel, 'the toggle names its panel').toBeTruthy();
  const lanes = card.locator(`[id="${panel}"] li`);
  // Closed: the busiest lane's line is shown on the toggle, every lane hidden, the upgrade readable beside or under it.
  await expect(toggle).toBeVisible();
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(toggle.getByText(want.summary, { exact: true })).toBeVisible();
  await expect(lanes).toHaveCount(5);
  await expect(card.locator(`[id="${panel}"] li:visible`), 'the lanes are hidden until AI use opens').toHaveCount(0);
  await checkUpgrade(card, want.upgrade);
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect(lanes, 'five lanes, no more, once open').toHaveCount(5);
  const cb = await box(card);
  const lb: Box[] = [];
  for (let i = 0; i < 5; i++) {
    const lane = lanes.nth(i);
    await expect(lane).toBeVisible();
    lb.push(await box(lane));
    expect(inside(lb[i]!, cb), `${LANE_NAMES[i]}: the lane inside its card`).toBe(true);
    const reading = want.lanes[i]!;
    const spans = lane.locator(':scope > span');
    // The lane's name and its reading (a percent, or the words for no reading), each drawn, whole and inside the lane.
    const [name, value] = [spans.nth(0), spans.nth(1)];
    await expect(name).toBeVisible();
    await expect(name).toHaveText(LANE_NAMES[i]!);
    await expect(value).toBeVisible();
    await expect(value).toHaveText(typeof reading === 'string' ? reading : pct(reading));
    expect(await whole(name), `${LANE_NAMES[i]}: the name whole, not cut`).toBe(true);
    expect(await whole(value), `${LANE_NAMES[i]}: the reading whole`).toBe(true);
    const [nb, vb] = [await box(name), await box(value)];
    expect(inside(nb, lb[i]!) && inside(vb, lb[i]!), `${LANE_NAMES[i]}: the name and the reading inside the lane`).toBe(true);
    expect(overlap(nb, vb), `${LANE_NAMES[i]}: the name and the reading apart`).toBe(false);
    if (typeof reading === 'string') {
      // No reading: the words, under the name (not beside or above it), and no meter.
      expect(vb.y, `${LANE_NAMES[i]}: the words under the name`).toBeGreaterThanOrEqual(nb.y + nb.h - 0.5);
      await expect(lane.locator('[role=meter]')).toHaveCount(0);
      continue;
    }
    // A number: on the name's line, the meter under both (parts/ServerAi.tsx useWholePixelStart puts its start on the
    // lane's first whole device pixel).
    expect(vb.y, 'the reading on the name line').toBeLessThan(nb.y + nb.h);
    expect(nb.y, 'the name on the reading line').toBeLessThan(vb.y + vb.h);
    await checkMeter(lane, reading, `${LANE_NAMES[i]}`);
    expect(Math.max(nb.y + nb.h, vb.y + vb.h), 'the meter under the name and the reading').toBeLessThanOrEqual((await box(lane.locator('[role=meter]'))).y + 0.5);
  }
  for (let i = 1; i < 5; i++) expect(lb[i]!.y, 'one lane a line').toBeGreaterThanOrEqual(lb[i - 1]!.y + lb[i - 1]!.h - 0.5);
  // Open, the upgrade still readable and clear of the toggle and of every lane (the lanes read again, at this scroll).
  const now: Box[] = [];
  for (let i = 0; i < 5; i++) now.push(await box(lanes.nth(i)));
  await checkUpgrade(card, want.upgrade, now);
  // Then each lane's words and meter as a person sees them (these scroll the page, so they come after every box above).
  for (let i = 0; i < 5; i++) {
    const lane = lanes.nth(i);
    const spans = lane.locator(':scope > span');
    expect(await seen(lane, 'box'), `${LANE_NAMES[i]}: the lane drawn`).toBe('');
    expect(await seen(spans.nth(0), 'text'), `${LANE_NAMES[i]}: the name seen whole`).toBe('');
    expect(await seen(spans.nth(1), 'text'), `${LANE_NAMES[i]}: the reading seen whole`).toBe('');
    if (typeof want.lanes[i] === 'number') expect(await seen(lane.locator('[role=meter]'), 'box'), `${LANE_NAMES[i]}: the meter seen whole`).toBe('');
  }
}

async function checkAll(servers: Locator) {
  for (const [name, want] of Object.entries(CARDS)) await checkCard(servers.getByRole('article', { name }), want);
  const unread = servers.getByRole('article', { name: UNREAD });
  const says = unread.getByText(strings['srv.ai.unavailable'], { exact: true });
  await expect(says).toBeVisible();
  await expect(aiToggle(unread)).toHaveCount(0);
  // No meter in its AI footer (the line's own block).
  await expect(says.locator('xpath=..').locator('[role=meter]')).toHaveCount(0);
}

for (const theme of ['light', 'dark'] as const) {
  test.describe(`server cards (${theme})`, () => {
    // 1440 and 1366: the third card's lanes start between two pixels at both (1067.65625 and 1019.65625 before the snap).
    for (const width of [1440, 1366] as const)
      test(`at ${width} three cards a row, each filling its track; AI use folded under its busiest lane (${theme})`, async ({ page }) => {
        await page.setViewportSize({ width, height: 1000 });
        const servers = await open(page, theme);
        const g = await grid(servers);
        expect(g.tracks.length, 'three tracks on a wide panel').toBe(3);
        // The three cards side by side on one row.
        sideBySide(await cardBoxes(servers, g), g);
        await checkAll(servers);
        await noSideScroll(page);
        await page.screenshot({ path: test.info().outputPath(`servers-${width}-${theme}.png`), fullPage: true });
      });

    test(`at 1024 two cards a row, the third under them (${theme})`, async ({ page }) => {
      await page.setViewportSize({ width: 1024, height: 900 });
      const servers = await open(page, theme);
      const g = await grid(servers);
      expect(g.tracks.length, 'two tracks on a middling panel').toBe(2);
      const [a, b, c] = (await cardBoxes(servers, g)) as [Box, Box, Box];
      // The first two side by side on one row; the third under them, in the first column.
      sideBySide([a, b], g);
      expect(c.y, 'the third under them').toBeGreaterThanOrEqual(Math.max(a.y + a.h, b.y + b.h) - 0.5);
      expect(Math.abs(c.x - g.start), 'the third in the first column').toBeLessThanOrEqual(1);
      await checkAll(servers);
      await noSideScroll(page);
    });

    test(`at 1024 a search moves an opened card to the other column and back, its meters on whole device pixels (${theme})`, async ({ page }) => {
      // Vivid Hawk, third, starts its lanes at x 131 (first column, under the others). "h" leaves Bright Lynx and Vivid
      // Hawk (Swift Otter has no h), so Vivid Hawk moves up into the second column at the same width: its lanes start
      // 437.5 + 12 px on, between two pixels, with no change of size for a size observer to see. Its AI use stays open
      // (the same row, the same card), so its meters must follow the move, then the move back when the search clears.
      await page.setViewportSize({ width: 1024, height: 900 });
      const servers = await open(page, theme);
      const g = await grid(servers);
      expect(g.tracks.length, 'two tracks on a middling panel').toBe(2);
      const hawk = servers.getByRole('article', { name: 'Vivid Hawk' });
      const toggle = aiToggle(hawk);
      await toggle.click();
      await expect(toggle).toHaveAttribute('aria-expanded', 'true');
      const lanes = hawk.locator(`[id="${await toggle.getAttribute('aria-controls')}"] li`);
      const meters = async (where: string) => {
        for (const [i, reading] of CARDS['Vivid Hawk']!.lanes.entries()) if (typeof reading === 'number') await checkMeter(lanes.nth(i), reading, `${where}: ${LANE_NAMES[i]}`);
      };
      expect(Math.abs((await box(hawk)).x - g.start), 'Vivid Hawk first in the first column').toBeLessThanOrEqual(1);
      await meters('first column');
      const firstLane = await box(lanes.first());
      const search = page.locator('#hub-main').getByRole('searchbox');
      await search.fill('h');
      await expect(servers.locator('tbody tr[data-row-id]')).toHaveCount(2);
      const second = g.start + g.tracks[0]! + g.gap;
      await expect.poll(async () => Math.abs((await box(hawk)).x - second), { message: 'Vivid Hawk moves into the second column' }).toBeLessThanOrEqual(1);
      await expect(toggle, 'its AI use still open: the same card moved').toHaveAttribute('aria-expanded', 'true');
      // What this case is for: the move keeps the lane's size (no size change for an observer to see) and puts its start
      // between two device pixels (so a meter left where it was would be off the pixel grid).
      const movedLane = await box(lanes.first());
      const dpr = await page.evaluate(() => window.devicePixelRatio);
      expect(Math.abs(movedLane.w - firstLane.w), `the lane keeps its width across the move (${firstLane.w} -> ${movedLane.w})`).toBeLessThanOrEqual(0.01);
      expect(onDevicePixel(movedLane.x, dpr), `the moved lane starts between two device pixels (x ${movedLane.x}, DPR ${dpr})`).toBe(false);
      await meters('second column');
      await search.fill('');
      await expect(servers.locator('tbody tr[data-row-id]')).toHaveCount(3);
      await expect.poll(async () => Math.abs((await box(hawk)).x - g.start), { message: 'Vivid Hawk back in the first column' }).toBeLessThanOrEqual(1);
      await expect(toggle).toHaveAttribute('aria-expanded', 'true');
      await meters('back in the first column');
    });

    test(`at 390 one card a line at the panel's width, one lane a line (${theme})`, async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 900 });
      const servers = await open(page, theme);
      const g = await grid(servers);
      expect(g.tracks.length, 'one track on a phone').toBe(1);
      const cards = await cardBoxes(servers, g);
      for (const c of cards) expect(Math.abs(c.x - g.start), 'every card at the grid start').toBeLessThanOrEqual(1);
      for (let i = 1; i < cards.length; i++) expect(cards[i]!.y, 'each card under the one before').toBeGreaterThanOrEqual(cards[i - 1]!.y + cards[i - 1]!.h - 0.5);
      await checkAll(servers);
      await noSideScroll(page);
      await page.screenshot({ path: test.info().outputPath(`servers-390-${theme}.png`), fullPage: true });
    });
  });
}
