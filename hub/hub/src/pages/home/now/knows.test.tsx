// The overview says "Nothing waits for you." only once the computers have said their versions, which are read last. A restart that is
// found then takes the sentence's place, and its row stands under what is finished: nothing that stood there moves.
import { act } from '@testing-library/react';
import { useSyncExternalStore } from 'react';
import { beforeEach, expect, it, vi } from 'vitest';
import { renderPage, screen, waitFor } from '@app/testing';
import states from '@kit/states/Heard.strings.en.json';
import page from '../page';
import type { Versions } from '../parts/useVersions';
import '../testWaits';
import home from '../strings.en.json';
import strings from './strings.en.json';

const store = vi.hoisted(() => ({ now: undefined as unknown, all: new Set<() => void>() }));
const late: Versions = { waits: [], heard: { reading: true, unread: [] } };
const tell = (v: Versions) => act(() => { store.now = v; store.all.forEach((f) => f()); });
vi.mock('../parts/useVersions', async (load) => ({
  ...(await load<object>()),
  useVersions: () => useSyncExternalStore((f) => { store.all.add(f); return () => { store.all.delete(f); }; }, () => store.now),
}));
beforeEach(() => { store.now = late; });

const open = async () => {
  await renderPage(page, { state: 'calm' });
  const done = await screen.findByRole('region', { name: strings.done });
  await waitFor(() => expect(done).toBeVisible());
  return done;
};
const restart = { id: 'a'.repeat(24), name: 'atlas', handle: 'atlas.aaaa', target: { project: { id: 'b'.repeat(24) }, container: { id: 'a'.repeat(24) } }, fact: { id: 'a'.repeat(24), at: Date.now(), started: null, programs: { running: '20261224-101112', newest: '20261228-124500', ready: true }, later: false } } as unknown as Versions['waits'][number];

it('while a computer has not said its version it catches up, and says that nothing waits only after that', async () => {
  await open();
  expect(await screen.findByText(states.reading)).toBeInTheDocument();
  expect(screen.queryByText(strings['say.calm'])).toBeNull();
  tell({ waits: [], heard: { reading: false, unread: [] } });
  expect(await screen.findByText(strings['say.calm'])).toBeInTheDocument();
});

it('names the computer that could not be read, never "nothing"', async () => {
  store.now = { waits: [], heard: { reading: false, unread: ['zephyr'] } } satisfies Versions;
  await open();
  // A name of its own: "Finished" names the sample's computers in the same words where it could not read them.
  expect(await screen.findByText(states.missing.replace('{{names}}', 'zephyr'))).toBeInTheDocument();
  expect(screen.queryByText(strings['say.calm'])).toBeNull();
});

it('a computer that was given up and answers after all pushes nothing away either', async () => {
  store.now = { waits: [], heard: { reading: false, unread: ['zephyr'] } } satisfies Versions;
  const done = await open();
  expect(await screen.findByText(states.missing.replace('{{names}}', 'zephyr'))).toBeInTheDocument();
  tell({ waits: [restart], heard: { reading: false, unread: [] } });
  const waits = await screen.findByRole('region', { name: home['needs.title'] });
  await waitFor(() => expect(waits).toBeVisible());
  expect(done.isConnected).toBe(true);
  expect(done.compareDocumentPosition(waits) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});

it('a restart found late never stood behind "nothing", and its row comes under what is finished', async () => {
  const done = await open();
  tell({ waits: [restart], heard: { reading: false, unread: [] } });
  const waits = await screen.findByRole('region', { name: home['needs.title'] });
  await waitFor(() => expect(waits).toBeVisible());
  expect(done.isConnected).toBe(true);
  expect(done.compareDocumentPosition(waits) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(screen.queryByText(strings['say.calm'])).toBeNull();
});
