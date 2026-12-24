// Referrals in a terminal: what the person owes and has is on the first screen when the
// cards stack, the custom-code form says why Create is off (and Enter in the field presses it), a paused or removed
// account is warned with a way to Support, the code rows share one layout, the blocks
// pack on a short terminal, and the level cards and the credit amounts line up.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { act, focusedNode, queryAllByRole, semanticsOf, type Role, type SemNode } from '../../term/prim/semantics';
import { Box, Text } from '../../term/prim';
import { drawTest } from '../../term/prim/testing';
import { TierRow } from './parts/TierRow';
import strings from './strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const tree = (): SemNode[] => { const r = s!.renderer as unknown as { root: never; stdin: never }; return semanticsOf({ root: r.root, stdin: r.stdin }); };
const all = (role: Role, name: string | RegExp): SemNode[] => queryAllByRole(tree(), role, { name });
async function one(role: Role, name: string | RegExp): Promise<SemNode> {
  let n = all(role, name)[0];
  for (let i = 0; i < 5 && !n; i++) { await s!.settle(); n = all(role, name)[0]; }
  expect(n).toBeDefined();
  return n!;
}
async function until(ok: () => boolean): Promise<void> {
  for (let i = 0; i < 8 && !ok(); i++) await s!.settle();
}
/** The code each create sent, in order. */
const posts: string[] = [];
async function open(fx: string | null, cols = 120, rows = 40): Promise<string[]> {
  posts.length = 0;
  s = await renderPage({
    page: 'referrals',
    fx,
    cols,
    rows,
    wrapHoody: (inner) => async (method, url, body, opts, meta) => {
      if (method.toUpperCase() === 'POST' && url.includes('/referrals/me/codes')) posts.push(String((body as { code?: unknown } | null)?.code ?? ''));
      return inner(method, url, body, opts, meta);
    },
  });
  return (await s.settle()).split('\n');
}
/** Bytes as one terminal read: keys a fast typist or a paste sends before the page draws again. */
const burst = (bytes: string) => (s!.renderer as unknown as { stdin: { emit(e: 'data', b: Buffer): unknown } }).stdin.emit('data', Buffer.from(bytes));
function clean(): void {
  expect(s!.failures).toEqual([]);
  expect(s!.trapsAt).toEqual([]);
}
const field = (): SemNode | undefined => all('textbox', strings['create.label'])[0];
async function typeCode(code: string): Promise<void> {
  act(await one('textbox', strings['create.label']), 'type', code);
  await s!.settle();
  await until(() => (field()?.description ?? '').includes(strings['check.available']));
  expect(field()?.description ?? '').toContain(strings['check.available']);
}

for (const [cols, rows] of [[120, 40], [80, 24]] as const) {
  test(`${cols}x${rows}: an owed balance and the other amounts are on the first screen, above Your links`, async () => {
    const lines = await open('owed', cols, rows);
    const line = lines.findIndex((l) => l.includes(`${strings['credit.owed']} $3.00`));
    const links = lines.findIndex((l) => l.includes(strings['link.title']));
    expect(line).toBeGreaterThan(-1);
    expect(line).toBeLessThan(rows - 1);
    expect(links === -1 || line < links).toBe(true);
    expect(lines[line]).toContain(`${strings['credit.available']} $0.00`);
    expect(lines[line]).toContain(`${strings['credit.pending']} $8.00`);
    expect(lines[line]).toContain('Referrer · 5%');
    clean();
  }, 240_000);
}

