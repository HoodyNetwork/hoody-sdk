// Vitest: "Agent" in a computer's step of Board > Add a program opens the agent's step: "New conversation" first (a pick adds
// links.ts newConvTile, the tile that starts the chat when the person sends), then, on a running computer, its chats (the
// conversation provider's `list`, kit useConversationList) in the Board's realm, or in Global in All realms (it says so); a chat
// pick adds the chat's web tile: its canonical link (links.ts convTile), which tileConv reads back as that chat. Offered for a full
// picker and a provider that lists; no pick is ever an agent program tile (the agent's own page is never framed), and the step's
// "More" has no Conversation row of its own. A failed read is one Try again row, never "no chats"; a computer changed while a read
// is out never shows the old computer's rows; nothing is opened. A chat the Board already holds is marked "On this Board".
import { bootFixtureCore, CoreQueryProvider } from '@core';
import { setRealm } from '@core/ctx';
import { provideConversations, type ConversationProvider, type ConvListAnswer, type ConvListRow, type ShownComputer } from '@kit';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BoardComputer } from '../computers';
import { convTile, convTileUrl, hubOrigin, newConvTile, tileConv, tileNewConv } from '../links';
import { isProgramTile, type Tile } from '../model/boards';
import { Picker, type PickerProps } from './Picker';
import strings from '../strings.en.json';
import { queryTile, tile } from './browse.testkit';

// A running computer's step also draws the apps launcher, which reads the page's router. These tests render the
// Picker alone and are about its own rows: the launcher never loads here (its place shows the loading rows).
vi.mock('../../apps/links', async (orig) => ({ ...(await orig<object>()), loadLauncher: () => new Promise<never>(() => {}) }));

const S = strings as Record<string, string>;
const fill = (k: string, v: Record<string, string>) => S[k]!.replace(/\{\{(\w+)\}\}/g, (_, n: string) => v[n] ?? '');
const R = '0123456789abcdef01234567';
const pc = (id: string, name: string, status = 'running') => ({ id, name, project_id: 'p1', server_name: 'n12', status }) as BoardComputer;
const handle = (name: string, id: string) => `${name}.${id.slice(-4)}`;

interface Ask { at: ShownComputer; realm: string; ok: (rows: ConvListAnswer) => void; no: (e: unknown) => void }
function provider(o: { list?: boolean } = {}) {
  const asks: Ask[] = [];
  const open = vi.fn(() => null);
  const p: ConversationProvider = {
    open,
    ...(o.list === false ? {} : { list: (_acct: string, at: ShownComputer, realm: string) => new Promise<ConvListAnswer>((ok, no) => { asks.push({ at, realm, ok, no }); }) }),
  };
  provideConversations(p);
  return { asks, open };
}
const rowsFor = (at: ShownComputer, realm: string): ConvListRow[] => [
  { ref: { computer: handle(at.name, at.id), realm, sid: 'new-1' }, title: 'Build the dashboard', at: Date.now() - 60_000 },
  { ref: { computer: handle(at.name, at.id), realm, sid: 'old-1' }, title: null, at: null },
];
/** A row's chat as atlas's tile names it: with the end of atlas's id. */
const onAtlas = (r: ConvListRow) => ({ ...r.ref, idEnd: 'c0a7150000000000000000a1'.slice(-12) });
const picker = (p: Partial<PickerProps> = {}) => (
  <CoreQueryProvider>
    <Picker computers={[pc('c0a7150000000000000000a1', 'atlas'), pc('c0a7150000000000000000b2', 'cedar', 'stopped'), pc('c0a7150000000000000000c3', 'birch')]} failed={false} onRetry={() => {}} recents={[]} known={[]} onBoard={[]} realmName="Personal" onComputers={null} onPick={() => {}} {...p} />
  </CoreQueryProvider>
);
/** The Agent tile (first of the computer's Kit), or null. */
const chats = () => queryTile(new RegExp('^' + S['program.agent']));
const AGENT = () => new RegExp('^' + S['program.agent']!);
const optionNames = () => screen.getAllByRole('option').map((o) => o.querySelector('[class*="optionName"]')?.textContent);

afterEach(() => { cleanup(); provideConversations(null); });

