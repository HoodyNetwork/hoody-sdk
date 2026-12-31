// Vitest: one head over a note, and the title is seen once. The Hub knows the title from its own list and draws it at once. An older
// Notes keeps a bar of its own with the title in it: the Hub's controls then stand in that bar and its title is there to be heard only.
// Which one it is, the computer's Notes tells (`older`), or its silence after the frame has loaded. Where nothing of Notes stands
// in the frame's place (no address, a login asked for, no answer for long), the title is the Hub's to draw.
// eslint-disable-next-line no-restricted-imports -- a router for a part rendered without its page (its side window reads the location), not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterContextProvider } from '@tanstack/react-router';
import { act, cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type * as Core from '@core';
import type { NoteHand } from '../api';
import type { Row } from '../types';

const m = vi.hoisted(() => ({ own: true as boolean | null, login: false }));
vi.mock('@core', async (orig) => ({
  ...(await orig<typeof Core>()),
  useOwnProject: () => m.own,
  doorNeeded: () => m.login,
  openReady: () => Promise.resolve('asks'),
}));

const { NoteDetail } = await import('./NoteDetail');
const { CoreQueryProvider } = await import('@core');
const { default: strings } = await import('../strings.en.json');

const PID = 'c'.repeat(24);
const CID = 'd'.repeat(24);
let place = 0;
let BASE = '';
const router = createRouter({ routeTree: createRootRoute(), history: createMemoryHistory({ initialEntries: ['/notes'] }) });
const rowOf = (letter: string, title: string): Row => ({
  id: `${CID}~${letter.repeat(24)}`, computerId: CID, computer: 'atlas', userId: 'f'.repeat(24),
  note: { id: letter.repeat(24), title, section: 'Work', at: null, hasBody: true }, title, section: 'Work', at: null,
});
interface With { base?: string | null; row?: Row; older?: boolean | undefined; hands?: readonly NoteHand[] }
const view = ({ base = BASE, row = rowOf('e', 'Plan'), older, hands }: With) => (
  <RouterContextProvider router={router}>
    <CoreQueryProvider>
      <NoteDetail row={row} computer={{ id: CID, projectId: PID, name: 'atlas', state: 'running' }} nb={hands ? 'b'.repeat(24) : undefined} older={older} api={(hands ? { hands: () => Promise.resolve(hands) } : {}) as never} base={base} projectId={PID} onOpenTab={() => undefined} onOpenNote={() => undefined} onAll={() => undefined} menu={[{ id: 'delete', label: 'Delete', onAction: () => undefined }]} />
    </CoreQueryProvider>
  </RouterContextProvider>
);
const show = (o: With = {}) => render(view(o));
const heading = (name = 'Plan') => screen.getByRole('heading', { name, level: 2 });
/** DetailHeader `titleUnseen`: there to be heard, not drawn. */
const seen = (name?: string) => !heading(name).hasAttribute('data-unseen');
/** The Hub's controls stand in the program's own bar. */
const inBar = () => document.querySelector('[data-own-bar]') !== null;
const loadFrame = () => act(() => { document.querySelector('iframe')!.dispatchEvent(new Event('load')); });
const controls = () => {
  for (const name of [strings['list.all'], strings['side.details'], strings['action.openNoteTab']]) expect(screen.getByRole('button', { name })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /ask ai/i })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /more actions/i })).toBeInTheDocument();
};

// Another address each time: which Notes was silent is remembered by it.
beforeEach(() => { m.own = true; m.login = false; place++; BASE = `https://${PID}-${CID}-notes-${place}.n12.cloud.example`; });
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); cleanup(); });

it('an older Notes: the controls stand in its own bar from the first moment, the title is heard, not drawn twice', () => {
  show({ older: true });
  expect([seen(), inBar()]).toEqual([false, true]);
  controls();
  loadFrame();
  expect([seen(), inBar()]).toEqual([false, true]);
  controls();
});

