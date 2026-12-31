// drawn: The frame's label and the life of the view stream depend on the mounted note and the open panel.
// Ask AI on an open note (NoteAsk.tsx): the button opens the panel on the note's own computer, and what the panel is told follows the
// frame: what is selected, and another thing opened in it. Notes is asked only while the panel is open.
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bootFixtureCore, capture, chooseComputer, fixtureWorld } from '@core';
import { useAskDock } from '@kit';
import { useOpenAbout } from '@kit/askAbout';
import { agentStartText } from '@kit/ask';
import { aboutContext } from '@kit/askAbout.pure';
import { ABOUT_WAIT_MS, aboutHoldsId, aboutTime, aboutWaits } from '@kit/askAboutEnded';
import { toastQueue } from '@kit/states/Toast.store';
import { clearToasts } from '@app/testing.left';
import type { NotesApi } from '../api';
import type { NoteView, NoteViewEvent } from '../aware';
import strings from '../strings.en.json';
import type { Computer, Row } from '../types';
import { NoteAsk } from './NoteAsk';
import type { NoteHead } from './noteHead';

const copy = vi.hoisted(() => vi.fn<(text: string) => Promise<boolean>>());
vi.mock('@kit', async (orig) => ({ ...(await orig<Record<string, unknown>>()), copyText: copy, useGo: () => () => undefined, usePageLink: () => ({ kind: 'hub' }) }));

const [atlas, other] = fixtureWorld.computers as unknown as [{ id: string; project_id: string; server_name: string }, { id: string; project_id: string }];
const NOTE = 'e'.repeat(24), NEXT = 'f'.repeat(24), SECOND = 'd'.repeat(24), THIRD = 'c'.repeat(24), NB = 'b'.repeat(24);
const computer: Computer = { id: atlas.id, projectId: atlas.project_id, name: 'atlas', serverName: atlas.server_name, state: 'running' };
const row: Row = { id: `${atlas.id}~${NOTE}`, computerId: atlas.id, computer: 'atlas', userId: 'a'.repeat(24), note: { id: NOTE, title: 'Pricing', section: '', at: null, hasBody: true }, title: 'Pricing', section: '', at: null };
const TEXT = { type: 'text', from: 'b1', fromAt: 0, to: 'b1', toAt: 4 } as const;
const view = (o: Partial<NoteView> = {}): NoteView => ({ viewId: 'v1', nodeId: NOTE, selection: null, revision: '1', saved: true, focused: true, usedAt: 1, ...o });

function fakeNotes() {
  const streams: { label: string; on: (e: NoteViewEvent) => void; open: boolean }[] = [];
  const present = vi.fn(async (_c: Computer, _nb: string, id: string) => ({ ok: true as const, body: { id, type: 'database', name: 'Roadmap' } }));
  const api = {
    views: (_c: Computer, _nb: string, label: string, on: (e: NoteViewEvent) => void) => { const s = { label, on, open: true }; streams.push(s); return () => { s.open = false; }; },
    present,
  } as unknown as NotesApi;
  const live = () => streams.filter((s) => s.open);
  return { api, present, streams, live, say: (e: NoteViewEvent) => act(async () => { live().forEach((s) => s.on(e)); }) };
}
const el = (n: ReturnType<typeof fakeNotes>, o: { label?: string | null; head?: NoteHead | null; role?: string; row?: Row } = {}) => (
  <NoteAsk row={o.row ?? row} computer={computer} nb={NB} api={n.api} narrow={false} label={o.label === undefined ? 'hub-1' : o.label} head={o.head ?? null} role={o.role ?? 'owner'} />
);
const dock = () => renderHook(() => useAskDock()).result.current;
const open = () => { const d = dock(); act(() => { d.open(); }); };
const told = () => renderHook(() => useOpenAbout()).result.current;

beforeEach(() => { bootFixtureCore({}); act(() => { chooseComputer(atlas); }); const d = dock(); act(() => { d.close(); }); });
afterEach(() => { cleanup(); const d = dock(); act(() => { d.close(); }); });

