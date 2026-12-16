// Vitest: the rename toast's Undo sends the name the change replaced (never the new one again), once, and a send that
// may have gone through opens the name drawer to Check again instead of saying nothing.
import { bootFixtureCore } from '@core';
import { render, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { Toaster } from '@kit';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Data from './data';
import { locks } from './parts/locks';
import page from './page';
import strings from './strings.en.json';

const sent = vi.hoisted(() => ({ calls: [] as unknown[], next: null as null | { outcome: string } }));
vi.mock('./data', async (orig) => {
  const real = await orig<typeof Data>();
  return {
    ...real,
    useRename: () => {
      const r = real.useRename();
      return {
        ...r,
        run: async (v: { alias: string }) => {
          sent.calls.push(v);
          const forced = sent.next;
          sent.next = null;
          return forced ?? r.run(v);
        },
      };
    },
  };
});

beforeEach(() => {
  bootFixtureCore();
  locks.clear();
  sent.calls = [];
  sent.next = null;
});

/** Save a new display name from the drawer and press the newest toast's Undo. */
async function renameThenUndo() {
  render(<Toaster />);
  await renderPage(page, { path: '/account?sheet=name' });
  const dialog = await screen.findByRole('dialog', {}, { timeout: 8000 });
  const field = within(dialog).getByRole('textbox', { name: strings['p.alias'] });
  await userEvent.clear(field);
  await userEvent.type(field, 'Ada L.');
  await userEvent.click(within(dialog).getByRole('button', { name: strings['p.save'] }));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  const undos = await screen.findAllByRole('button', { name: strings['p.undo'] });
  return undos[undos.length - 1]!;
}

describe('rename Undo', () => {
  it('sends the name the change replaced, once', async () => {
    const undo = await renameThenUndo();
    expect(sent.calls).toEqual([{ alias: 'Ada L.' }]);
    await userEvent.click(undo);
    await waitFor(() => expect(sent.calls).toEqual([{ alias: 'Ada L.' }, { alias: 'Ada' }]));
  });

  it('an Undo whose answer is unknown opens the name drawer, which offers Check again', async () => {
    const undo = await renameThenUndo();
    sent.next = { outcome: 'pending' };
    await userEvent.click(undo);
    const dialog = await screen.findByRole('dialog', {}, { timeout: 8000 });
    expect(await within(dialog).findByRole('button', { name: strings['check.again'] })).toBeInTheDocument();
    expect(sent.calls).toEqual([{ alias: 'Ada L.' }, { alias: 'Ada' }]);
  });
});
