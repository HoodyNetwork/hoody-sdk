// Vitest: the step trail of a turn (StepTrail.tsx), read through SessionView as the page draws it. The summary row names how
// many steps and how long, and what did not go well; a command's row always opens, any other only when it cannot show all of its text
// (cut by its line, more than one line, or shortened before it got here); a whole command can be copied, a shortened one is named
// as that and cannot; a failure shows in its own row; the agent's own words between steps are prose, not a step.
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { can, type Action, type CapFacts } from './capability';
import { SessionView } from './SessionView';
import { stepText } from './StepTrail';
import type { ConvBlock, ConvSnapshot, ConversationSource } from './source';

const facts: CapFacts = {
  mode: 'read', backend: 'native', reach: 'ok', state: 'idle', daemonPaused: false, approval: 'default', firstTurnStarted: true,
  turn: false, gate: 'none', gateBlocked: false, decisionPending: false, queued: false, children: false, shells: false, unsettledSends: 0,
  prereq: { journal: true, recovery: true, attachment: true, approver: 'notNeeded' },
};
type Steps = Extract<ConvBlock, { k: 'steps' }>;
const LONG = '$ for C in 7af14982c9ebf7238ce22c4b 4101556f4d40d9b59e4b6ea2; do echo "== $C =="; hoody -c "$C" files get /home/user -o json 2>&1 | head -60; done';
const rows: Steps['rows'] = [
  { id: 'a', state: 'ok', verb: 'Read file', summary: '/a/one.ts', time: '1 s' },
  { id: 'b', state: 'failed', verb: 'Run', summary: '$ npm test', time: '12 s', note: 'Failed: exit status 1' },
  { id: 'c', state: 'ok', kind: 'note', verb: 'Note', summary: 'Three computers in your realm.' },
  { id: 'd', state: 'running', verb: 'Run', summary: LONG },
];
// The layout fact the row reads (does its line cut the text?): here, any text longer than 60 characters is.
const clip = () => {
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(400);
  vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockImplementation(function (this: HTMLElement) { return (this.textContent ?? '').length > 60 ? 800 : 400; });
};
const view = (b: Steps) => {
  const s: ConvSnapshot = { facts, title: 'T', gates: [], blocks: [b] };
  const source: ConversationSource = { kind: 'session', ref: { computer: 'atlas.1234', realm: 'global', sid: 's' }, snapshot: () => s, subscribe: () => () => {}, watch: () => {}, can: (a: Action) => can(a, s.facts) };
  return render(<SessionView source={source} size="l" />);
};
const running: Steps = { k: 'steps', key: 't1', label: LONG, count: '4 steps', state: 'running', rows };
const open = () => fireEvent.click(screen.getByRole('button', { name: /^(?:So far|Worked in) \d steps?/ }));
const itemOf = (name: RegExp) => screen.getAllByRole('listitem').find((li) => name.test(li.textContent ?? ''))!;
const rowOf = (name: RegExp) => within(itemOf(name)).getByRole('button');

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('the summary row', () => {
  it('while it works: how many steps so far and what failed, never the running command (the working bar has that one)', () => {
    view(running);
    // (the agent's own words between the steps are no step)
    expect(screen.getByRole('button', { name: 'So far 3 steps, 1 failed' }).textContent).not.toContain('hoody');
  });
  it('when it is over: how many steps it took', () => {
    view({ ...running, state: 'ok', rows: [rows[0]!, rows[2]!] });
    expect(screen.getByRole('button', { name: 'Worked in 1 step' })).toBeTruthy();
  });
  it('a list of the agent\'s own words alone is read by its label', () => {
    view({ k: 'steps', key: 't1', label: 'What it wrote', state: 'ok', rows: [rows[2]!] });
    expect(screen.getByRole('button', { name: 'Worked in What it wrote' })).toBeTruthy();
  });
});