it('opens the panel on the note\'s own computer', () => {
  act(() => { chooseComputer(other); });
  render(el(fakeNotes()));
  fireEvent.click(screen.getByRole('button', { name: strings['ask.ai'] }));
  expect(dock().isOpen).toBe(true);
  expect(capture().target?.container.id).toBe(atlas.id);
});

it('asks Notes what is open only while the panel is, and an older Notes never', () => {
  const n = fakeNotes();
  const r = render(el(n));
  expect(n.streams).toHaveLength(0);
  open();
  expect(n.live().map((s) => s.label)).toEqual(['hub-1']);
  const d = dock();
  act(() => { d.close(); });
  expect(n.live()).toHaveLength(0);
  open();
  r.rerender(el(n, { label: null }));
  expect(n.live()).toHaveLength(0);
  expect(told()).toMatchObject({ title: 'Pricing', id: row.id });
});

describe('what the panel is told', () => {
  it('the note at once; what is selected in it, by its place, and first a request about it', async () => {
    const n = fakeNotes();
    const r = render(el(n));
    open();
    expect(told()).toMatchObject({ title: 'Pricing' });
    expect(told()?.context).toContain(`--node-id ${NOTE} --format md`);
    expect(told()?.asks?.map((a) => a.id)).toEqual(['sum', 'tasks', 'bot']);
    await n.say({ k: 'snapshot', views: [view({ selection: TEXT })] });
    expect(told()).toMatchObject({ title: 'Pricing', part: strings['note.partText'] });
    expect(told()?.context).toContain('Selected: the text of block b1 from offset 0 to 4.');
    expect(told()?.asks?.map((a) => a.id)).toEqual(['improve', 'sum', 'bot']);
    await n.say({ k: 'lost' });
    expect(told()?.part).toBeUndefined();
    r.rerender(el(n, { head: { nodeId: NOTE, kind: 'page', doors: [], comments: null, canShow: true } }));
    await n.say({ k: 'snapshot', views: [view({ nodeId: NEXT, selection: TEXT })] });
    expect(told()).toMatchObject({ title: 'Pricing' });
    expect(told()?.part, 'a selection on another page is not this note\'s').toBeUndefined();
  });

  it('a Notes without a head line: a link followed in the frame is known by its tab, also while the connection is broken', async () => {
    const n = fakeNotes();
    render(el(n));
    open();
    await n.say({ k: 'snapshot', views: [view()] });
    await n.say({ k: 'changed', view: view({ nodeId: NEXT, selection: TEXT }) });
    await waitFor(() => expect(told()).toMatchObject({ id: `${atlas.id}~${NEXT}`, title: 'Roadmap' }));
    expect(told()?.context).toContain(`records list --notebook-id ${NB} --database-id ${NEXT}`);
    await n.say({ k: 'lost' });
    expect(told()).toMatchObject({ id: `${atlas.id}~${NEXT}`, title: 'Roadmap' });
    await n.say({ k: 'snapshot', views: [view()] });
    expect(told()).toMatchObject({ id: row.id, title: 'Pricing' });
    await n.say({ k: 'changed', view: view({ nodeId: NEXT }) });
    await n.say({ k: 'closed', viewId: 'v1' });
    expect(told()).toBeNull();
  });

  it('another note chosen in the list at once, also while the connection is broken; what its own tab shows after that', async () => {
    const n = fakeNotes();
    const r = render(el(n));
    const second = { ...row, id: `${atlas.id}~${SECOND}`, note: { ...row.note, id: SECOND, title: 'Plans' }, title: 'Plans' };
    open();
    await n.say({ k: 'snapshot', views: [view()] });
    await n.say({ k: 'lost' });
    r.rerender(el(n, { row: second }));
    expect(told()).toMatchObject({ id: second.id, title: 'Plans' });
    await n.say({ k: 'snapshot', views: [view()] });
    expect(told(), 'the tab before it is still listed').toMatchObject({ id: second.id });
    await n.say({ k: 'snapshot', views: [view({ viewId: 'v2', nodeId: SECOND })] });
    await n.say({ k: 'changed', view: view({ viewId: 'v2', nodeId: NEXT }) });
    await waitFor(() => expect(told()).toMatchObject({ id: `${atlas.id}~${NEXT}`, title: 'Roadmap' }));
    r.rerender(el(n));
    expect(told(), 'and back').toMatchObject({ id: row.id, title: 'Pricing' });
  });

  it('the note chosen last, when the tab of one before it is told late', async () => {
    const n = fakeNotes();
    const r = render(el(n));
    const pick = (id: string, title: string) => { r.rerender(el(n, { row: { ...row, id: `${atlas.id}~${id}`, note: { ...row.note, id, title }, title } })); };
    open();
    pick(SECOND, 'Plans');
    await n.say({ k: 'snapshot', views: [view()] });
    expect(told()).toMatchObject({ title: 'Plans' });
    await n.say({ k: 'lost' });
    pick(THIRD, 'Dates');
    await n.say({ k: 'snapshot', views: [view({ viewId: 'v2', nodeId: SECOND })] });
    await n.say({ k: 'lost' });
    expect(told()).toMatchObject({ title: 'Dates' });
    r.rerender(el(n));
    await n.say({ k: 'snapshot', views: [view({ viewId: 'v3', nodeId: THIRD })] });
    expect(told()).toMatchObject({ title: 'Pricing' });
  });

  it('a link followed before the panel was opened, also after another note was chosen', async () => {
    const n = fakeNotes();
    const r = render(el(n));
    r.rerender(el(n, { row: { ...row, id: `${atlas.id}~${SECOND}`, note: { ...row.note, id: SECOND, title: 'Plans' }, title: 'Plans' } }));
    open();
    await n.say({ k: 'snapshot', views: [view({ nodeId: NEXT })] });
    await waitFor(() => expect(told()).toMatchObject({ title: 'Roadmap' }));
  });

  it('the name of a thing that could not be read is read again when Notes is back, and once known not again', async () => {
    const n = fakeNotes();
    n.present.mockResolvedValueOnce({ ok: false } as never);
    render(el(n));
    open();
    await n.say({ k: 'snapshot', views: [view({ nodeId: NEXT })] });
    expect(told()).toMatchObject({ title: strings['note.title'] });
    for (const _ of [1, 2]) {
      await n.say({ k: 'lost' });
      await n.say({ k: 'snapshot', views: [view({ nodeId: NEXT })] });
    }
    await waitFor(() => expect(told()).toMatchObject({ title: 'Roadmap' }));
    expect(n.present.mock.calls.length).toBeLessThanOrEqual(3);
    const reads = n.present.mock.calls.length;
    await n.say({ k: 'lost' });
    await n.say({ k: 'snapshot', views: [view({ nodeId: NEXT })] });
    expect(n.present).toHaveBeenCalledTimes(reads);
  });

  it('nothing once Notes refuses the note, also before it told of any tab, and the note again when it is back', async () => {
    const n = fakeNotes();
    render(el(n));
    open();
    const taken = aboutTime();
    await n.say({ k: 'snapshot', views: [] });
    expect(told(), 'the frame is still opening').toMatchObject({ title: 'Pricing' });
    await n.say({ k: 'refused' });
    expect(aboutHoldsId(row.id, taken)).toBe(false);
    expect(told()).toBeNull();
    await n.say({ k: 'snapshot', views: [view()] });
    expect(told()).toMatchObject({ title: 'Pricing' });
  });

  it('a guest is offered no change', async () => {
    const n = fakeNotes();
    render(el(n, { role: 'guest' }));
    open();
    await n.say({ k: 'snapshot', views: [view({ selection: { type: 'blocks', ids: ['b1'], more: false } })] });
    expect(told()?.part).toBe(strings['note.partBlocks']);
    expect(told()?.asks?.map((a) => a.id)).toEqual(['explain', 'sum', 'bot']);
  });

  it('a database opened in the frame, by its own name and with its own command', async () => {
    const n = fakeNotes();
    const r = render(el(n));
    open();
    r.rerender(el(n, { head: { nodeId: NEXT, kind: 'database', doors: [], comments: null, canShow: true } }));
    await waitFor(() => expect(told()).toMatchObject({ id: `${atlas.id}~${NEXT}`, title: 'Roadmap' }));
    expect(told()?.context).toContain(`records list --notebook-id ${NB} --database-id ${NEXT}`);
    expect(told()?.asks?.map((a) => a.id)).toEqual(['sum', 'tasks']);
  });
});