test('200x50: Referral credit and People you invited share the column beside Your links', async () => {
  const lines = await open(null, 200, 50);
  // A card's title stands in its top border ("┌ Title ─"); a plain label inside a card starts after the card's side.
  const head = (title: string): RegExp => new RegExp(`[│┌] ${title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`);
  const credit = lines.findIndex((l) => head(strings['credit.title']).test(l));
  const people = lines.findIndex((l) => head(strings['counts.label']).test(l));
  const links = lines.findIndex((l) => head(strings['link.title']).test(l));
  expect(credit).toBe(links);
  expect(people).toBeGreaterThan(credit);
  expect(people).toBeLessThan(49);
  // The column is to the right of Your links, and People you invited sits in it, under Referral credit.
  const x = (i: number, title: string) => lines[i]!.search(head(title));
  expect(x(credit, strings['credit.title'])).toBeGreaterThan(x(links, strings['link.title']) + 60);
  expect(x(people, strings['counts.label'])).toBe(x(credit, strings['credit.title']));
  // No credit line on top: the card itself is on the first screen.
  expect(lines.slice(0, links).join('\n')).not.toContain(`${strings['credit.available']} $12.40`);
  clean();
}, 240_000);

test('no owed amount means no Owed on the credit line', async () => {
  const lines = await open(null, 120, 40);
  const line = lines.findIndex((l) => l.includes(`${strings['credit.available']} $12.40`));
  expect(line).toBeGreaterThan(-1);
  expect(lines[line]).not.toContain(strings['credit.owed']);
}, 240_000);

test('a create that may have gone through: Create is off with its reason and the old "Available" is not shown', async () => {
  await open('createPending');
  await typeCode('fresh-one');
  act(await one('button', strings['create.action']), 'press');
  await s!.settle();
  await until(() => tree().length > 0 && all('button', strings['create.action'])[0]?.states.disabled === true);
  act(await one('textbox', strings['create.label']), 'type', 'fresh-two');
  await s!.settle();
  for (let i = 0; i < 4; i++) await s!.settle();
  const go = await one('button', strings['create.action']);
  expect(go.states.disabled).toBe(true);
  expect(go.description ?? '').toContain(strings['create.held']);
  expect(field()?.description ?? '').not.toContain(strings['check.available']);
  clean();
}, 240_000);

test('a create refused for this code keeps Create off until the code changes', async () => {
  await open('createTaken');
  await typeCode('fresh-one');
  act(await one('button', strings['create.action']), 'press');
  await s!.settle();
  await until(() => (field()?.description ?? '') === '' && all('button', strings['create.action'])[0]?.states.disabled === true);
  const go = await one('button', strings['create.action']);
  expect(go.states.disabled).toBe(true);
  expect(go.description ?? '').toContain(strings['create.refused']);
  // A space after it is the same code: still off.
  act(await one('textbox', strings['create.label']), 'type', ' ');
  for (let i = 0; i < 3; i++) await s!.settle();
  expect((await one('button', strings['create.action'])).states.disabled).toBe(true);
  // Another code: Create comes back once the check says it is available.
  act(await one('textbox', strings['create.label']), 'setValue', 'fresh-two');
  await s!.settle();
  await until(() => (field()?.description ?? '').includes(strings['check.available']));
  expect((await one('button', strings['create.action'])).states.disabled).not.toBe(true);
  clean();
}, 240_000);

test('a create refused for going too fast leaves Create on for the same code', async () => {
  await open('createTooFast');
  await typeCode('fresh-one');
  act(await one('button', strings['create.action']), 'press');
  await s!.settle();
  await until(() => posts.length > 0);
  for (let i = 0; i < 3; i++) await s!.settle();
  expect(posts).toEqual(['fresh-one']);
  const go = await one('button', strings['create.action']);
  expect(go.states.disabled).not.toBe(true);
  expect(go.description ?? '').not.toContain(strings['create.refused']);
  clean();
}, 240_000);

test('the last key and Enter in one burst create the code as typed', async () => {
  await open(null);
  const box = await one('textbox', strings['create.label']);
  act(box, 'focus');
  await s!.settle();
  await typeCode('maya-new');
  expect(focusedNode(tree())?.name).toBe(strings['create.label']);
  burst('2\r');
  for (let i = 0; i < 3; i++) await s!.settle();
  await until(() => posts.length > 0);
  expect(posts).toEqual(['maya-new2']);
  clean();
}, 240_000);

