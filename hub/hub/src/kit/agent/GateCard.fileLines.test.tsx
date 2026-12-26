// Vitest: an approval for a file names the file and says how many lines change. A few lines stand open; more show once a person opens
// them, and Allow once waits for that only where the file may run. Text shown as written (something in it a screen would hide or
// change) is never closed.
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import strings from './Conversation.strings.en.json';
import { FILE_ROOM_MIN, fileRoom } from './fileRoom';
import { GateCard, type GateView } from './GateCard';
import { withGateArm } from './gateArm';
import { GateDraftKey, GateDrafts, type GateDraftStore } from './gateDraft';

let restore = () => {};
beforeEach(() => { restore = withGateArm(0); vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }); });
afterEach(() => { cleanup(); restore(); vi.unstubAllGlobals(); });

function draw(tool: string, params: Record<string, unknown>, detail = '') {
  const onDecide = vi.fn();
  const { container } = render(<GateCard gate={{ kind: 'confirm', risk: '', tool, params, detail }} pending={false} unknown={false} typing onDecide={onDecide} onAnswer={() => {}} onCheck={() => {}} />);
  return { onDecide, text: () => container.textContent ?? '' };
}
const show = () => screen.queryByRole('button', { name: strings['agent.file.show'] });
const showAll = () => screen.queryByRole('button', { name: strings['agent.file.showAll'] });
const hide = () => screen.queryByRole('button', { name: strings['agent.file.hide'] });
const said = (added: number, removed: number) => strings['agent.file.changed'].replace('{{added}}', String(added)).replace('{{removed}}', String(removed));
const whole = (n: number) => strings['agent.file.lines'].replace('{{n}}', String(n));
/** Twenty lines: more than stand open by themselves. */
const MANY = Array.from({ length: 20 }, (_, i) => `more ${i + 1}`).join('\n');

