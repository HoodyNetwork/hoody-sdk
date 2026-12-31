// The "..." of a server whose list could not be read: its line reads again, and what was read then stands in its own order, with no
// line left over that says it could not be read (kit/overlays/Menu.still.ts would keep it, greyed, for an entry without `relists`).
import { renderPage, screen, waitFor } from '@app/testing';
import { act, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useSyncExternalStore } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { fixtureWorld } from '@core';
import { quick } from '@kit/quick/ask';
import page from '../page';
import type { HaveRead } from '../parts/have/have.data';
import strings from './strings.en.json';

const read = vi.hoisted(() => {
  let state: 'failed' | 'reading' | 'ok' = 'failed';
  const heard = new Set<() => void>();
  return {
    get: () => state,
    set: (next: typeof state) => { state = next; for (const tell of heard) tell(); },
    hear: (tell: () => void) => { heard.add(tell); return () => { heard.delete(tell); }; },
  };
});
// Replaced where the servers enter the menu: more than one read below it knows a server.
vi.mock('../parts/have/have.data', async (orig) => {
  const real = await orig<{ useHave: () => HaveRead }>();
  return {
    ...real,
    useHave: function useLost(): HaveRead {
      const have = real.useHave();
      const state = useSyncExternalStore(read.hear, read.get);
      return state === 'ok' ? have : { ...have, machines: [], pending: state === 'reading', trouble: state === 'failed' ? 'servers' : null, retry: () => read.set('reading') };
    },
  };
});

afterEach(() => act(() => quick.clear()));

const lines = [strings.reading, strings.unread, strings.gone];
const askLynx = () => {
  const lynx = fixtureWorld.servers.find((x) => x.display_name === 'Bright Lynx')!.id;
  const holds = fixtureWorld.computers.find((c) => c.server_id === lynx)!.id;
  act(() => quick.openMenu({ at: document.body, name: 'Bright Lynx', of: { kind: 'server', id: 'a-host-name', holds } }));
};
const drawn = () => screen.queryAllByRole('menuitem').map((x) => x.textContent ?? '');

it('while it reads, the menu is that one line; then the whole list takes its place and the keyboard stands on the first entry', async () => {
  read.set('reading');
  await renderPage(page, { state: 'world', path: '/billing?view=plans' });
  await userEvent.keyboard('{Shift}');
  askLynx();
  await waitFor(() => expect(drawn()).toEqual([strings.reading]), { timeout: 15_000 });
  await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('menuitem')));

  act(() => read.set('ok'));
  await waitFor(() => expect(drawn()[0]).toMatch(/auto-renew/), { timeout: 15_000 });
  await waitFor(() => expect(document.activeElement).toBe(screen.getAllByRole('menuitem')[0]));
  for (const line of lines) expect(drawn()).not.toContain(line);
});

it('with the server read already, it opens with the steps: no line that waits is ever in it', async () => {
  read.set('ok');
  await renderPage(page, { state: 'world', path: '/billing?view=plans' });
  askLynx();
  await waitFor(() => expect(drawn()[0]).toMatch(/auto-renew/), { timeout: 15_000 });
  act(() => quick.clear());
  await waitFor(() => expect(drawn()).toEqual([]));

  // Every line that is ever put into the page from here on, also one that is gone again before it could be painted.
  const seen: string[] = [];
  const watch = new MutationObserver((changes) => { for (const c of changes) for (const n of c.addedNodes) seen.push(n.textContent ?? ''); });
  watch.observe(document.body, { childList: true, subtree: true, characterData: true });
  askLynx();
  await waitFor(() => expect(drawn()[0]).toMatch(/auto-renew/));
  await act(() => new Promise((done) => { setTimeout(done, 50); }));
  watch.disconnect();
  expect(seen.join('\n')).toContain(strings.page);
  for (const line of lines) {
    expect(seen.join('\n')).not.toContain(line);
    expect(drawn()).not.toContain(line);
  }
});

it('pressed, the line reads again, and the steps of the server come in their own order', async () => {
  read.set('failed');
  await renderPage(page, { state: 'world', path: '/billing?view=plans' });
  askLynx();
  const menu = await screen.findByRole('menu', undefined, { timeout: 15_000 });
  const names = () => within(menu).getAllByRole('menuitem').map((x) => x.textContent ?? '').join(' | ');
  await waitFor(() => expect(names()).toBe(`${strings.page} | ${strings.unread}`), { timeout: 15_000 });

  await userEvent.click(within(menu).getByRole('menuitem', { name: strings.unread }));
  await waitFor(() => expect(names()).toBe(strings.reading));
  act(() => read.set('ok'));

  await waitFor(() => expect(names()).toMatch(/^[^|]*auto-renew/));
  expect(names()).toContain(strings.page);
  expect(names()).not.toContain(strings.unread);
  expect(names()).not.toContain(strings.reading);
});
