// Vitest: a new conversation tile (the Board's Agent > New conversation) is a composer that starts a chat on its computer through
// the kit's starter (useStarter, kind 'board'), never a frame. Send goes once; while the start is waiting or on its way the
// words stay and Send waits; `notSent` keeps the words with Send it now; a lost answer is `unknown`, never shown as not sent, with
// Check again (a read, never a second start) and Stop tracking; only `opened` changes the tile (onOpenedConv, named after the first
// message). A start this tile did not send is taken only by a tile that holds no words. A retired Agent app tile is one card.
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { createRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createBody } from '@ask/io';
import { cryptReady } from '@core/cryptStore';
import { boot, deferred, onFetch } from '@core/test/env';
import { capture, providers } from '@core';
import { choseModel } from '@kit/pickers/lastModel';
import kitConv from '@kit/agent/Conversation.strings.en.json';
import { attemptTarget, attemptsOf, provideActiveConversations, type ConvRef, type StartAt, type StartOpts, type StartPhase, type StartState, type Starter } from '@kit';
import type { Catalog } from '../embed/catalog';
import catalog from '../embed/catalog.ui.json';
import { computerOf } from '../computers';
import { newConvTile } from '../links';
import { NAME_MAX, tileWithTid, type RetiredTile, type Tile as BoardTile } from '../model/boards';
import strings from '../strings.en.json';
import type { FrameHandle } from './Frame';
import { chatName } from './NewConvTile';
import { Tile, type TileProps } from './Tile';
import { renderTile as render } from './Tile.testing';
import { infoFor, type InfoCtx, type TileInfo } from './tileInfo';

const S = strings as Record<string, string>;
const KS = kitConv as Record<string, string>;
const t = (k: string, v: Record<string, unknown> = {}) => (S[k] ?? k).replace(/\{\{(\w+)\}\}/g, (_, x: string) => String(v[x]));
const site = vi.hoisted(() => ({ origin: 'https://hub.example' }));
vi.mock('@core', async (orig) => ({ ...(await orig<Record<string, unknown>>()), hubSiteOrigin: () => site.origin }));
const ORIGIN = site.origin;
const ID = 'c0a7150000000000000000a1';
const HANDLE = 'atlas.00a1';
const comp = (status: string) => computerOf({ id: ID, name: 'atlas', status, project_id: 'p1', server_name: 'n12' })!;
const ctx = (status: string): InfoCtx => ({ computers: [comp(status)], failed: false, complete: true, cat: catalog as unknown as Catalog, domain: 'cloud.example', origin: ORIGIN, scheme: 'light', t });
const fresh = (): BoardTile => newConvTile(ORIGIN, { computer: HANDLE, realm: 'global' }, S['picker.newConv'])!;
const info = (status = 'running', tile: BoardTile = fresh()): TileInfo => infoFor('s1', tile, ctx(status), { selected: 'global', rows: [] });

/** A fake starter of one place: its phase set by the test (as the provider's), every start and check recorded. */
function fakeStarter() {
  let st: StartState = { door: { ok: true }, phase: { k: 'none' } };
  const subs = new Set<() => void>();
  const starts: Array<[string, StartOpts]> = [];
  const ats: StartAt[] = [];
  const settled: StartPhase[] = [];
  let checks = 0;
  const put = (phase: StartPhase) => { st = { ...st, phase }; subs.forEach((f) => f()); };
  const starter: Starter = {
    state: () => st,
    subscribe: (f) => { subs.add(f); return () => { subs.delete(f); }; },
    start: (text, o) => { if (st.phase.k !== 'none' && st.phase.k !== 'notSent') return false; starts.push([text, o]); put({ k: 'starting' }); return true; },
    check: () => { checks += 1; },
    settle: (shown) => { if (shown !== st.phase) return false; settled.push(shown); put({ k: 'none' }); return true; },
    release: () => {},
  };
  return {
    starter, starts, ats, settled,
    checks: () => checks,
    set: (phase: StartPhase) => act(() => put(phase)),
  };
}