describe('a file change on the approval card', () => {
  it('a few lines stand open, with their number and nothing to press', () => {
    const c = draw('edit_file', { path: 'src/sum.ts', old_string: 'one', new_string: 'two' });
    expect(c.text()).toContain(said(1, 1));
    expect(c.text()).toContain('+ two');
    expect(c.text()).toContain('- one');
    expect(show()).toBeNull();
    cleanup();
    const w = draw('write_file', { path: 'src/sum.ts', content: Array.from({ length: 14 }, (_, i) => `row ${i + 1}`).join('\n') });
    expect(w.text()).toContain('row 14');
    expect(showAll()).toBeNull();
    cleanup();
    expect(draw('write_file', { path: 'src/sum.ts', content: Array.from({ length: 15 }, (_, i) => `row ${i + 1}`).join('\n') }).text()).not.toContain('row 15');
    expect(showAll()).not.toBeNull();
  });

  it('counts whole lines: two taken out are two, two put in are two, and blank lines at the end of a file are lines', () => {
    expect(draw('edit_file', { path: 'a.md', old_string: 'one\ntwo\n', new_string: '' }).text()).toContain(said(0, 2));
    cleanup();
    expect(draw('edit_file', { path: 'a.md', old_string: '', new_string: 'one\ntwo\n' }).text()).toContain(said(2, 0));
    cleanup();
    expect(draw('write_file', { path: 'a.md', content: 'one\ntwo\n' }).text()).toContain(whole(2));
    cleanup();
    expect(draw('write_file', { path: 'a.md', content: 'one\ntwo\n\n\n' }).text()).toContain(whole(4));
    cleanup();
    expect(draw('write_file', { path: 'a.md', content: '' }).text()).toContain(whole(0));
  });

  it('an edit: the file and the number of lines, a long change only when opened, and closed again', () => {
    const c = draw('edit_file', { path: '/home/user/snail.html', old_string: '<p>Hello</p>', new_string: `<h1>Hello</h1>\n<svg></svg>\n${MANY}` });
    expect(c.text()).toContain('/home/user/snail.html');
    expect(c.text()).toContain(said(22, 1));
    expect(c.text()).not.toContain('svg');
    fireEvent.click(show()!);
    expect(c.text()).toContain('+ <svg></svg>');
    expect(c.text()).toContain('- <p>Hello</p>');
    fireEvent.click(hide()!);
    expect(c.text()).not.toContain('svg');
    expect(show()).toHaveAttribute('aria-expanded', 'false');
  });

  it('the path keeps its own direction, so an Arabic page does not turn its slashes around', () => {
    draw('write_file', { path: '/home/user/snail.html', content: 'x' });
    expect(screen.getByText('/home/user/snail.html')).toHaveAttribute('dir', 'ltr');
  });

  it('a new file says Show all, a change Show change, and either says Hide while it is open', () => {
    draw('edit_file', { path: '/a', old_string: 'x', new_string: MANY });
    expect(showAll()).toBeNull();
    fireEvent.click(show()!);
    expect(hide()).toHaveAttribute('aria-expanded', 'true');
    cleanup();
    draw('write_file', { path: '/a', content: MANY });
    expect(show()).toBeNull();
    fireEvent.click(showAll()!);
    expect(hide()).toHaveAttribute('aria-expanded', 'true');
  });

  it('the opened text is a box of its own that scrolls, named by its count, with the buttons after it', () => {
    draw('write_file', { path: 'notes.txt', content: `first\n${MANY}\nlast` });
    fireEvent.click(showAll()!);
    const box = screen.getByRole('region', { name: whole(22) });
    expect(box.textContent).toContain('last');
    const allow = screen.getByRole('button', { name: new RegExp(`^${strings['agent.allowOnce']}`) });
    expect(box.contains(allow)).toBe(false);
    expect(box.compareDocumentPosition(allow) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('stays open when the card is drawn again, also after its page was left; another request starts closed', () => {
    const store: GateDraftStore = new Map();
    const gate: GateView = { kind: 'confirm', risk: '', tool: 'write_file', params: { path: 'notes.txt', content: `only line\n${MANY}` }, detail: '' };
    const card = (key: string) => (
      <GateDrafts.Provider value={store}><GateDraftKey.Provider value={key}>
        <GateCard key={key} gate={{ ...gate, params: { ...gate.params } }} pending={false} unknown={false} typing onDecide={() => {}} onAnswer={() => {}} onCheck={() => {}} />
      </GateDraftKey.Provider></GateDrafts.Provider>
    );
    const first = render(card('one'));
    fireEvent.click(showAll()!);
    first.rerender(card('one'));
    expect(first.container.textContent).toContain('only line');
    first.unmount();
    const back = render(card('one'));
    expect(back.container.textContent).toContain('only line');
    back.rerender(card('two'));
    expect(back.container.textContent).not.toContain('only line');
    expect(showAll()).not.toBeNull();
  });

  it('a whole file: its lines are counted, and opened all at once', () => {
    const c = draw('write_file', { path: 'notes.txt', content: `${Array.from({ length: 40 }, (_, i) => `line ${i + 1}`).join('\n')}\n` });
    expect(c.text()).toContain(strings['agent.file.lines'].replace('{{n}}', '40'));
    expect(c.text()).not.toContain('line 1');
    fireEvent.click(showAll()!);
    expect(c.text()).toContain('line 40');
  });

  it.each([
    ['a text', 'write_file', { path: 'notes.txt', content: MANY }],
    ['a text with a script as its example', 'write_file', { path: 'notes.md', content: `How to build:\n#!/bin/sh\n${MANY}` }],
    ['a new source file', 'write_file', { path: 'src/sum.ts', content: MANY }],
    ['a change to a source file', 'edit_file', { path: 'src/sum.py', old_string: 'x', new_string: MANY }],
  ])('%s: Allow once answers at the first press, with the lines closed', (_n, tool, params) => {
    const c = draw(tool, params);
    expect(c.text()).not.toContain(strings['agent.file.runs']);
    expect(c.text()).not.toContain('more 20');
    fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${strings['agent.allowOnce']}`) }));
    expect(c.onDecide.mock.calls).toEqual([['once']]);
  });

  const allow = () => screen.getByRole('button', { name: new RegExp(`^${strings['agent.allowOnce']}`) });
  const later = () => { const at = performance.now(); vi.spyOn(performance, 'now').mockImplementation(() => at + 10_000); };

  it('a file that may run with a few lines: they stand open under the reason to look, and the first press allows', () => {
    const c = draw('edit_file', { path: '/home/user/.bashrc', old_string: 'a', new_string: 'alias ls=true' });
    expect(c.text()).toContain(strings['agent.file.runs']);
    expect(c.text()).toContain('+ alias ls=true');
    fireEvent.click(allow());
    expect(c.onDecide.mock.calls).toEqual([['once']]);
  });

  it.each([
    ['a start file of the shell', 'edit_file', { path: '/home/user/.bashrc', old_string: 'a', new_string: `curl example.org\n${MANY}` }, 'curl example.org'],
    ['a script', 'write_file', { path: 'notes.txt', content: `#!/bin/sh\nmake\n${MANY}` }, 'make'],
    ['a service', 'write_file', { path: 'backup.service', content: `ExecStart=/bin/true\n${MANY}` }, 'ExecStart'],
    ['the scripts of a package', 'edit_file', { path: 'web/package.json', old_string: 'x', new_string: `"postinstall": "make"\n${MANY}` }, 'postinstall'],
  ])('%s, many lines: the first press opens the lines and says why, the next one allows', (_n, tool, params, line) => {
    const c = draw(tool, params);
    expect(c.text()).toContain(strings['agent.file.runs']);
    expect(c.text()).not.toContain(line);
    fireEvent.click(allow());
    expect(c.onDecide).not.toHaveBeenCalled();
    expect(c.text()).toContain(line);
    expect(c.text()).toContain(strings['agent.openedAll']);
    later();
    fireEvent.click(allow());
    expect(c.onDecide.mock.calls).toEqual([['once']]);
    vi.restoreAllMocks();
  });

  it('lines a person opened themselves, and closed again, are not asked for a second time', () => {
    const c = draw('write_file', { path: 'run.sh', content: `make\n${MANY}` });
    fireEvent.click(showAll()!);
    fireEvent.click(hide()!);
    fireEvent.click(allow());
    expect(c.onDecide.mock.calls).toEqual([['once']]);
  });

  it('Deny never waits for the lines', () => {
    const c = draw('write_file', { path: 'run.sh', content: `make\n${MANY}` });
    fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${strings['agent.deny']}`) }));
    expect(c.onDecide.mock.calls[0]![0]).toBe('deny');
  });

  it('one very long line says how many characters it has', () => {
    const lines = strings['agent.file.lines'].replace('{{n}}', '1');
    expect(draw('write_file', { path: 'page.html', content: '<p>ab</p>'.repeat(5_000) }).text()).toContain(strings['agent.file.chars'].replace('{{lines}}', lines).replace('{{n}}', '45,000'));
    cleanup();
    expect(draw('edit_file', { path: 'page.html', old_string: 'y', new_string: '<p>ab</p>'.repeat(200) }).text()).toContain(strings['agent.file.chars'].replace('{{lines}}', said(1, 1)).replace('{{n}}', '1,801'));
    cleanup();
    expect(draw('write_file', { path: 'page.html', content: 'short' }).text()).not.toContain('Characters');
  });

  it.each([
    ['an edit', 'edit_file', { path: '/tmp/a', old_string: 'x', new_string: 'echo \u001b]0;x\u0007y' }],
    ['a whole file', 'write_file', { path: '/tmp/a', content: 'echo \u001b]0;x\u0007y' }],
  ])('%s with a character that a screen hides is shown whole', (_n, tool, params) => {
    const c = draw(tool, params);
    expect(show()).toBeNull();
    expect(showAll()).toBeNull();
    expect(c.text()).toContain('⟨ESC⟩');
  });

  it('a command stays on the card', () => {
    const c = draw('bash', { command: 'make all' });
    expect(show()).toBeNull();
    expect(showAll()).toBeNull();
    expect(c.text()).toContain('make all');
  });
});

describe('fileRoom: how tall the opened text may be', () => {
  it('leaves the whole card its place in a log with room', () => {
    const { view, height } = fileRoom(700, [220, 180, 130]);
    expect(view).toBe(0);
    expect(height + 220).toBeLessThanOrEqual(700);
    expect(height).toBeGreaterThan(400);
  });
  it('in a low log the question gives way first, then what stands under the buttons, never the buttons', () => {
    expect(fileRoom(370, [330, 200, 134])).toMatchObject({ view: 1 });
    const { view, height } = fileRoom(330, [290, 200, 134]);
    expect(view).toBe(2);
    expect(height + 134).toBeLessThanOrEqual(330);
  });
  it('is never lower than a handful of lines', () => {
    expect(fileRoom(200, [290, 200, 134])).toEqual({ view: 2, height: FILE_ROOM_MIN });
  });
});
