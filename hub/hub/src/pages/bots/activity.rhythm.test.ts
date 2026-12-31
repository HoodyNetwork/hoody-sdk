// Vitest: the thread's reading rhythm on the web (ActivityLog `reading`, activityRhythm.ts, pane.module.css). The space
// above a row comes from what it is to the row shown before it: a message starts a turn of its own (a turn's space, more
// than any space inside a turn), a task row right after a Bot's message belongs to it, the rows of one chat app delivery
// read as one. The column has one start edge: no message is pushed to the other side. The geometry in a browser is
// activity.rhythm.spec.ts; these pin the relations and the tokens.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { LogRow } from './data';
import { authorOf, lastAuthor, spaceOf } from './parts/activityRhythm';

type Row = Pick<LogRow, 'kind' | 'peer'>;
const row = (kind: LogRow['kind'], peer = false): Row => (peer ? { kind, peer: { dir: 'in', pairId: '', messageId: '', name: null } as unknown as LogRow['peer'] } : { kind });
const spaces = (rows: readonly Row[]) => rows.map((r, i) => spaceOf(rows[i - 1], r));

describe('the space above a row comes from the row shown before it', () => {
  it('the busy turn of the rhythm fixture: choices, a task update, approve, the answer, a report, the summary, a message, the reply', () => {
    const rows = [row('user'), row('bot'), row('note'), row('user'), row('bot'), row('report'), row('bot'), row('user'), row('bot')];
    expect(spaces(rows)).toEqual(['first', 'turn', 'attach', 'turn', 'turn', 'attach', 'turn', 'turn', 'turn']);
  });

  it('every message starts a turn, also after a message from the same sender', () => {
    expect(spaceOf(row('bot'), row('bot'))).toBe('turn');
    expect(spaceOf(row('user'), row('user'))).toBe('turn');
    expect(spaceOf(row('note'), row('user'))).toBe('turn');
  });

  it('a task row after the person\'s message starts its own group; after a Bot\'s message it belongs to it', () => {
    expect(spaceOf(row('user'), row('note'))).toBe('turn');
    expect(spaceOf(row('bot'), row('report'))).toBe('attach');
    expect(spaceOf(row('bot'), row('stop'))).toBe('attach');
  });

  it('task rows in a sequence stand closer; the rows of one chat app delivery closest', () => {
    expect(spaceOf(row('note'), row('report'))).toBe('seq');
    expect(spaceOf(row('channel'), row('note'))).toBe('seq');
    expect(spaceOf(row('channel'), row('channel'))).toBe('group');
  });

  it('another Bot\'s message (an exchange) is a Bot\'s, never the person\'s', () => {
    expect(authorOf(row('user', true))).toBe('bot');
    expect(spaceOf(row('user', true), row('note'))).toBe('attach');
    expect(lastAuthor([row('user', true)])).toBe('bot');
  });

  it('what ends the thread: the person\'s message, anything else, or nothing', () => {
    expect(lastAuthor([row('bot'), row('user')])).toBe('person');
    expect(lastAuthor([row('user'), row('note')])).toBe('bot');
    expect(lastAuthor([])).toBeNull();
    expect(lastAuthor(undefined)).toBeNull();
  });
});