describe('Agent in the add menu', () => {
  it('is the first Kit tile of any computer, with a full picker and a provider that lists; More has no Conversation row', async () => {
    bootFixtureCore();
    const user = userEvent.setup();
    provider();
    const r = render(picker());
    await user.click(screen.getByRole('row', { name: /atlas/ }));
    expect(chats()).toHaveAccessibleName(S['program.agent']! + ', ' + S['program.agent.desc']!);
    expect(within(screen.getByRole('grid', { name: S['picker.kit'] })).getAllByRole('row')[0]).toBe(chats());
    expect(within(screen.getByRole('grid', { name: S['picker.more'] })).queryAllByRole('row').map((x) => x.getAttribute('aria-label') ?? '')).not.toContain(expect.stringMatching(/Conversation|chat/));
    await user.click(screen.getByRole('button', { name: 'Back to All computers' }));
    await user.click(screen.getByRole('row', { name: /cedar/ }));
    // A stopped computer has its Agent too: a new conversation tile shows Start until the computer runs.
    expect(chats()).not.toBeNull();
    r.unmount();
    render(picker({ programsOnly: true }));
    // A programs-only picker keeps its lists of options (no frame of tiles).
    await user.click(screen.getByRole('option', { name: /^atlas/ }));
    await screen.findByRole('option', { name: new RegExp('^' + S['program.terminal']) });
    expect(chats()).toBeNull();
    expect(screen.queryByRole('option', { name: AGENT() })).toBeNull();
    cleanup();
    provideConversations(null);
    provider({ list: false });
    render(picker());
    await user.click(screen.getByRole('row', { name: /atlas/ }));
    expect(chats()).toBeNull();
  });

  it("lists New conversation, then the computer's chats in the Board's realm; a pick adds that chat's canonical tile and opens nothing", async () => {
    bootFixtureCore();
    act(() => setRealm(R));
    const user = userEvent.setup();
    const { asks, open } = provider();
    const picked: Tile[] = [];
    render(picker({ onPick: (t) => picked.push(t) }));
    await user.click(screen.getByRole('row', { name: /atlas/ }));
    await user.click(tile(AGENT()));
    await waitFor(() => expect(asks).toHaveLength(1));
    expect(asks[0]).toMatchObject({ realm: R, at: { project: 'p1', id: 'c0a7150000000000000000a1', name: 'atlas', server: 'n12' } });
    expect(screen.queryByText(S['picker.convGlobal']!)).toBeNull();
    const rows = rowsFor(asks[0]!.at, R);
    await act(async () => { asks[0]!.ok(rows); });
    expect(optionNames()).toEqual([S['picker.newConv'], 'Build the dashboard', S['picker.convUntitled']]);
    await user.click(screen.getByRole('option', { name: /Build the dashboard/ }));
    // The tile names atlas for certain: the chat's reference with the end of its computer's id.
    expect(picked).toEqual([convTile(hubOrigin(), onAtlas(rows[0]!), 'Build the dashboard')]);
    expect(tileConv(picked[0])).toEqual({ ...rows[0]!.ref, idEnd: '0000000000a1' });
    expect(open).not.toHaveBeenCalled();
  });

  it('a list read a part at a time ends in More chats: it reads the next part, whose chat (past the first part) can be picked; a failed part says so and reads again', async () => {
    bootFixtureCore();
    act(() => setRealm(R));
    const user = userEvent.setup();
    const { asks } = provider();
    const picked: Tile[] = [];
    render(picker({ onPick: (t) => picked.push(t) }));
    await user.click(screen.getByRole('row', { name: /atlas/ }));
    await user.click(tile(AGENT()));
    await waitFor(() => expect(asks).toHaveLength(1));
    const h = handle(asks[0]!.at.name, asks[0]!.at.id);
    const far: ConvListRow = { ref: { computer: h, realm: R, sid: 's1001' }, title: 'Chat 1001', at: Date.now() - 3_600_000 };
    const parts: Array<{ ok: (a: ConvListAnswer) => void; no: (e: unknown) => void }> = [];
    const more = vi.fn(() => new Promise<ConvListAnswer>((ok, no) => { parts.push({ ok, no }); }));
    await act(async () => { asks[0]!.ok({ rows: rowsFor(asks[0]!.at, R), more }); });
    expect(optionNames()).toEqual([S['picker.newConv'], 'Build the dashboard', S['picker.convUntitled'], S['picker.moreChats']]);
    await user.click(screen.getByRole('option', { name: new RegExp('^' + S['picker.moreChats']) }));
    expect(more).toHaveBeenCalledTimes(1);
    expect(picked, 'More chats picks nothing').toEqual([]);
    await act(async () => { parts[0]!.no(new Error('down')); });
    expect(optionNames()).toEqual([S['picker.newConv'], 'Build the dashboard', S['picker.convUntitled'], S['picker.convMoreFailed']]);
    await user.click(screen.getByRole('option', { name: new RegExp('^' + S['picker.convMoreFailed']) }));
    expect(more).toHaveBeenCalledTimes(2);
    await act(async () => { parts[1]!.ok([far]); });
    expect(optionNames()).toEqual([S['picker.newConv'], 'Build the dashboard', S['picker.convUntitled'], 'Chat 1001']);
    await user.click(screen.getByRole('option', { name: /Chat 1001/ }));
    expect(picked).toEqual([convTile(hubOrigin(), onAtlas(far), 'Chat 1001')]);
  });

  it('in All realms it lists the chats in Global and says so; empty, one sentence says none in Global', async () => {
    bootFixtureCore();
    act(() => setRealm('all'));
    const user = userEvent.setup();
    const { asks } = provider();
    render(picker({ realmName: null }));
    await user.click(screen.getByRole('row', { name: /atlas/ }));
    await user.click(tile(AGENT()));
    await waitFor(() => expect(asks).toHaveLength(1));
    expect(asks[0]!.realm).toBe('global');
    expect(screen.getByText(S['picker.convGlobal']!)).toBeTruthy();
    await act(async () => { asks[0]!.ok([]); });
    // Empty in All realms: one sentence that says both (no chats, in Global).
    expect(screen.getByText(fill('picker.convNoneGlobal', { computer: 'atlas' }))).toBeTruthy();
    expect(screen.queryByText(S['picker.convGlobal']!)).toBeNull();
  });

  it('a failed read is one Try again row (never "no chats"), and Try again reads again', async () => {
    bootFixtureCore();
    act(() => setRealm(R));
    const user = userEvent.setup();
    const { asks } = provider();
    render(picker());
    await user.click(screen.getByRole('row', { name: /atlas/ }));
    await user.click(tile(AGENT()));
    await waitFor(() => expect(asks).toHaveLength(1));
    await act(async () => { asks[0]!.no({ status: 503 }); });
    expect(optionNames()).toEqual([S['picker.newConv'], S['picker.convFailed']]);
    expect(screen.queryByText(/No chats/)).toBeNull();
    await user.click(screen.getByRole('option', { name: new RegExp(S['picker.convFailed']!) }));
    await waitFor(() => expect(asks).toHaveLength(2));
    await act(async () => { asks[1]!.ok(rowsFor(asks[1]!.at, R)); });
    expect(screen.getByRole('option', { name: /Build the dashboard/ })).toBeTruthy();
  });

  it("another computer chosen while a read is out never shows the first computer's rows", async () => {
    bootFixtureCore();
    act(() => setRealm(R));
    const user = userEvent.setup();
    const { asks } = provider();
    render(picker());
    await user.click(screen.getByRole('row', { name: /atlas/ }));
    await user.click(tile(AGENT()));
    await waitFor(() => expect(asks).toHaveLength(1));
    await user.click(screen.getByRole('button', { name: 'Back to All computers' }));
    await user.click(screen.getByRole('row', { name: /birch/ }));
    await user.click(tile(AGENT()));
    await waitFor(() => expect(asks).toHaveLength(2));
    expect(asks[1]!.at.name).toBe('birch');
    await act(async () => { asks[0]!.ok([{ ref: { computer: handle('atlas', asks[0]!.at.id), realm: R, sid: 'atlas-only' }, title: 'Atlas chat', at: 1 }]); });
    expect(screen.queryByText('Atlas chat')).toBeNull();
    await act(async () => { asks[1]!.ok([{ ref: { computer: handle('birch', asks[1]!.at.id), realm: R, sid: 'birch-1' }, title: 'Birch chat', at: 2 }]); });
    expect(screen.getByRole('option', { name: /Birch chat/ })).toBeTruthy();
    expect(screen.queryByText('Atlas chat')).toBeNull();
  });

  // `twin`: the tile of a chat with the same id on a second computer with atlas's name and last four characters.
  it.each([['its tile names the computer for certain', 'own'], ['its tile is one from before (the handle only)', 'old'], ['only a second computer\'s chat with its id is', 'twin']] as const)('a chat already on this Board says so on its row (the other rows carry no mark), %s; picking it is still possible', async (_n, which) => {
    bootFixtureCore();
    act(() => setRealm(R));
    const user = userEvent.setup();
    const { asks } = provider();
    const atlas = { project: 'p1', id: 'c0a7150000000000000000a1', name: 'atlas', server: 'n12' };
    const row = rowsFor(atlas, R)[1]!;
    const onBoardRef = which === 'own' ? onAtlas(row) : which === 'old' ? row.ref : { ...row.ref, idEnd: '1111111100a1' };
    const picked: Tile[] = [];
    // The Board holds the untitled chat under the person's own label: the mark follows the chat, not the label.
    render(picker({ onBoardChats: [convTileUrl(hubOrigin(), onBoardRef)], onPick: (t) => picked.push(t) }));
    await user.click(screen.getByRole('row', { name: /atlas/ }));
    await user.click(tile(AGENT()));
    await waitFor(() => expect(asks).toHaveLength(1));
    await act(async () => { asks[0]!.ok(rowsFor(asks[0]!.at, R)); });
    const marks = screen.getAllByRole('option').map((o) => o.querySelector('[class*="optionMeta"]')?.textContent ?? null);
    expect(marks).toEqual([null, null, which === 'twin' ? null : S['picker.onBoard']]);
    await user.click(screen.getByRole('option', { name: new RegExp(S['picker.convUntitled']!) }));
    expect(tileConv(picked[0])).toEqual(onAtlas(row));
  });

  it('New conversation adds the tile that starts a chat on that computer in the Board\'s realm, never an agent program tile', async () => {
    bootFixtureCore();
    act(() => setRealm(R));
    const user = userEvent.setup();
    const { asks, open } = provider();
    const picked: Tile[] = [];
    render(picker({ onPick: (t) => picked.push(t) }));
    await user.click(screen.getByRole('row', { name: /atlas/ }));
    await user.click(tile(AGENT()));
    await user.click(screen.getByRole('option', { name: new RegExp('^' + S['picker.newConv']!) }));
    const at = { computer: handle('atlas', 'c0a7150000000000000000a1'), realm: R, idEnd: '0000000000a1' };
    const want = newConvTile(hubOrigin(), at, S['picker.newConv']);
    expect(want).not.toBeNull();
    expect(picked).toEqual([want]);
    expect(tileNewConv(picked[0]!)).toEqual(at);
    expect(picked.some((x) => isProgramTile(x))).toBe(false);
    expect(open).not.toHaveBeenCalled();
    // The read of the chats is the step's own; picking New conversation needs none of it.
    expect(asks.length).toBeLessThanOrEqual(1);
  });

  it('on a stopped computer the step offers New conversation only, says the computer is not running, and reads no chats', async () => {
    bootFixtureCore();
    act(() => setRealm('all'));
    const user = userEvent.setup();
    const { asks } = provider();
    const picked: Tile[] = [];
    render(picker({ onPick: (t) => picked.push(t), realmName: null }));
    await user.click(screen.getByRole('row', { name: /cedar/ }));
    await user.click(tile(AGENT()));
    expect(optionNames()).toEqual([S['picker.newConv']]);
    expect(screen.getByText(fill('picker.convStopped', { computer: 'cedar' }))).toBeTruthy();
    await user.click(screen.getByRole('option', { name: new RegExp('^' + S['picker.newConv']!) }));
    // All realms: the chat starts in Global (a chat reference names one realm).
    expect(tileNewConv(picked[0]!)).toEqual({ computer: handle('cedar', 'c0a7150000000000000000b2'), realm: 'global', idEnd: '0000000000b2' });
    expect(asks).toHaveLength(0);
  });
});

