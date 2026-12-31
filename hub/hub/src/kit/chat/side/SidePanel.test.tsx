// The panel beside a talk, tried as a person uses it, for an agent and for a Bot: a remark on a line, tabs, following, widths, and what is not
// shown without a computer.
import { act, fireEvent, render, renderHook, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { setProxyDomain } from '../../../core/hosts';
import { LinkHost, type LinkHostValue } from '../../agent/linkHost';
import { MAY } from '../shape';
import { CodeLines } from './CodeLines';
import { addressesOf, commandsOf, linesOf, pagesOf, readPagesOf, type SideChat } from './read.pure';
import { SidePanel, type SideHost } from './SidePanel';
import { useSidePanel, type Side } from './useSidePanel';

const step = (id: string, summary: string, state = 'ok') => ({ id, summary, state, verb: 'Run' });
const EDIT = { id: 'e1', path: '/home/ada/p/src/a.ts', verb: 'edited', diff: { old: 'const a = 1;', new: 'const a = 2;' } };
const agent = (rows: object[] = [], edits: object[] = [], reply = '', working = true): SideChat => ({
  kind: 'agent', key: 'c1', place: { computer: 'atlas', folder: '/home/ada/p' }, can: { changes: MAY, files: MAY }, edits, working,
  talk: [{ k: 'steps', key: 's', label: '', state: 'ok', rows }, { k: 'reply', key: 'r', text: reply, streaming: false, final: true, cost: null, at: null }],
} as unknown as SideChat);
const bot = (folder = '/home/ada'): SideChat => ({ ...agent(), kind: 'bot', key: 'b1', talk: [], can: { files: MAY }, place: { computer: 'atlas', folder } });

const host = (): SideHost => ({
  program: (v, hidden) => <div data-testid={`program-${v}`} hidden={hidden} />,
  page: (url, hidden) => <div data-testid="page" hidden={hidden}>{url}</div>,
  files: (p) => <div data-testid="files">{p.at}{[...p.changed.keys()].join()}</div>,
  outside: () => null,
});
const side = (o: Partial<Side> = {}): Side => ({
  open: true, view: 'changes', follow: true, fresh: new Set(), fills: false, narrow: false, full: false, width: 460, range: { min: 360, max: 800, def: 460 }, file: '', url: '',
  pick: vi.fn(), close: vi.fn(), setFollow: vi.fn(), setFull: vi.fn(), setWidth: vi.fn(), setFile: vi.fn(), setUrl: vi.fn(), show: vi.fn(), ...o,
});
const tabs = () => screen.getAllByRole('tab').map((x) => x.getAttribute('data-view'));

beforeEach(() => { sessionStorage.clear(); localStorage.clear(); });

describe('a note opened from the talk', () => {
  const NOTE = { computer: { id: 'c1', project: 'p1', name: 'atlas' }, id: 'n1', name: 'Welcome', page: '/notes?sel=c1~n1' };
  const withNote = (): SideHost => ({ ...host(), note: (n, hidden) => <div data-testid="note" hidden={hidden}>{n.id}</div> });
  // An address of the person's own computer: only such a one is a preview.
  const ADDRESS = `https://${'a'.repeat(24)}-${'b'.repeat(24)}-http-3000.sg1.computers.cloud.test/`;
  beforeEach(() => setProxyDomain('computers.cloud.test'));
  it('stands in the place of the Preview, opens no address behind it, and Full page is its own page', () => {
    const openHub = vi.fn(), chosen = side({ view: 'preview', note: NOTE });
    render(<LinkHost value={{ realm: 'global', lives: null, runs: null, computers: null, openHub } as LinkHostValue}><SidePanel chat={agent([], [], `See ${ADDRESS}`)} side={chosen} host={withNote()} onRemark={vi.fn()} /></LinkHost>);
    expect(screen.getByTestId('note').textContent).toBe('n1');
    expect(screen.getByText('Welcome')).toBeTruthy();
    expect(screen.queryByTestId('page')).toBeNull();
    expect(screen.queryByRole('textbox')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Full page' }));
    expect(openHub).toHaveBeenCalledWith('/notes?sel=c1~n1');
    fireEvent.click(screen.getByRole('button', { name: 'Preview' }));
    expect(chosen.setUrl).toHaveBeenCalledWith(ADDRESS);
  });
  it('an address or another chat takes its place; a file leaves it', () => {
    const { result, rerender } = renderHook(({ chat }) => useSidePanel({ chat, room: 1400, open: true, onOpen: vi.fn() }), { initialProps: { chat: agent() } });
    act(() => result.current.show({ note: NOTE }));
    expect(result.current.note?.id).toBe('n1');
    expect(result.current.view).toBe('preview');
    act(() => result.current.show({ path: '/a.ts', folder: false }));
    expect(result.current.note?.id).toBe('n1');
    act(() => result.current.show({ url: ADDRESS }));
    expect(result.current.note).toBeUndefined();
    act(() => result.current.show({ note: NOTE }));
    rerender({ chat: { ...agent(), key: 'c2' } });
    expect(result.current.note).toBeUndefined();
  });
});

describe('a remark on a line', () => {
  it('goes into the message with the file, the line and its text', () => {
    const put = vi.fn();
    render(<CodeLines path="src/a.ts" lines={[{ n: 7, text: 'const a = 2;', t: '+' }]} lang="ts" onRemark={put} />);
    fireEvent.click(screen.getByRole('button', { expanded: false }));
    const field = screen.getByRole('textbox');
    fireEvent.change(field, { target: { value: 'Make it 3' } });
    fireEvent.keyDown(field, { key: 'Enter' });
    expect(put).toHaveBeenCalledTimes(1);
    const text = String(put.mock.calls[0]?.[0]);
    expect(text).toContain('src/a.ts');
    expect(text).toContain('7');
    expect(text).toContain('const a = 2;');
    expect(text).toContain('Make it 3');
    expect(screen.queryByRole('textbox')).toBeNull();
  });
  it('Escape closes the field and puts nothing', () => {
    const put = vi.fn();
    render(<CodeLines path="a" lines={[{ n: 1, text: 'x' }]} lang="" onRemark={put} />);
    fireEvent.click(screen.getByRole('button', { expanded: false }));
    fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Escape' });
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(put).not.toHaveBeenCalled();
  });
  it('a changed line has no number, as the edit does not say where it stood; a new file has', () => {
    expect(linesOf(EDIT as never).lines.map((l) => l.n)).toEqual([null, null]);
    expect(linesOf({ ...EDIT, verb: 'created', diff: { old: '', new: 'a\nb' } } as never).lines.filter((l) => l.t === '+').map((l) => l.n)).toEqual([1, 2]);
    const put = vi.fn();
    render(<CodeLines path="src/a.ts" lines={[{ n: null, text: 'const a = 2;', t: '+' }]} lang="ts" onRemark={put} />);
    fireEvent.click(screen.getByRole('button', { expanded: false }));
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Make it 3' } });
    fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Enter' });
    expect(put).toHaveBeenCalledWith('In src/a.ts:\n`const a = 2;`\nMake it 3');
  });
  it('what was typed goes along to another line', () => {
    const put = vi.fn();
    render(<CodeLines path="a" lines={[{ n: 1, text: 'one' }, { n: 2, text: 'two' }]} lang="" onRemark={put} />);
    fireEvent.click(screen.getAllByRole('button', { expanded: false })[0]!);
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Rename it' } });
    fireEvent.click(screen.getByRole('button', { expanded: false }));
    fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Enter' });
    expect(String(put.mock.calls[0]?.[0])).toContain('two');
    expect(String(put.mock.calls[0]?.[0])).toContain('Rename it');
  });
  it('a chat without a message box shows its lines and opens no field, in Changes and in Files', () => {
    const got: unknown[] = [];
    const h: SideHost = { ...host(), files: (p) => { got.push(p.onRemark); return null; } };
    const chat = agent([], [EDIT]);
    const { rerender } = render(<SidePanel chat={chat} side={side()} host={h} />);
    expect(screen.getByRole('group', { name: 'src/a.ts' }).textContent).toContain('const a = 2;');
    expect(within(screen.getByRole('group', { name: 'src/a.ts' })).queryAllByRole('button')).toEqual([]);
    rerender(<SidePanel chat={chat} side={side({ view: 'files' })} host={h} />);
    expect([...new Set(got)]).toEqual([undefined]);
  });
  it('words typed before the message box went stay in their field, and go in once it is back', () => {
    const put = vi.fn();
    const lines = [{ n: 1, text: 'one' }];
    const { rerender } = render(<CodeLines path="a" lines={lines} lang="" onRemark={put} />);
    fireEvent.click(screen.getByRole('button', { expanded: false }));
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Rename it' } });
    rerender(<CodeLines path="a" lines={lines} lang="" onRemark={undefined} />);
    fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Enter' });
    expect((screen.getByRole('textbox') as HTMLTextAreaElement).value).toBe('Rename it');
    rerender(<CodeLines path="a" lines={lines} lang="" onRemark={put} />);
    fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Enter' });
    expect(put).toHaveBeenCalledTimes(1);
  });
  describe('while the agent goes on, words typed at a line stay', () => {
    const long = { ...EDIT, diff: { old: '', new: Array.from({ length: 40 }, (_, i) => `line ${i}`).join('\n') } };
    const newer = { ...EDIT, id: 'e2', path: '/home/ada/p/src/b.ts' };
    const write = (line: string, words: string) => {
      fireEvent.click(screen.getAllByRole('button').find((x) => x.textContent?.endsWith(line))!);
      fireEvent.change(screen.getByRole('textbox'), { target: { value: words } });
    };
    const words = () => (screen.queryByRole('textbox') as HTMLTextAreaElement | null)?.value;
    const show = (edit: object) => {
      const put = vi.fn(), s = side();
      const panel = (edits: object[], o: Partial<Side> = {}, chat = 'c1') => <SidePanel chat={{ ...agent([], edits), key: chat }} side={{ ...s, ...o }} host={host()} onRemark={put} />;
      const { rerender } = render(panel([edit]));
      return { put, s, to: (edits: object[], o?: Partial<Side>, chat?: string) => rerender(panel(edits, o, chat)) };
    };
    it('another file changes: the one written at stays open', () => {
      const x = show(long);
      write('line 3', 'Rename it');
      expect(x.s.pick).toHaveBeenCalledWith('changes');
      x.to([long, newer]);
      expect(words()).toBe('Rename it');
    });
    it('another tab comes to the front and goes again', () => {
      const x = show(EDIT);
      write('const a = 2;', 'Make it 3');
      x.to([EDIT], { view: 'preview' });
      expect(words()).toBeUndefined();
      x.to([EDIT]);
      expect(words()).toBe('Make it 3');
    });
    it('lines come in before it: the remark is still about its own line', () => {
      const x = show(EDIT);
      write('const a = 2;', 'Make it 3');
      x.to([{ ...EDIT, diff: { old: 'const a = 1;', new: 'const z = 0;\nconst a = 2;' } }]);
      fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Enter' });
      expect(x.put).toHaveBeenCalledWith('In src/a.ts:\n`const a = 2;`\nMake it 3');
    });
    it.each<[string, object]>([['its line is gone', { ...EDIT, diff: { old: 'const a = 1;', new: 'let b;' } }], ['the file is deleted', { ...EDIT, verb: 'deleted', diff: undefined }]])('%s: the words stand there with the line they were written at', (_why, edit) => {
      const x = show(EDIT);
      write('const a = 2;', 'Make it 3');
      x.to([edit]);
      expect(words()).toBe('Make it 3');
      fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Enter' });
      expect(x.put).toHaveBeenCalledWith('In src/a.ts:\n`const a = 2;`\nMake it 3');
      expect(words()).toBeUndefined();
    });
    it('it moved, and several lines read the same now: the words stand above the lines, at none of them', () => {
      const x = show({ ...EDIT, diff: { old: '', new: 'one\ntwo\nsame' } });
      write('same', 'Rename it');
      x.to([{ ...EDIT, diff: { old: '', new: 'same\none\ntwo\nthree\nsame' } }]);
      expect(words()).toBe('Rename it');
      expect(screen.queryAllByRole('button', { expanded: true }).filter((b) => b.textContent?.endsWith('same'))).toEqual([]);
    });
    it('the same path on another computer is another file', () => {
      const x = show(EDIT);
      write('const a = 2;', 'Make it 3');
      x.to([EDIT, { ...EDIT, id: 'e3', computer: 'Atlas' }]);
      expect(screen.getAllByRole('textbox')).toHaveLength(1);
    });
    it('the keyboard goes to the field at a press and along with its line, and is not taken when the tab comes back', () => {
      const x = show(EDIT);
      write('const a = 2;', 'Make it 3');
      expect(screen.getByRole('textbox')).toHaveFocus();
      x.to([{ ...EDIT, diff: { old: 'const a = 1;', new: 'const z = 0;\nconst a = 2;' } }]);
      expect(screen.getByRole('textbox')).toHaveFocus();
      x.to([EDIT], { view: 'preview' });
      x.to([EDIT]);
      expect(words()).toBe('Make it 3');
      expect(screen.getByRole('textbox')).not.toHaveFocus();
    });
    it('another chat with the same file does not show them, and the first one has them again', () => {
      const x = show(EDIT);
      write('const a = 2;', 'Make it 3');
      x.to([EDIT], {}, 'c2');
      expect(words()).toBeUndefined();
      x.to([EDIT]);
      expect(words()).toBe('Make it 3');
    });
  });
});

describe('the tabs', () => {
  it('an agent has its changes, a Bot has not', () => {
    const { unmount } = render(<SidePanel chat={agent()} side={side()} host={host()} about={<p>facts</p>} />);
    expect(tabs()).toEqual(['changes', 'terminal', 'browser', 'files', 'desktop', 'preview', 'about']);
    unmount();
    render(<SidePanel chat={bot()} side={side()} host={host()} about={<p>facts</p>} />);
    expect(tabs()).toEqual(['terminal', 'browser', 'files', 'desktop', 'preview', 'about']);
    // The kept tab is one a Bot does not have: its details stand instead.
    expect(screen.getByText('facts')).toBeTruthy();
  });
  it('without a computer there is no program and no file, without a folder no file', () => {
    const { unmount } = render(<SidePanel chat={agent()} side={side()} host={null} about="x" />);
    expect(tabs()).toEqual(['changes', 'preview', 'about']);
    unmount();
    render(<SidePanel chat={bot('')} side={side()} host={host()} about="x" />);
    expect(tabs()).not.toContain('files');
  });
  it('in the place of the talk it has the way back to it, beside it none: the head folds it', () => {
    const s = side({ narrow: true, fills: true });
    const { unmount } = render(<SidePanel chat={agent()} side={s} host={host()} about="x" />);
    fireEvent.click(screen.getByRole('button', { name: 'Back to the chat' }));
    expect(s.close).toHaveBeenCalled();
    unmount();
    render(<SidePanel chat={agent()} side={side()} host={host()} about="x" />);
    expect(screen.queryByRole('button', { name: 'Back to the chat' })).toBeNull();
  });
  it('arrow keys go from tab to tab', () => {
    const s = side();
    render(<SidePanel chat={agent()} side={s} host={host()} about="x" />);
    fireEvent.keyDown(screen.getByRole('tablist'), { key: 'ArrowRight' });
    expect(s.pick).toHaveBeenCalledWith('terminal');
  });
  it('a program starts at its first look and stays, hidden, behind another tab', () => {
    const chat = agent(), h = host();
    const { rerender } = render(<SidePanel chat={chat} side={side({ view: 'desktop' })} host={h} />);
    expect(screen.queryByTestId('program-browser')).toBeNull();
    expect(screen.getByTestId('program-desktop').hidden).toBe(false);
    rerender(<SidePanel chat={chat} side={side()} host={h} />);
    expect(screen.getByTestId('program-desktop').hidden).toBe(true);
  });
  it('the terminal lists what ran and starts a real one only when asked', () => {
    render(<SidePanel chat={agent([step('1', '$ bun test'), step('2', '/etc/hosts')])} side={side({ view: 'terminal' })} host={host()} />);
    expect(screen.getByText('bun test')).toBeTruthy();
    expect(screen.queryByTestId('program-terminal')).toBeNull();
    fireEvent.click(screen.getByRole('button', { pressed: false }));
    expect(screen.getByTestId('program-terminal').hidden).toBe(false);
  });
  it('Files opens the folder and knows the changed files', () => {
    render(<SidePanel chat={agent([], [EDIT])} side={side({ view: 'files' })} host={host()} />);
    expect(screen.getByTestId('files').textContent).toBe(`/home/ada/p/${EDIT.path}`);
  });
  it('an address opened from the talk is the page shown', () => {
    render(<SidePanel chat={agent()} side={side({ view: 'preview', url: 'https://example.com/a' })} host={host()} onRemark={vi.fn()} />);
    expect(screen.getByTestId('page').textContent).toBe('https://example.com/a');
  });
});

describe('a changed file without its lines', () => {
  const row = (o: object) => {
    const x = side();
    render(<SidePanel chat={agent([], [{ id: 'w1', path: '/home/ada/p/out/log.txt', verb: 'written', ...o }])} side={x} host={host()} />);
    return { x, head: screen.getByRole('button', { name: /log\.txt/ }) };
  };
  it('opens in Files', () => {
    const { x, head } = row({});
    fireEvent.click(head);
    expect(x.setFile).toHaveBeenCalledWith('/home/ada/p/out/log.txt');
  });
  it('deleted: its folder opens', () => {
    const { x, head } = row({ verb: 'deleted' });
    fireEvent.click(head);
    expect(x.setFile).toHaveBeenCalledWith('/home/ada/p/out/');
  });
  it.each(['written', 'deleted'])('%s on another computer: that computer is named, and Files of this one does not open', (verb) => {
    const { x, head } = row({ verb, computer: 'Atlas' });
    expect(screen.getByText('On Atlas.')).toBeInTheDocument();
    fireEvent.click(head);
    expect(x.setFile).not.toHaveBeenCalled();
  });
  describe('the chat lives on one computer', () => {
    const at = (id: string) => ({ id, project: 'p', name: id });
    const work = (runs: string | null): LinkHostValue => ({ realm: 'global', lives: at('atlas'), runs: runs === null ? null : at(runs), computers: { rows: null, complete: false, failed: false }, openHub: () => undefined });
    const shown = (runs: string | null, view: Side['view'] = 'changes') => {
      const x = side({ view });
      render(<LinkHost value={work(runs)}><SidePanel chat={agent([], [{ id: 'w1', path: '/home/ada/p/out/log.txt', verb: 'written' }])} side={x} host={host()} /></LinkHost>);
      return x;
    };
    it.each([['works there too', 'atlas', true], ['works on another one', 'borea', false], ['it is not known where it works', null, false]] as const)('%s: a press on the file leads to Files only where it is that file', (_what, runs, opens) => {
      const x = shown(runs);
      fireEvent.click(screen.getByText('log.txt'));
      expect(vi.mocked(x.setFile).mock.calls).toEqual(opens ? [['/home/ada/p/out/log.txt']] : []);
    });
    it('Files marks a file as changed only where it was changed', () => {
      shown('borea', 'files');
      expect(screen.getByTestId('files')).not.toHaveTextContent('log.txt');
    });
  });
});

describe('what a talk holds', () => {
  it('commands, and pages that were read, each once and the newest first', () => {
    const c = agent([step('1', '$ ls'), step('2', 'https://a.dev/x'), step('3', 'https://b.dev/y'), step('4', 'https://a.dev/x'), step('5', 'see https://c.dev')]);
    expect(commandsOf(c).map((r) => r.id)).toEqual(['1']);
    expect(pagesOf(c)).toEqual(['https://a.dev/x', 'https://b.dev/y']);
  });
  it('a page says what it was read for, else whose site it is; one that opened at any time did not fail', () => {
    const why = { ran: { purpose: 'Find the limits' } };
    const c = agent([{ ...step('1', 'https://www.a.dev/x/y'), ...why }, step('2', 'https://www.a.dev/x/y', 'failed'), step('3', 'http://b.dev:8080/', 'failed'), step('4', 'http://b.dev:8080/', 'denied'), step('5', 'https://c.dev/', 'denied'), step('6', 'https://d.dev/', 'unknown')]);
    expect(readPagesOf(c)).toEqual([{ url: 'http://b.dev:8080/', site: 'b.dev:8080', failed: true }, { url: 'https://www.a.dev/x/y', site: 'a.dev', why: 'Find the limits', failed: false }]);
  });
  it('steps the saved record and this visit both hold count once', () => {
    const line = (key: string) => ({ k: 'line', key, text: '', tone: 'muted', heading: true });
    const steps = (key: string, rows: object[]) => ({ k: 'steps', key, label: '', state: 'ok', rows });
    const c = { ...agent(), talk: [line('ask.savedProgress'), steps('a', [step('1', '$ ls')]), line('ask.visit'), steps('b', [step('1', '$ ls'), step('2', '$ pwd')])] } as unknown as SideChat;
    expect(commandsOf(c).map((r) => r.id)).toEqual(['1', '2']);
  });
  it('an address on the open web is no preview', () => { expect(addressesOf(agent([], [], 'See https://example.com/docs.'))).toEqual([]); });
});

describe('following', () => {
  const use = (first: SideChat, open = true) => {
    const onOpen = vi.fn();
    const h = renderHook(({ chat }: { chat: SideChat }) => useSidePanel({ chat, room: 1400, open, onOpen, asked: 'terminal' }), { initialProps: { chat: first } });
    return { ...h, onOpen };
  };
  it('a changed file brings Changes forward while it works', () => {
    const h = use(agent());
    h.rerender({ chat: agent([], [EDIT]) });
    expect(h.result.current.view).toBe('changes');
  });
  it('a chat being read is no news', () => {
    const h = use(agent([], [], '', false));
    h.rerender({ chat: agent([], [EDIT], '', false) });
    expect(h.result.current.view).toBe('terminal');
  });
  it('a tab the person chose stays, and the other one is marked', () => {
    const h = use(agent());
    act(() => h.result.current.pick('desktop'));
    h.rerender({ chat: agent([], [EDIT]) });
    expect(h.result.current.view).toBe('desktop');
    expect([...h.result.current.fresh]).toEqual(['changes']);
  });
  it('switched off, nothing comes forward', () => {
    const h = use(agent());
    act(() => h.result.current.setFollow(false));
    h.rerender({ chat: agent([], [EDIT]) });
    expect(h.result.current.view).toBe('terminal');
  });
  it('a folded panel stays folded', () => {
    const h = use(agent(), false);
    h.rerender({ chat: agent([], [EDIT]) });
    expect(h.onOpen).not.toHaveBeenCalled();
    expect(h.result.current.fresh.has('changes')).toBe(true);
  });
  it('a path named in the talk opens in Files, and another chat starts in its own folder', () => {
    const h = use(agent(), false);
    act(() => h.result.current.show({ path: '/home/ada/p/src', folder: true }));
    expect(h.onOpen).toHaveBeenCalledWith(true);
    expect([h.result.current.view, h.result.current.file]).toEqual(['files', '/home/ada/p/src/']);
    h.rerender({ chat: { ...agent(), key: 'c2' } });
    expect(h.result.current.file).toBe('');
  });
});

describe('the width', () => {
  const at = (room: number) => renderHook(() => useSidePanel({ chat: agent(), room, open: true, onOpen: vi.fn(), asked: undefined }));
  it('never leaves the talk under 440 px nor the panel under 360', () => {
    const h = at(1000);
    expect(h.result.current.width).toBe(460);
    act(() => h.result.current.setWidth(5000));
    expect(h.result.current.width).toBe(560);
    act(() => h.result.current.setWidth(10));
    expect(h.result.current.width).toBe(360);
  });
  it('stands in the place of the talk where there is no room for both', () => {
    expect(at(600).result.current.fills).toBe(true);
    expect(at(900).result.current.fills).toBe(false);
  });
});