test('Enter in the New code field presses Create once the code is available', async () => {
  await open(null);
  const box = await one('textbox', strings['create.label']);
  act(box, 'focus');
  await s!.settle();
  await typeCode('maya-new2');
  expect(focusedNode(tree())?.name).toBe(strings['create.label']);
  await s!.keys.press('enter');
  await s!.settle();
  await until(() => all('button', strings['release.label'].replace('{{code}}', 'maya-new2')).length > 0);
  expect(all('button', strings['release.label'].replace('{{code}}', 'maya-new2')).length).toBe(1);
  clean();
}, 240_000);

test('an empty field: Create is off and says to type a code; the field shows the code rule', async () => {
  await open(null);
  const go = await one('button', strings['create.action']);
  expect(go.states.disabled).toBe(true);
  expect(go.description ?? '').toContain(strings['create.empty']);
  expect(field()?.description ?? '').toContain(strings['tip.codeShape']);
  clean();
}, 240_000);

for (const fx of ['earningPaused', 'removed'] as const) {
  test(`${fx}: the band is a warning with Open Support, and the codes say they refer no one`, async () => {
    const lines = await open(fx);
    const band = lines.findIndex((l) => l.includes(strings[fx === 'removed' ? 'band.removed' : 'band.earningPaused'].slice(0, 30)));
    expect(band).toBeGreaterThan(-1);
    expect(lines[band]).toContain('! ');
    expect(all('button', strings['support.open']).length).toBe(1);
    expect(lines.join('\n')).toContain(strings['link.notEarning'].slice(0, 40));
    clean();
  }, 240_000);
}

test('token: the state names its next step, in the terminal Leave the Hub (the sign-in is the command line\'s)', async () => {
  const lines = await open('token');
  expect(lines.some((l) => l.includes(strings['token.title']))).toBe(true);
  await one('button', 'Leave the Hub');
  // The terminal applies its words to the page's own table, so the web's word is written out here.
  expect(lines.join('\n')).not.toContain('[Sign out]');
  clean();
}, 240_000);

test('80x24: one blank row, not two, between the credit line and Your links', async () => {
  const lines = await open(null, 80, 24);
  const line = lines.findIndex((l) => l.includes(`${strings['credit.available']} $12.40`));
  expect(line).toBeGreaterThan(-1);
  expect(lines[line + 1]!.replace(/[│█▀▄ ]/g, '')).toBe('');
  // The card under it: its frame's corner, or its titled rule where the pane is too narrow for a frame.
  expect(lines[line + 2]).toMatch(/┌|── \S/);
  clean();
}, 240_000);

test('120x40: every code row is the code column, then its link with its Copy and Retire… ⓘ together', async () => {
  const lines = await open(null, 120, 40);
  const own = lines.find((l) => l.includes('signup?ref=maya-builds'))!;
  expect(own).toMatch(/signup\?ref=maya-builds ⇗ +\[copy\] +\[Retire…\] ⓘ/);
  // Copy link is the main code's; each custom code's Copy is named for its code.
  expect(all('button', strings['link.copyMain']).length).toBe(1);
  expect(all('button', strings['link.copyCode'].replace('{{code}}', 'maya-builds')).length).toBe(1);
  // At 200x50 every row has room on one line: the links start at one column (the code column is the widest head).
  await s!.resize(200, 50);
  const wide = (await s!.settle()).split('\n');
  const main = wide.find((l) => l.includes('signup?ref=k7m2q9xa'))!;
  const own2 = wide.find((l) => l.includes('signup?ref=maya-builds'))!;
  expect(main.indexOf('https://')).toBe(own2.indexOf('https://'));
  clean();
}, 240_000);