// The Agent step by keyboard: the arrows and Enter pick a chat,
// Backspace goes back to the program step (whose first tile takes the focus), and the list (New conversation first) takes
// the focus as the step opens, before the chats' read answers.
describe('Agent in the add menu, by keyboard', () => {
  const stepTitle = () => document.querySelector<HTMLElement>('[aria-current="step"]');
  /** From the computer's step: Agent is the Kit's first tile; Enter opens it. */
  async function toConvTile(user: ReturnType<typeof userEvent.setup>) {
    const kit = within(screen.getByRole('grid', { name: S['picker.kit'] })).getAllByRole('row');
    expect(kit[0]).toHaveAccessibleName(S['program.agent']! + ', ' + S['program.agent.desc']!);
    kit[0]!.focus();
    await user.keyboard('{Enter}');
  }
  async function toConvByKeys(user: ReturnType<typeof userEvent.setup>) {
    await user.click(screen.getByRole('row', { name: /atlas/ }));
    // The computer's step: its first tile takes the focus.
    await waitFor(() => expect(screen.getAllByRole('row')[0]).toHaveFocus());
    await toConvTile(user);
  }

  it('the arrows and Enter pick a chat; the list holds the focus while the read is out and when it answers', async () => {
    bootFixtureCore();
    act(() => setRealm(R));
    const user = userEvent.setup();
    const { asks, open } = provider();
    const picked: Tile[] = [];
    render(picker({ onPick: (t) => picked.push(t) }));
    await toConvByKeys(user);
    await waitFor(() => expect(asks).toHaveLength(1));
    expect(stepTitle()?.textContent).toBe(S['program.agent']);
    const list = (await screen.findAllByRole('listbox'))[0]!; // the step's list (New conversation) takes the focus at once
    await waitFor(() => expect(list).toHaveFocus());
    const rows = rowsFor(asks[0]!.at, R);
    await act(async () => { asks[0]!.ok(rows); });
    expect(list).toHaveFocus();
    await user.keyboard('{ArrowDown}');
    await user.keyboard('{ArrowDown}');
    await user.keyboard('{Enter}');
    expect(picked).toEqual([convTile(hubOrigin(), onAtlas(rows[1]!), S['picker.convUntitled'])]);
    expect(tileConv(picked[0])).toEqual(onAtlas(rows[1]!));
    expect(open).not.toHaveBeenCalled();
  });

  it('Backspace goes back to the program step, whose first tile takes the focus; a read answering after it draws nothing', async () => {
    bootFixtureCore();
    act(() => setRealm(R));
    const user = userEvent.setup();
    const { asks } = provider();
    render(picker());
    await toConvByKeys(user);
    await waitFor(() => expect(asks).toHaveLength(1));
    await act(async () => { asks[0]!.ok(rowsFor(asks[0]!.at, R)); });
    await waitFor(() => expect(screen.getAllByRole('listbox')[0]).toHaveFocus());
    await user.keyboard('{Backspace}');
    expect(stepTitle()?.textContent).not.toBe(S['program.agent']);
    expect(tile(AGENT())).toBeTruthy();
    expect(screen.queryByRole('option', { name: /Build the dashboard/ })).toBeNull();
    await waitFor(() => expect(screen.getAllByRole('row')[0]).toHaveFocus());
    // Back again to the chats, then Backspace while that read is out: its late answer is never drawn on the program step.
    await toConvTile(user);
    await waitFor(() => expect(asks.length).toBeGreaterThanOrEqual(2));
    await waitFor(() => expect(screen.getAllByRole('listbox')[0]).toHaveFocus());
    await user.keyboard('{Backspace}');
    await act(async () => { asks.at(-1)!.ok([{ ref: { computer: handle('atlas', asks.at(-1)!.at.id), realm: R, sid: 'late-1' }, title: 'Late chat', at: 3 }]); });
    expect(screen.queryByText('Late chat')).toBeNull();
    expect(tile(AGENT())).toBeTruthy();
  });
});