it('a Notes nobody knows yet: the title stands at once; loaded and silent for three seconds it is an older one, also for its next note', () => {
  vi.useFakeTimers();
  const v = show();
  expect([seen(), inBar()]).toEqual([true, false]);
  controls();
  loadFrame();
  act(() => { vi.advanceTimersByTime(2_900); });
  expect(inBar()).toBe(false);
  act(() => { vi.advanceTimersByTime(200); });
  expect([seen(), inBar()]).toEqual([false, true]);
  controls();
  v.unmount();
  show({ row: rowOf('a', 'Budget') });
  expect(inBar()).toBe(true);
});

it('a Notes known to share its head, on a slow computer: silence after the note has loaded does not take the title away', () => {
  vi.useFakeTimers();
  show({ older: false });
  loadFrame();
  act(() => { vi.advanceTimersByTime(10_000); });
  expect([seen(), inBar()]).toEqual([true, false]);
  controls();
});

it('a Notes that shares its head: the title stands from the first moment and stays, also for the next note', () => {
  vi.useFakeTimers();
  const win = { postMessage: vi.fn() } as unknown as Window;
  vi.spyOn(HTMLIFrameElement.prototype, 'contentWindow', 'get').mockReturnValue(win as never);
  const v = show();
  expect(seen()).toBe(true);
  loadFrame();
  act(() => { window.dispatchEvent(new MessageEvent('message', { data: { type: 'hoody.notes.head', v: 1, can: ['show'], nodeId: 'e'.repeat(24), kind: 'page', doors: ['comments'], comments: 2 }, source: win, origin: BASE })); });
  act(() => { vi.advanceTimersByTime(10_000); });
  expect([seen(), inBar()]).toEqual([true, false]);
  v.rerender(view({ row: rowOf('a', 'Budget') }));
  expect(seen('Budget')).toBe(true);
});

it('no frame at all (the computer has no address): the title is seen', () => {
  show({ base: null, older: true });
  expect(document.querySelector('iframe')).toBeNull();
  expect([seen(), inBar()]).toEqual([true, false]);
});

it('the computer asks for a login in the frame\'s place: the title is seen', async () => {
  m.login = true;
  show({ older: true });
  expect(seen()).toBe(false);
  await vi.waitFor(() => expect([seen(), inBar()]).toEqual([true, false]));
  expect(document.querySelector('iframe')).toBeNull();
});

it('an older Notes that does not answer for long: the title is seen until the note is there after all', () => {
  vi.useFakeTimers();
  show({ older: true });
  act(() => { vi.advanceTimersByTime(19_000); });
  expect(seen()).toBe(false);
  act(() => { vi.advanceTimersByTime(2_000); });
  expect([seen(), inBar()]).toEqual([true, false]);
  loadFrame();
  expect([seen(), inBar()]).toEqual([false, true]);
});

it('who wrote and who read: named on the faces in the line, each with its time in Details', async () => {
  const at = Date.now() - 3_600_000;
  const people = ['Ada', 'Ben', 'Cleo', 'Dana', 'Eli', 'Finn'].map((name, i): NoteHand => ({ name, kind: 'person' as NoteHand['kind'], did: i < 4 ? 'wrote' : 'read', at }));
  show({ hands: people });
  const faces = await screen.findByRole('button', { name: `${strings['hands.wrote']} Ada, Ben, Cleo, Dana. ${strings['hands.read']} Eli, Finn` });
  expect(within(faces).getByText('+1')).toBeInTheDocument();
  act(() => { faces.click(); });
  const details = await screen.findByRole('dialog');
  for (const p of people) expect(within(details).getByText(p.name)).toBeInTheDocument();
  // An open window stands in the address, which the tests share: the next one starts without it.
  act(() => { within(details).getByRole('button', { name: /close/i }).click(); });
  await vi.waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
});

it('a Notes taken for an older one that shares its head after all: what it says counts, the title is the Hub\'s', () => {
  const win = { postMessage: vi.fn() } as unknown as Window;
  vi.spyOn(HTMLIFrameElement.prototype, 'contentWindow', 'get').mockReturnValue(win as never);
  show({ older: true });
  expect([seen(), inBar()]).toEqual([false, true]);
  act(() => { window.dispatchEvent(new MessageEvent('message', { data: { type: 'hoody.notes.head', v: 1, can: [], nodeId: 'e'.repeat(24), kind: 'page', doors: [] }, source: win, origin: BASE })); });
  expect([seen(), inBar()]).toEqual([true, false]);
});