function props(i: TileInfo, over: Partial<TileProps> = {}): TileProps {
  return {
    info: i, domId: 'tile-' + i.slot, active: true, maximised: false, hidden: false, narrow: false, inside: false, reloadKey: 0, frameState: 'loading',
    frameRef: createRef<FrameHandle>(), keys: true, menu: [], menuOpen: false, onMenuOpen: () => undefined, onActivate: () => undefined,
    onReload: () => undefined, onFrameState: () => undefined, onRegister: () => undefined, onBack: () => undefined, onRetry: () => undefined,
    cardActions: <button type="button">Close tile</button>, onOpenComputers: null, heldFrom: null, onOpenBilling: null, power: null, ...over,
  };
}

let fs: ReturnType<typeof fakeStarter>;
beforeEach(() => {
  boot();
  fs = fakeStarter();
  provideActiveConversations({ open: () => null, starter: (_acct, at) => { fs.ats.push(at); return fs.starter; } });
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
});
afterEach(() => { cleanup(); provideActiveConversations(null); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const box = () => screen.getByRole('textbox') as HTMLTextAreaElement;
const sendBtn = () => screen.getByRole('button', { name: KS['agent.send']! });
const type = (text: string) => act(() => { fireEvent.change(box(), { target: { value: text } }); });

describe('a new conversation tile: what it is', () => {
  it('names its computer by handle and realm, with no frame or share address', () => {
    const i = info();
    expect(i.newConv).toEqual({ computer: HANDLE, realm: 'global' });
    expect(i).toMatchObject({ state: 'live', url: null, shareUrl: null, computerName: 'atlas' });
    expect(i.conv).toBeUndefined();
  });

  it('starts on its own computer only, never on a second one with its name and last four characters; a tile from before (the handle only) names neither of two', () => {
    const twin = computerOf({ id: `111111111111111111110${ID.slice(-3)}`, name: 'atlas', status: 'running', project_id: 'p1', server_name: 'n12' })!;
    expect(twin.id.slice(-4)).toBe(ID.slice(-4));
    const own = newConvTile(ORIGIN, { computer: HANDLE, realm: 'global', idEnd: ID.slice(-12) }, S['picker.newConv'])!;
    const on = (tile: BoardTile, ...computers: ReturnType<typeof comp>[]) => infoFor('s1', tile, { ...ctx('running'), computers }, { selected: 'global', rows: [] });
    expect(on(own, twin, comp('running'))).toMatchObject({ state: 'live', computer: { id: ID } });
    expect(on(own, twin)).toMatchObject({ state: 'gone', computer: null });
    expect(on(own, twin).why).toBeUndefined();
    expect(on(fresh(), twin, comp('running'))).toMatchObject({ state: 'gone', computer: null, why: 'unsure' });
  });

  it('an empty box says why Send is off, and the reason goes with the first words', () => {
    render(<Tile {...props(info(), { onOpenedConv: () => true })} />);
    expect(sendBtn()).toHaveAccessibleDescription(S['newConv.empty']!);
    type('hello');
    expect(sendBtn()).not.toHaveAccessibleDescription(S['newConv.empty']!);
  });

  it('a tile from before that finds another computer with the handle: what was typed for the first one does not go on to it', () => {
    const twin = computerOf({ id: `111111111111111111110${ID.slice(-3)}`, name: 'atlas', status: 'running', project_id: 'p1', server_name: 'n12' })!;
    const on = (c: ReturnType<typeof comp>) => props(infoFor('s1', tileWithTid(fresh(), 'tTwoPcs1'), { ...ctx('running'), computers: [c] }, { selected: 'global', rows: [] }), { onOpenedConv: () => true });
    const r = render(<Tile {...on(comp('running'))} />);
    type('for the first one');
    expect(box().value).toBe('for the first one');
    r.rerender(<Tile {...on(comp('running'))} />);
    expect(box().value).toBe('for the first one');
    expect(screen.queryByText(S['newConv.lost']!)).toBeNull();
    r.rerender(<Tile {...on(twin)} />);
    expect(box().value).toBe('');
    // Never silently: said until something is typed here.
    expect(screen.getByText(S['newConv.lost']!)).toBeInTheDocument();
    type('n');
    expect(screen.queryByText(S['newConv.lost']!)).toBeNull();
    // The first computer again: its own words are back.
    r.rerender(<Tile {...on(comp('running'))} />);
    expect(box().value).toBe('for the first one');
  });

  it('two computers fit the tile once text is in it: the words are back once one of them is gone', () => {
    const twin = computerOf({ id: `111111111111111111110${ID.slice(-3)}`, name: 'atlas', status: 'running', project_id: 'p1', server_name: 'n12' })!;
    const on = (...computers: ReturnType<typeof comp>[]) => props(infoFor('s1', tileWithTid(fresh(), 'tTwoPcs2'), { ...ctx('running'), computers }, { selected: 'global', rows: [] }), { onOpenedConv: () => true });
    const r = render(<Tile {...on(comp('running'))} />);
    r.rerender(<Tile {...on(comp('running'), twin)} />);
    expect(screen.getByText(S['tile.unsureBody']!)).toBeInTheDocument();
    r.rerender(<Tile {...on(comp('running'))} />);
    expect(screen.queryByText(S['newConv.lost']!)).toBeNull();
    type('words');
    r.rerender(<Tile {...on(comp('running'), twin)} />);
    expect(screen.getByText(S['tile.unsureBody']!)).toBeInTheDocument();
    r.rerender(<Tile {...on(comp('running'))} />);
    expect(box().value).toBe('words');
    expect(screen.queryByText(S['newConv.lost']!)).toBeNull();
  });

  it('the computer stops with text in the box: the words are back when it runs again, and never in another tile put in the same place', () => {
    const mine = tileWithTid(fresh(), 'tStops1');
    const on = (tile: BoardTile, status: string) => props(infoFor('s1', tile, ctx(status), { selected: 'global', rows: [] }), { onOpenedConv: () => true });
    const r = render(<Tile {...on(mine, 'running')} />);
    type('words');
    r.rerender(<Tile {...on(mine, 'stopped')} />);
    expect(screen.queryByRole('textbox')).toBeNull();
    r.rerender(<Tile {...on(mine, 'running')} />);
    expect(box().value).toBe('words');
    r.rerender(<Tile {...on(tileWithTid(fresh(), 'tStops2'), 'running')} />);
    expect(box().value).toBe('');
    expect(screen.queryByText(S['newConv.lost']!)).toBeNull();
  });

  it('another Board and back (the tile is drawn anew): the words are there, also those of a start on its way, which is still this tile\'s own', async () => {
    const opened = vi.fn((_r: ConvRef, _n: string) => true);
    const p = () => props(info('running', tileWithTid(fresh(), 'tBack1')), { onOpenedConv: opened });
    const first = render(<Tile {...p()} />);
    type('Build the dashboard');
    first.unmount();
    const second = render(<Tile {...p()} />);
    expect(box().value).toBe('Build the dashboard');
    await act(async () => { fireEvent.click(sendBtn()); });
    second.unmount();
    render(<Tile {...p()} />);
    expect(box().value).toBe('Build the dashboard');
    await act(async () => { fireEvent.click(sendBtn()); });
    expect(fs.starts).toHaveLength(1);
    const ref: ConvRef = { computer: HANDLE, realm: 'global', sid: 's10' };
    fs.set({ k: 'opened', ref, from: 'board' });
    expect(opened).toHaveBeenCalledWith({ ...ref, idEnd: ID.slice(-12) }, 'Build the dashboard');
  });

  it('what was written after Send goes on in the box of the chat that opened; nothing is handed on when nothing was written', async () => {
    const draftOf = (sid: string) => attemptsOf(attemptTarget(capture().account ?? '', ID, 'global', sid)).draft;
    const r = render(<Tile {...props(info('running', tileWithTid(fresh(), 'tAfter1')), { onOpenedConv: () => true })} />);
    type('first message');
    await act(async () => { fireEvent.click(sendBtn()); });
    type('first message\n\nand then the second thought');
    fs.set({ k: 'opened', ref: { computer: HANDLE, realm: 'global', sid: 's11' }, from: 'board' });
    expect(draftOf('s11')).toBe('and then the second thought');
    r.unmount();
    render(<Tile {...props(info('running', tileWithTid(fresh(), 'tAfter2')), { onOpenedConv: () => true })} />);
    type('only this');
    await act(async () => { fireEvent.click(sendBtn()); });
    fs.set({ k: 'opened', ref: { computer: HANDLE, realm: 'global', sid: 's12' }, from: 'board' });
    expect(draftOf('s12')).toBe('');
  });

  it('while its computer runs: a composer on its own key owner, never an iframe; stopped: the computer\'s card', () => {
    const r = render(<Tile {...props(info())} onOpenedConv={() => true} />);
    expect(document.querySelector('iframe')).toBeNull();
    expect(box().closest('[data-hub-keys="frame"]')).not.toBeNull();
    expect(screen.getByPlaceholderText(S['newConv.placeholder']!.replace('{{computer}}', 'atlas'))).toBe(box());
    r.unmount();
    render(<Tile {...props(info('stopped'))} onOpenedConv={() => true} />);
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(document.querySelector('iframe')).toBeNull();
  });

  it('without a Board to change (no onOpenedConv) it is the can\'t-be-read card, never a composer that could not land', () => {
    render(<Tile {...props(info())} />);
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.getByText(S['tile.convUnavailableTitle']!)).toBeInTheDocument();
  });
});

describe('a new conversation tile: the start', () => {
  it('what is typed on while a Send waits for the computer’s list stays in the box; the words of the press are sent', async () => {
    await cryptReady();
    choseModel('openai/gpt-5', 'high');
    const gate = deferred();
    onFetch(async () => { await gate.p; return { status: 404, body: {} }; });
    render(<Tile {...props(info())} onOpenedConv={() => true} />);
    type('Build the dashboard');
    await act(async () => { fireEvent.click(sendBtn()); });
    expect(fs.starts).toEqual([]);
    type('Build the dashboard and test it');
    await act(async () => { gate.res(); });
    await vi.waitFor(() => expect(fs.starts.map(([text]) => text)).toEqual(['Build the dashboard']), { timeout: 5000 });
    expect(box().value).toBe('Build the dashboard and test it');
  });

  it('keeps its own pick through a send, then takes the other tab’s choice', async () => {
    await cryptReady();
    // The computer's list can't be read: nothing speaks against the model.
    onFetch(() => ({ status: 404, body: {} }));
    render(<Tile {...props(info())} onOpenedConv={() => true} />);
    // Its name is the model, then the word "Model".
    const button = screen.getByRole('button', { name: /^Hoody Free .*Model$/ });
    const other = /^(?!.*Hoody Free).*gpt-5.*Model$/i;
    act(() => { choseModel('openai/gpt-5'); });
    expect(button).toHaveAccessibleName(other);
    type('Build the dashboard');
    await act(async () => { fireEvent.click(sendBtn()); });
    await vi.waitFor(() => expect(fs.starts).toEqual([['Build the dashboard', { agent: 'general', model: 'openai/gpt-5', strict: false, from: 'board' }]]), { timeout: 5000 });
    act(() => { choseModel(providers.FREE); });
    expect(button).toHaveAccessibleName(other);
    fs.set({ k: 'none' });
    expect(button).toHaveAccessibleName(/^Hoody Free .*Model$/);
  });

  it('pressed before the computer named its models, and it doesn’t have the chosen one: nothing goes out on another until that was said', async () => {
    await cryptReady();
    choseModel('openai/gpt-5');
    const gate = deferred();
    onFetch(async (c) => {
      await gate.p;
      if (/\/models(\?|$)/.test(c.url)) return { status: 200, body: { models: [{ spec: providers.FREE }] } };
      if (/\/providers(\?|$)/.test(c.url)) return { status: 200, body: { providers: [{ id: 'hoody-ai', prefix: 'hoody-ai/', status: { state: 'ready', via: 'included', methods: [] } }] } };
      return { status: 404, body: {} };
    });
    render(<Tile {...props(info())} onOpenedConv={() => true} />);
    type('Build the dashboard');
    await act(async () => { fireEvent.click(sendBtn()); });
    await act(async () => { gate.res(); });
    expect(await screen.findByText(/isn’t available on atlas, so this starts with Hoody Free/, undefined, { timeout: 5000 })).toBeInTheDocument();
    expect(fs.starts).toEqual([]);
    expect(box().value).toBe('Build the dashboard');
    await act(async () => { fireEvent.click(sendBtn()); });
    expect(fs.starts).toEqual([['Build the dashboard', { agent: 'general', model: providers.FREE, strict: false, from: 'board' }]]);
  });

  it('Send starts the chat once on its computer and realm, with the General agent on the free model, Default approvals', async () => {
    render(<Tile {...props(info())} onOpenedConv={() => true} />);
    expect(fs.ats.at(-1)).toEqual({ computer: { project: 'p1', id: ID, name: 'atlas', server: 'n12' }, realm: 'global' });
    type('Build the dashboard');
    await act(async () => { fireEvent.click(sendBtn()); });
    expect(fs.starts).toEqual([['Build the dashboard', { agent: 'general', model: providers.FREE, strict: false, from: 'board' }]]);
    expect(createBody('global', ID, { ...fs.starts[0]![1], helperGates: true })).toEqual({
      realm: 'global', computer: ID, agent: 'general', model: providers.FREE, tool_mode: 'standard', dir_scope: 'home',
      approval: { mode: 'default' }, helper_gates: true, expected_binding: { realm: 'global', computer: ID },
    });
    // Starting: the words stay, Send waits, and a second press sends nothing.
    expect(screen.getByText(t('newConv.starting', { computer: 'atlas' }))).toBeInTheDocument();
    expect(box().value).toBe('Build the dashboard');
    await act(async () => { fireEvent.click(sendBtn()); });
    expect(fs.starts).toHaveLength(1);
  });

  it('notSent keeps the words and offers Send it now, which starts again', async () => {
    render(<Tile {...props(info())} onOpenedConv={() => true} />);
    type('Build the dashboard');
    await act(async () => { fireEvent.click(sendBtn()); });
    fs.set({ k: 'notSent', why: '' });
    expect(screen.getByText(S['newConv.notSent']!)).toBeInTheDocument();
    expect(box().value).toBe('Build the dashboard');
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: S['newConv.again']! })); });
    expect(fs.starts.map((x) => x[0])).toEqual(['Build the dashboard', 'Build the dashboard']);
  });

  it('unknown is never said as not sent: Check again only reads, Stop tracking settles it and says where the chat shows', async () => {
    render(<Tile {...props(info())} onOpenedConv={() => true} />);
    type('Build the dashboard');
    await act(async () => { fireEvent.click(sendBtn()); });
    fs.set({ k: 'unknown' });
    expect(screen.getByText(t('newConv.unknown', { computer: 'atlas' }))).toBeInTheDocument();
    expect(screen.queryByText(S['newConv.notSent']!)).toBeNull();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: S['newConv.check']! })); });
    expect(fs.checks()).toBe(1);
    expect(fs.starts).toHaveLength(1);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: S['newConv.untrack']! })); });
    expect(fs.settled.map((p) => p.k)).toEqual(['unknown']);
    expect(screen.getByText(S['newConv.untracked']!)).toBeInTheDocument();
    expect(fs.starts).toHaveLength(1);
  });

  it('stopped in another window: the words stay, the line says where the chat shows, and a chat of another start is not taken for theirs', async () => {
    const opened = vi.fn((_r: ConvRef, _n: string) => true);
    render(<Tile {...props(info())} onOpenedConv={opened} />);
    type('Build the dashboard');
    await act(async () => { fireEvent.click(sendBtn()); });
    fs.set({ k: 'unknown' });
    fs.set({ k: 'none', stopped: true });
    expect(box().value).toBe('Build the dashboard');
    expect(screen.getByText(S['newConv.untracked']!)).toBeInTheDocument();
    expect(fs.settled).toHaveLength(0);
    // Its own start ended there, so the next chat that opens in this place is somebody else's: a tile with words does not take it.
    fs.set({ k: 'opened', ref: { computer: HANDLE, realm: 'global', sid: 's6' } });
    expect(opened).not.toHaveBeenCalled();
    expect(box().value).toBe('Build the dashboard');
  });

  it('opened: settled first, then the tile becomes that chat\'s conversation tile, named after the first message', async () => {
    const opened = vi.fn((_r: ConvRef, _n: string) => true);
    render(<Tile {...props(info())} onOpenedConv={opened} />);
    type('  Build   the dashboard  ');
    await act(async () => { fireEvent.click(sendBtn()); });
    const ref: ConvRef = { computer: HANDLE, realm: 'global', sid: 's9' };
    fs.set({ k: 'opened', ref, from: 'board' });
    expect(fs.settled.map((p) => p.k)).toEqual(['opened']);
    expect(opened).toHaveBeenCalledTimes(1);
    // With the end of its computer's id: the chat's tile never opens on a second computer with the handle.
    expect(opened).toHaveBeenCalledWith({ ...ref, idEnd: ID.slice(-12) }, 'Build the dashboard');
  });

  it('a start this tile did not send is not taken while the tile holds words; an empty tile takes it', async () => {
    const opened = vi.fn(() => true);
    const r = render(<Tile {...props(info())} onOpenedConv={opened} />);
    type('My own words');
    const ref: ConvRef = { computer: HANDLE, realm: 'global', sid: 's7' };
    fs.set({ k: 'opened', ref });
    expect(opened).not.toHaveBeenCalled();
    expect(fs.settled).toHaveLength(0);
    r.unmount();
    render(<Tile {...props(info())} onOpenedConv={opened} />);
    expect(opened).toHaveBeenCalledWith({ ...ref, idEnd: ID.slice(-12) }, S['picker.convUntitled']);
  });

  it('a conversation tile that cannot be made keeps the tile and says the chat shows in AI', async () => {
    render(<Tile {...props(info())} onOpenedConv={() => false} />);
    type('Build the dashboard');
    await act(async () => { fireEvent.click(sendBtn()); });
    fs.set({ k: 'opened', ref: { computer: HANDLE, realm: 'global', sid: 's8' }, from: 'board' });
    expect(screen.getByText(S['newConv.unlinked']!)).toBeInTheDocument();
  });

  it('a tile name from the first message stays within the Board\'s name limit', () => {
    expect(chatName('Build the dashboard')).toBe('Build the dashboard');
    const long = chatName('x'.repeat(80));
    expect(long.length).toBeLessThanOrEqual(NAME_MAX);
    expect(long.endsWith('…')).toBe(true);
    expect(chatName('a\u0000b\nc')).toBe('a b c');
    expect(chatName('😀'.repeat(40)).length).toBeLessThanOrEqual(NAME_MAX);
    expect(chatName('   ')).toBe('');
  });
});