const strip = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, '');
const pane = strip(readFileSync(path.join(__dirname, 'parts/pane.module.css'), 'utf8'));
const tokens = strip(readFileSync(path.join(__dirname, '../../kit/tokens.css'), 'utf8'));
const conv = strip(readFileSync(path.join(__dirname, '../../kit/agent/Conversation.module.css'), 'utf8'));
/** Every rule body whose selector list holds `sel`, at any nesting (@supports, @container). */
const bodies = (css: string, sel: string) =>
  [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .filter((m) => (m[1] ?? '').split(',').some((s) => s.trim() === sel))
    .map((m) => m[2] ?? '');
/** The value a body gives a property (the last one). */
const prop = (body: string, name: string) => [...body.matchAll(new RegExp(`(?:^|[;\\s])${name.replace(/[-]/g, '\\-')}:\\s*([^;]+);`, 'g'))].pop()?.[1]?.trim();
/** A spacing token's pixels (kit/tokens.css). */
const px = (value: string | undefined): number => {
  const m = /^var\((--sp-\d+)\)$/.exec(value ?? '');
  if (value === '0') return 0;
  if (!m) throw new Error(`not a spacing token: ${value}`);
  const v = new RegExp(`${m[1]}:\\s*(\\d+)px;`).exec(tokens)?.[1];
  if (!v) throw new Error(`no token ${m[1]}`);
  return Number(v);
};
const WEB_ONLY = '@supports (overflow: clip)';
/** The block that starts at `start`, whole. */
const blockAt = (css: string, start: number): string => {
  let depth = 0;
  for (let i = css.indexOf('{', start); i < css.length; i++) {
    if (css[i] === '{') depth++;
    else if (css[i] === '}' && --depth === 0) return css.slice(start, i + 1);
  }
  throw new Error('unclosed @supports');
};
/** The text of the reading block: the @supports block that holds the data-reading rules. */
const readingBlock = (() => {
  const at = pane.indexOf('.logCol[data-reading] > *');
  const start = pane.lastIndexOf(WEB_ONLY, at);
  expect(start).toBeGreaterThan(-1);
  return blockAt(pane, start);
})();
/** What the terminal reads too: the sheet without any of its web-only blocks (the reading block, the one-scroll layout). */
const outsideWeb = (css: string): string => {
  const at = css.search(/^@supports \(overflow: clip\) \{/m);
  return at < 0 ? css : outsideWeb(css.replace(blockAt(css, at), ''));
};
const phoneBlock = (() => {
  const i = readingBlock.indexOf('@container bot-pane (width < 600px)');
  expect(i).toBeGreaterThan(-1);
  return readingBlock.slice(i);
})();
const space = (s: string) => prop(bodies(readingBlock, `.log[data-reading] > li[data-space='${s}']`).join(';'), '--log-space');

describe('the reading presentation\'s spacing tokens (pane.module.css)', () => {
  it('is web only: its layout is inside @supports (overflow: clip), which the terminal reads as false', () => {
    expect(readingBlock.startsWith('@supports (overflow: clip)')).toBe(true);
    // (The description's quieter tone joins the page's shared muted-text rule; the terminal never sets data-reading.)
    const outside = outsideWeb(pane);
    for (const sel of ['.logCol[data-reading]', '[data-space=', '[data-reading] > .bubble', '.log[data-reading] > .runtime >', '.log[data-reading] {']) {
      expect(outside.includes(sel), `${sel} outside the web block`).toBe(false);
    }
    // Outside it, data-space only takes the report's ink edge and body face off a row read on the web (the terminal, the
    // Board tile and the archive never set it, so they keep both).
    const code = outside.replace(/\/\*[\s\S]*?\*\//g, '');
    expect([...code.matchAll(/[^\s,{}]*data-space[^\s,{}]*/g)].map((m) => m[0])).toEqual([".runtime[data-kind='report']:not([data-space])"]);
  });

  it('one declaration sets the space above a row and above what follows the log (no gap on top of it)', () => {
    const margins = [...readingBlock.matchAll(/margin-block-start:\s*([^;]+);/g)].map((m) => m[1]);
    // The log alone takes the free room above it: a short talk stands on the message box.
    // The last one is the message box in the Activity tab: it takes back the tab's own row gap, so nothing is wasted over it.
    expect(margins).toEqual(['var(--log-space, 0)', 'auto', 'calc(-1 * var(--sp-2))']);
    expect(prop(bodies(readingBlock, '.activity > .sayDock').join(';'), 'margin-block-start')).toBe('calc(-1 * var(--sp-2))');
    expect(prop(bodies(readingBlock, '.logCol[data-reading]').join(';'), 'gap')).toBe('0');
    const log = bodies(readingBlock, '.log[data-reading]').join(';');
    expect(prop(log, 'gap')).toBe('0');
    expect(prop(log, 'padding-block')).toBe('0');
  });

  it('a turn is --sp-7 wide, on a phone too, and a task row stands under its message at most three quarters of that away', () => {
    expect(space('turn')).toBe('var(--turn-space)');
    expect(prop(bodies(readingBlock, '.logCol[data-reading]')[0] ?? '', '--turn-space')).toBe('var(--sp-7)');
    expect(prop(bodies(phoneBlock, '.logCol[data-reading]').join(';'), '--turn-space')).toBeUndefined();
    const attach = px(space('attach'));
    // The room of the message's Copy; still nearer to its message than a turn is.
    expect(attach).toBe(px('var(--sp-6)'));
    expect(attach).toBeLessThanOrEqual(0.75 * px('var(--sp-7)'));
  });

  it('inside a turn: a sequence --sp-2, one delivery --sp-1, the first row none', () => {
    expect(space('seq')).toBe('var(--sp-2)');
    expect(space('group')).toBe('var(--sp-1)');
    expect(space('first')).toBe('0');
    expect(px(space('group'))).toBeLessThan(px(space('seq')));
    expect(px(space('seq'))).toBeLessThan(px(space('attach')));
  });

  it('what ends the thread: --sp-3 under the row it belongs to, a turn under the person\'s message', () => {
    expect(prop(bodies(readingBlock, '.logCol[data-reading] > .log ~ *').join(';'), '--log-space')).toBe('var(--sp-3)');
    expect(prop(bodies(readingBlock, ".logCol[data-reading][data-last='person'] > .log + *").join(';'), '--log-space')).toBe('var(--turn-space)');
    const log = bodies(readingBlock, '.logCol[data-reading] > .log').join(';');
    expect(prop(log, 'margin-block-start')).toBe('auto');
    expect(prop(log, 'padding-block-start'), 'the least room over the first row').toBe('var(--sp-4)');
  });

  it('one start edge: every message stretches to the column, its sender line at the start', () => {
    const bubble = bodies(readingBlock, '[data-reading] > .bubble').join(';');
    expect(prop(bubble, 'align-self')).toBe('stretch');
    expect(prop(bodies(readingBlock, '[data-reading] > .bubbleUser .byline').join(';'), 'justify-content')).toBe('flex-start');
    // The column's width is the kit's conversation width, not a number of the page's own.
    expect(pane).not.toMatch(/max-inline-size:\s*760px/);
  });

  it('a task row has the waiting card\'s inset and spans its description under its icon', () => {
    const rt = bodies(readingBlock, '.log[data-reading] > .runtime').join(';');
    expect(prop(rt, 'padding')).toBe('var(--sp-3) var(--sp-4)');
    expect(prop(rt, 'padding-inline-start')).toBe('calc(var(--sp-4) + var(--bw-notice) - var(--bw-2))');
    expect(prop(bodies(readingBlock, '.log[data-reading] > .runtime > .runtimeText').join(';'), 'grid-column')).toBe('1 / -1');
  });

  it('a task row has a card\'s corners (the corner role --r-card), its first line on one baseline, its icon on that line', () => {
    const rt = bodies(readingBlock, '.log[data-reading] > .runtime').join(';');
    expect(prop(rt, 'border-radius')).toBe('var(--r-card)');
    expect(prop(rt, 'align-items')).toBe('first baseline');
    expect(prop(bodies(readingBlock, '.log[data-reading] > .runtime > .runtimeIcon').join(';'), 'align-self')).toBe('start');
  });

  it('a task row\'s first line: kind strong, title at the body\'s medium weight, place small and muted; the Board keeps its own size', () => {
    // The reading head and kind take the body's strong face; only the kind is semibold (the face's 500 stays the title's:
    // `.log[data-reading] .runtimeHead` outranks the plain head's weight).
    expect(pane).toMatch(/\.author,\s*\.sender,\s*\.log\[data-reading\] \.runtimeHead,\s*\.log\[data-reading\] \.runtimeKind \{\s*font: var\(--t-body-strong\);\s*\}/);
    expect(pane).toMatch(/\.author,\s*\.sender,\s*\.runtimeHead,\s*\.log\[data-reading\] \.runtimeKind \{\s*font-weight: var\(--fw-semibold\);\s*\}/);
    // Outside the reading presentation the head has no face of its own (the row's small type), all of it strong and in ink
    // (in danger on a failed row), as the one kind span was before.
    for (const sel of ['.runtimeHead', '.runtimeKind']) expect(bodies(pane, sel).map((b) => prop(b, 'font')).filter(Boolean), sel).toEqual([]);
    expect(bodies(pane, '.runtimeHead').map((b) => prop(b, 'color'))).toContain('var(--hx-ink)');
    expect(prop(bodies(pane, '.runtimeBad .runtimeHead').join(';'), 'color')).toBe('var(--hx-danger)');
    expect(pane).toMatch(/\.log\[data-reading\] \.runtimePlace \{\s*color: var\(--hx-muted\);/);
    expect(pane).toMatch(/\.log\[data-reading\] \.runtimePlace \{\s*font: var\(--t-small\);/);
  });

  it('the Bot\'s reply being written takes a turn\'s space wherever it follows: saved, it does not move', () => {
    expect(prop(bodies(readingBlock, '.logCol[data-reading] > .log + [data-live-reply]').join(';'), '--log-space')).toBe('var(--turn-space)');
    // And the same space under it as its row has under it when nothing follows.
    expect(readingBlock).toMatch(/\.logCol\[data-reading\] > \[data-live-reply\]:last-child,\s*\.logCol\[data-reading\] > \.log:last-child\[data-ends-message\] \{\s*padding-block-end: var\(--turn-space\);\s*\}/);
  });

  it('the working row\'s spinner at the task rows\' content inset; a touch row ending in its fold adds no padding under it', () => {
    expect(prop(bodies(readingBlock, '.logCol[data-reading] .working').join(';'), 'padding-inline-start')).toBe('calc(var(--sp-4) + var(--bw-notice))');
    expect(readingBlock).toMatch(/@media \(pointer: coarse\) \{\s*\.log\[data-reading\] > \.runtime:has\(> \.runtimeRaw:last-child\) \{\s*padding-block-end: 0;/);
  });
});

describe('the kit\'s reading prose (Conversation.module.css)', () => {
  it('prose keeps a reading measure; data blocks take the whole column', () => {
    // Three quarters of the kit's measure at the normal width; with the column only in a chat the person made wider.
    expect(prop(bodies(conv, '.proseReading').join(';'), '--reading-measure')).toBe('max(calc(var(--measure) * 0.75), min(var(--chat-own, 0px), var(--measure) * 0.75 + (var(--chat-own, 0px) - 760px) * 2))');
    // (The selector holds commas of its own, inside :is(): read as text.)
    expect(conv).toMatch(/\.proseReading > :is\(\.p, \.h, \.list, \.quote\) \{ max-inline-size: var\(--reading-measure\); \}/);
    expect(prop(bodies(conv, '.proseReading .table').join(';'), 'inline-size')).toBe('100%');
  });

  it('no paragraph ends on a lone word where the browser can avoid it; a heading\'s lines come out even', () => {
    expect(prop(bodies(conv, '.proseReading .p').join(';'), 'text-wrap-style')).toBe('pretty');
    expect(prop(bodies(conv, '.proseReading .list > li').join(';'), 'text-wrap-style')).toBe('pretty');
    expect(prop(bodies(conv, '.proseReading .h').join(';'), 'text-wrap-style')).toBe('balance');
  });

  it('a table\'s text cells keep whole words in its least width (a wide table scrolls); its numbers never break', () => {
    // break-word, never anywhere: anywhere lowers a cell's least width to one letter, so a wide table squeezed instead of
    // scrolling (the geometry: activity.rhythm.spec.ts "a six-column table").
    expect(prop(bodies(conv, '.proseReading .cellContent').join(';'), 'overflow-wrap')).toBe('break-word');
    expect(prop(bodies(conv, '.proseReading .num > .cellContent').join(';'), 'overflow-wrap')).toBe('normal');
  });

  it('a heading is never smaller than the body, with a pause above it and less below', () => {
    const h3 = bodies(conv, '.proseReading .h3').join(';');
    expect(prop(h3, 'font-size')).toBe('inherit');
    expect(prop(h3, 'font-weight')).toBe('var(--fw-semibold)');
    // The look's own heading face stays (--t-group: a mono look keeps its mono headings).
    expect(prop(h3, 'font-family')).toBeUndefined();
    expect(prop(bodies(conv, '.proseReading > * + .h').join(';'), 'margin-block-start')).toBe('var(--sp-5)');
    expect(prop(bodies(conv, '.proseReading > .h + *').join(';'), 'margin-block-start')).toBe('var(--sp-2)');
  });

  it('code has one frame (the CodeBlock\'s); the person\'s plate is quiet and as wide as its text', () => {
    const code = bodies(conv, '.proseReading .codeWrap').join(';');
    expect(prop(code, 'border')).toBe('0');
    expect(prop(code, 'padding')).toBe('0');
    const sent = bodies(conv, '.proseSent').join(';');
    expect(prop(sent, 'inline-size')).toBe('fit-content');
    expect(prop(sent, 'background')).toBe('var(--hx-fill)');
    expect(prop(sent, 'color')).toBe('var(--hx-ink)');
  });
});
