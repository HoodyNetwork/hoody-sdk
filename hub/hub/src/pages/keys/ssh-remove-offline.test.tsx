// Keys > SSH key: Remove confirmed without a connection ends at once. It says that nothing was sent, and nothing goes out
// when the connection is back: the key goes only by a press made then.
// eslint-disable-next-line no-restricted-imports -- a test harness for the page, not page code
import { onlineManager } from '@tanstack/react-query';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, renderPage, screen, userEvent, waitFor } from '@app/testing';
import * as C from '@core/changes';
import page from './page';
import { forgetKept } from './parts/SshTab';
import strings from './strings.en.json';
import type * as Data from './data';

const sent = vi.hoisted(() => [] as (string | null)[]);
vi.mock('./data', async (importOriginal) => ({
  ...(await importOriginal<typeof Data>()),
  useSetSshKey: () => async (v: { key: string | null }) => {
    sent.push(v.key);
    return { outcome: 'done' as const };
  },
}));

beforeEach(() => {
  sent.length = 0;
  C.resetChanges();
  forgetKept();
});
afterEach(() => { onlineManager.setOnline(true); });

it('confirmed offline: it ends as not sent, stays so when the connection is back, and a new press removes the key', async () => {
  await renderPage(page);
  await userEvent.click(await screen.findByRole('tab', { name: new RegExp(strings['tab.ssh']) }));
  await userEvent.click(await screen.findByRole('button', { name: strings['ssh.remove'] }, { timeout: 8000 }));
  const go = await screen.findByRole('button', { name: strings['ssh.rmGo'] });
  act(() => onlineManager.setOnline(false));
  await userEvent.click(go);
  // Checked first: what goes out by itself once the connection is back.
  await new Promise((r) => setTimeout(r, 300));
  const saidOffline = screen.queryAllByText(strings['ssh.rmUnread'].replace('{{name}}', 'atlas')).length;
  act(() => onlineManager.setOnline(true));
  await new Promise((r) => setTimeout(r, 1500));
  expect(sent).toEqual([]);
  expect(saidOffline).toBeGreaterThan(0);
  await userEvent.click(screen.getByRole('button', { name: strings['ssh.rmGo'] }));
  await waitFor(() => expect(sent).toEqual([null]), { timeout: 8000 });
}, 40000);