describe('a retired Agent app tile', () => {
  const retired: RetiredTile = { project: 'p1', computer: ID, retired: 'agent', session: 1 };
  it('is one card whatever the computer\'s state, never a frame: Start a conversation and Remove', async () => {
    for (const status of ['running', 'stopped']) {
      const start = vi.fn();
      const remove = vi.fn();
      const r = render(<Tile {...props(info(status, retired))} onRetiredStart={start} onRemove={remove} />);
      expect(screen.getByText(S['tile.retiredTitle']!)).toBeInTheDocument();
      expect(document.querySelector('iframe')).toBeNull();
      await act(async () => { fireEvent.click(screen.getByRole('button', { name: S['tile.retiredStart']! })); });
      await act(async () => { fireEvent.click(screen.getByRole('button', { name: S['tile.retiredRemove']! })); });
      expect(start).toHaveBeenCalledTimes(1);
      expect(remove).toHaveBeenCalledTimes(1);
      r.unmount();
    }
  });
  it('without a way to start one (computer not known), Remove only', () => {
    render(<Tile {...props(info('running', retired))} onRetiredStart={null} onRemove={() => {}} />);
    expect(screen.queryByRole('button', { name: S['tile.retiredStart']! })).toBeNull();
    expect(screen.getByRole('button', { name: S['tile.retiredRemove']! })).toBeInTheDocument();
  });
});