describe('a step row', () => {
  it('that is no command and whose text fits is not a button: nothing to open', () => {
    clip();
    view(running);
    open();
    const li = itemOf(/one\.ts/);
    expect(within(li).queryByRole('button')).toBeNull();
    expect(li.textContent).toBe('DoneRead file/a/one.ts1 s');
  });
  it('that failed says why in its line, before anything is opened', () => {
    view(running);
    open();
    const failed = itemOf(/npm test/);
    expect(failed.textContent).toContain('Failed: exit status 1');
    expect(failed.getAttribute('data-step')).toBe('failed');
  });
  it('of a command always opens: the whole command with Copy, in place', () => {
    view(running);
    open();
    const row = rowOf(/for C in/);
    expect(row.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(row);
    expect(row.getAttribute('aria-expanded')).toBe('true');
    const li = row.closest('li')!;
    const detail = li.querySelector('[data-step-detail]') as HTMLElement;
    expect(row.getAttribute('aria-controls')).toBe(detail.id);
    expect(within(detail).getByRole('figure', { name: 'Command' }).querySelector('pre')!.textContent).toBe(LONG.slice(2));
    expect(within(detail).getByRole('button', { name: 'Copy the command' })).toBeTruthy();
    expect(document.querySelectorAll('[data-step-detail]')).toHaveLength(1);
    fireEvent.click(row);
    expect(row.getAttribute('aria-expanded')).toBe('false');
    expect(li.querySelector('[data-step-detail]')).toBeNull();
  });
  it('a command of several lines opens to them as written; the row shows them on one line', () => {
    view({ k: 'steps', key: 't1', label: '1 step', state: 'ok', rows: [{ id: 'a', state: 'ok', verb: 'Run', summary: '$ cd /srv && make', text: '$ cd /srv &&\nmake' }] });
    open();
    const row = rowOf(/make/);
    expect(row.textContent).toContain('cd /srv && make');
    fireEvent.click(row);
    expect((document.querySelector('[data-step-detail] pre') as HTMLElement).textContent).toBe('cd /srv &&\nmake');
  });
  it('is named by the purpose its agent gave; a command then stands only in what opens', () => {
    view({ k: 'steps', key: 't1', label: '2 steps', state: 'ok', rows: [
      { id: 'a', state: 'ok', verb: 'Run', summary: '$ make -j8', ran: { purpose: 'Build the program', command: 'make -j8', output: 'done', known: true, ms: 2000 } },
      { id: 'b', state: 'ok', verb: 'Read file', summary: '/a/one.ts', ran: { purpose: 'Look for the port' } },
    ] });
    open();
    expect(rowOf(/Build the program/).textContent).toBe('DoneBuild the program2 s');
    expect(itemOf(/Look for the port/).textContent).toBe('DoneLook for the port/a/one.ts');
    fireEvent.click(rowOf(/Build the program/));
    expect(within(itemOf(/Build the program/)).getByRole('figure', { name: 'Output' }).textContent).toBe('done');
  });
  it('several of the same in a row are one line that says how many', () => {
    const read = (id: string) => ({ id, state: 'ok' as const, verb: 'Read file', summary: '/a/one.ts' });
    view({ k: 'steps', key: 't1', label: '3 steps', state: 'ok', rows: [read('a'), read('b'), read('c')] });
    open();
    expect(screen.getAllByRole('listitem').map((li) => li.textContent)).toEqual(['DoneRead file/a/one.ts3 times']);
  });
  it('a step that made pictures opens to them; its text, whole in the row, is not drawn a second time', () => {
    clip();
    view({ k: 'steps', key: 't1', label: '1 step', state: 'ok', rows: [{ id: 'a', state: 'ok', verb: 'Make image', summary: 'A blue and white checkout banner', pictures: [{ path: '/tmp/x/banner.png', name: 'banner.png' }] }] });
    open();
    fireEvent.click(rowOf(/checkout banner/));
    const detail = document.querySelector('[data-step-detail]') as HTMLElement;
    expect(within(detail).getByText('banner.png')).toBeTruthy();
    expect(within(detail).queryByRole('figure')).toBeNull();
    expect(detail.textContent).not.toContain('checkout banner');
  });
  it('a step that made pictures and whose text the row cuts opens to both', () => {
    clip();
    const long = 'A blue and white checkout banner with the shop name, a cart icon and a wide empty band for a sale line';
    view({ k: 'steps', key: 't1', label: '1 step', state: 'ok', rows: [{ id: 'a', state: 'ok', verb: 'Make image', summary: long, pictures: [{ path: '/tmp/x/banner.png', name: 'banner.png' }] }] });
    open();
    fireEvent.click(rowOf(/checkout banner/));
    const detail = document.querySelector('[data-step-detail]') as HTMLElement;
    expect(within(detail).getByRole('figure').querySelector('pre')!.textContent).toBe(long);
    expect(within(detail).getByText('banner.png')).toBeTruthy();
  });
  it('a shortened command is named as its start and is never offered to copy', () => {
    const cutCmd = '$ ' + 'x'.repeat(500) + '...';
    view({ k: 'steps', key: 't1', label: '1 step', state: 'ok', rows: [{ id: 'a', state: 'ok', verb: 'Run', summary: cutCmd, cut: true }] });
    open();
    fireEvent.click(rowOf(/xxx/));
    const detail = document.querySelector('[data-step-detail]') as HTMLElement;
    expect(within(detail).queryByRole('button', { name: /copy/i })).toBeNull();
    expect(within(detail).getByText("Only the start of this command was recorded, so it can't be copied from here.")).toBeTruthy();
  });
  it('what a write or a search worked on is never called its input or a command', () => {
    clip();
    const sum = '/home/ada/projects/shop/src/components/checkout/CartTotalSummary.tsx (2048 chars)';
    view({ k: 'steps', key: 't1', label: '1 step', state: 'ok', rows: [{ id: 'a', state: 'ok', verb: 'Write file', summary: sum }] });
    open();
    fireEvent.click(rowOf(/CartTotal/));
    const fig = within(document.querySelector('[data-step-detail]') as HTMLElement).getByRole('figure');
    expect(fig.getAttribute('aria-label') ?? fig.textContent).toMatch(/what it worked on/);
    expect(fig.querySelector('pre')!.textContent).toBe(sum);
  });
  it('a background command reads as a command, with "In the background" said beside it, not "[bg]"', () => {
    view({ k: 'steps', key: 't1', label: '1 step', state: 'ok', rows: [{ id: 'a', state: 'ok', verb: 'Run', summary: '[bg] $ npm run dev' }] });
    open();
    const li = screen.getByRole('listitem');
    expect(li.textContent).toBe('Donenpm run devIn the background');
    expect(stepText('[bg] $ npm run dev')).toEqual({ text: 'npm run dev', command: true, background: true });
    expect(stepText('/a/b.ts')).toEqual({ text: '/a/b.ts', command: false, background: false });
  });
  // In a right-to-left Hub a command that starts with a sign ("~/x", "./run") would else be drawn from its end.
  it('a command and a path read left to right', () => {
    view({ k: 'steps', key: 't1', label: '2 steps', state: 'running', rows: [rows[0]!, { id: 'z', state: 'running', verb: 'Run', summary: '$ ./run --all' }] });
    open();
    expect(within(itemOf(/run --all/)).getByText('./run --all').closest('[dir]')?.getAttribute('dir')).toBe('ltr');
    expect(within(itemOf(/one\.ts/)).getByText('/one.ts').closest('[dir]')?.getAttribute('dir')).toBe('ltr');
  });
  it('a step with no text is a plain row', () => {
    view({ k: 'steps', key: 't1', label: '1 step', state: 'ok', rows: [{ id: 'a', state: 'ok', verb: 'Think' }] });
    open();
    expect(within(screen.getByRole('listitem')).queryByRole('button')).toBeNull();
    expect(screen.getByRole('listitem').textContent).toBe('DoneThink');
  });
});

describe('the agent\'s own words between steps', () => {
  it('are a line of prose: no outcome mark, no kind, not a button', () => {
    view({ ...running, state: 'ok', rows: [rows[0]!, rows[2]!] });
    open();
    const note = itemOf(/Three computers/);
    expect(note.getAttribute('data-step')).toBe('note');
    expect(note.textContent).toBe('Three computers in your realm.');
    expect(within(note).queryByRole('button')).toBeNull();
  });
});

describe('the look of the lines', () => {
  const read = (f: string) => readFileSync(join(__dirname, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const trail = read('StepTrail.module.css'), line = read('../chat/run/run.module.css');
  const body = (sheet: string, sel: string) => [...sheet.matchAll(/([^{}]*)\{([^{}]*)\}/g)].find((m) => (m[1] ?? '').trim() === sel)?.[2] ?? '';
  it('a note is in the text face, in line with the words of the steps', () => {
    expect(body(trail, '.note')).not.toMatch(/font-family/);
    expect(body(trail, '.note')).toMatch(/padding-inline-start:\s*calc\(var\(--sp-2\) \+ 20px \+ var\(--sp-3\)\)/);
    expect(body(line, '.row')).toMatch(/gap:\s*var\(--sp-3\)/);
    expect(body(line, '.sign')).toMatch(/inline-size:\s*20px/);
  });
  it('a line stays one line; a path gives way in its folders first; times end on one edge in tabular figures', () => {
    expect(body(line, '.title')).toMatch(/white-space:\s*nowrap/);
    expect(body(line, '.path > span')).toMatch(/flex:\s*0 1 auto/);
    expect(body(line, '.path > b')).toMatch(/flex:\s*0 0 auto/);
    expect(body(line, '.took')).toMatch(/text-align:\s*end/);
    expect(body(line, '.took')).toMatch(/tabular-nums/);
  });
  it('the lines stand on the page itself: no frame around them', () => {
    expect(body(trail, '.trail')).not.toMatch(/border/);
    expect(body(trail, '.steps')).not.toMatch(/border|background/);
  });
  it('a line is high enough for a finger', () => {
    expect(body(line, '.row')).toMatch(/min-block-size:\s*max\(var\(--option-row-h\), var\(--touch-min\)\)/);
  });
});