it.each([
  ['its tab is gone: sharing turned off, or the note deleted', [{ k: 'closed', viewId: 'v1' }], false],
  ['its tab is gone after the person moved on in it', [{ k: 'changed', view: view({ nodeId: NEXT }) }, { k: 'closed', viewId: 'v1' }], false],
  ['it is refused', [{ k: 'refused' }], false],
  ['the connection comes back with no tab', [{ k: 'lost' }, { k: 'snapshot', views: [] }], false],
  ['the person moves on, or the connection breaks', [{ k: 'changed', view: view({ nodeId: NEXT }) }, { k: 'lost' }], true],
] as [string, NoteViewEvent[], boolean][])('a waiting message with this note when %s', async (_why, events, holds) => {
  const n = fakeNotes();
  render(el(n));
  open();
  await n.say({ k: 'snapshot', views: [view()] });
  const taken = aboutTime();
  vi.useFakeTimers();
  try {
    for (const e of events) await n.say(e);
    // Refused is known at once; that no tab comes back, only later.
    if (events.at(-1)?.k !== 'refused') expect(aboutHoldsId(row.id, taken)).toBe(true);
    act(() => { vi.advanceTimersByTime(ABOUT_WAIT_MS); });
    expect(aboutHoldsId(row.id, taken)).toBe(holds);
  } finally { vi.useRealTimers(); }
});