test('the credit card draws one amount column: Available and On hold end at one cell', async () => {
  const lines = await open(null, 200, 50);
  const avail = lines.find((l) => /Available\s+\$12\.40/.test(l))!;
  const held = lines.find((l) => /On hold\s+\$8\.00/.test(l))!;
  expect(avail).toBeDefined();
  expect(held).toBeDefined();
  expect(avail.indexOf('$12.40') + 6).toBe(held.indexOf('$8.00') + 5);
  clean();
}, 240_000);

test('earning paused: the level is a line in the credit card, with no tile of its own', async () => {
  const lines = await open('earningPaused', 200, 50);
  const level = lines.filter((l) => l.includes('Referrer · 5%'));
  expect(level.length).toBe(1);
  expect(level[0]).toMatch(/│\s+Level\s+Referrer · 5%/);
  clean();
}, 240_000);

test('can join: no lead repeating the subtitle, the two answers on adjacent lines', async () => {
  const lines = await open('canJoin');
  expect(lines.join('\n')).not.toContain(strings['first.canJoin.body'].slice(0, 30));
  const a = lines.findIndex((l) => l.includes(strings['first.peek.window']));
  const b = lines.findIndex((l) => l.includes(strings['first.peek.hold']));
  expect(b - a).toBe(1);
  clean();
}, 240_000);

test('joining paused: the card is marked Paused and does not say it twice', async () => {
  const lines = await open('paused');
  expect(lines.join('\n')).toContain(strings['first.paused.mark']);
  expect(lines.join('\n')).not.toContain(strings['first.paused.body']);
  clean();
}, 240_000);

test('levels: each level card keeps its own height', async () => {
  const lines = await open('paused', 120, 40);
  await s!.resize(120, 80);
  const tall = (await s!.settle()).split('\n');
  const head = tall.findIndex((l) => l.includes('Referrer') && l.includes('Creator'));
  expect(head).toBeGreaterThan(-1);
  const left = tall[head]!.indexOf('Referrer');
  const right = tall[head]!.indexOf('Creator');
  const bottom = (x: number) => tall.findIndex((l, i) => i > head && l[x - 2] === '└');
  expect(bottom(left)).toBeGreaterThan(head);
  expect(bottom(right)).toBeGreaterThan(head);
  expect(bottom(left)).toBeLessThan(bottom(right));
  expect(lines.length).toBeGreaterThan(0);
  clean();
}, 240_000);

test('levels at 80 columns: the three level cards stand in one row', async () => {
  await open(null, 80, 24);
  await s!.resize(80, 120);
  const tall = (await s!.settle()).split('\n');
  const row = tall.find((l) => /│ Referrer .*│ Creator .*│ /.test(l));
  expect(row, tall.join('\n')).toBeDefined();
  expect(row).toContain(strings['stand.title'].slice(0, 12));
  clean();
}, 240_000);

test('levels at two columns: the lone last card takes the whole row', async () => {
  // The page's pane holds three level cards side by side at every size the Hub runs at (80 columns and up), so the
  // row is drawn on its own in the 70 cells where three columns become two.
  const card = (name: string) => <Box key={name} border dir="column"><Text>{name}</Text></Box>;
  const t = await drawTest(<Box dir="column" width={70}><TierRow columns={3}>{[card('Referrer'), card('Creator'), card('Standing')]}</TierRow></Box>, { width: 80, height: 12 });
  try {
    const tall = (await t.settle()).split('\n');
    const pair = tall.findIndex((l) => /│ ?Referrer .*│ ?Creator /.test(l));
    const lone = tall.findIndex((l, i) => i > pair && l.includes('Standing'));
    expect(pair).toBeGreaterThan(-1);
    expect(lone).toBeGreaterThan(pair);
    // Its frame runs from the first card's left edge to the second card's right edge.
    const top = tall[lone - 1]!;
    expect(top.indexOf('┌')).toBe(tall[pair - 1]!.indexOf('┌'));
    expect(top.lastIndexOf('┐')).toBe(tall[pair - 1]!.lastIndexOf('┐'));
    expect(top.lastIndexOf('┐')).toBe(69);
  } finally { t.renderer.destroy(); }
}, 240_000);