it.each([
  ['the frame only loaded again', NOTE, true],
  ['another page is in the frame that came back', NEXT, false],
] as const)('a message waits while no tab is there: %s', async (_how, back, holds) => {
  const n = fakeNotes();
  render(el(n));
  open();
  await n.say({ k: 'snapshot', views: [view()] });
  const taken = aboutTime(), text = agentStartText('Read', aboutContext(row.id, ['note']))!;
  vi.useFakeTimers();
  try {
    await n.say({ k: 'closed', viewId: 'v1' });
    expect(aboutWaits(text, taken)).toBe(true);
    await n.say({ k: 'changed', view: view({ viewId: 'v2', nodeId: back }) });
    expect(aboutWaits(text, taken)).toBe(!holds);
    act(() => { vi.advanceTimersByTime(ABOUT_WAIT_MS); });
    expect(aboutHoldsId(row.id, taken)).toBe(holds);
  } finally { vi.useRealTimers(); }
});

it('a task for a Bot that could not be copied is tried again from what says so', async () => {
  clearToasts();
  copy.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
  render(el(fakeNotes()));
  open();
  // Read before the press: a hook drawn inside act() has no answer yet.
  const hand = told()?.asks?.find((x) => x.id === 'bot');
  await act(async () => { hand?.onPress?.(); });
  const said = toastQueue().visibleToasts.map((x) => x.content);
  expect(said.map((x) => x.title)).toEqual([strings['bot.notCopied']]);
  expect(said[0]?.action?.label).toBe(strings['action.tryAgain']);
  await act(async () => { said[0]?.action?.onAction(); });
  expect(copy.mock.calls[1]).toEqual(copy.mock.calls[0]);
  expect(toastQueue().visibleToasts.map((x) => x.content.title)).toContain(strings['bot.copied']);
  clearToasts();
});

it('a deleted note is not waited for', async () => {
  const n = fakeNotes();
  render(el(n));
  open();
  await n.say({ k: 'snapshot', views: [view()] });
  const taken = aboutTime();
  n.present.mockResolvedValue({ ok: false, err: { status: 404, code: 'not_found', data: { code: 'not_found', message: 'Not found' } } } as never);
  await n.say({ k: 'closed', viewId: 'v1' });
  expect(aboutHoldsId(row.id, taken)).toBe(false);
});
