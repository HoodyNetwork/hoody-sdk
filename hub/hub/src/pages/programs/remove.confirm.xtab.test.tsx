// The Remove confirm while another tab removes the same program (parts/RemoveProgram.tsx askedOk): this tab's
// removal store knows nothing of that send, so core's lists are read (sandbox/busy.ts removalOut). A new ask is
// refused while it is out; a confirm already open closes, so it takes no press that could not be sent.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Core from '@core';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import * as C from '@core/changes';
import { snapshot } from '@core/ctx';
import { routes } from './data';
import { many } from './fixtures';
import { opsStore } from './parts/ops';
import { REMOVE_LOCK, removeRoute, removeStore } from './parts/remove';
import page from './page';
import strings from './strings.en.json';

const sends = vi.hoisted(() => [] as string[]);
vi.mock('@core', async (orig) => {
  const real = await orig<typeof Core>();
  return {
    ...real,
    bootFixtureCore: (o: Parameters<typeof real.bootFixtureCore>[0] = {}) => {
      const overview = real.reply(routes.overview, () => real.answers.ok(many));
      const remove = real.reply(removeRoute, (req) => {
        const id = /\/programs\/remove\/([^/?]+)/.exec(req.path)?.[1] ?? '';
        sends.push(id);
        return real.answers.ok({ success: true, id: Number(id) });
      });
      return real.bootFixtureCore({ ...o, rules: [overview, remove, ...(o.rules ?? [])] });
    },
  };
});

const outs: Array<() => void> = [];
/** Tab A sends a removal of program `id` on the computer shown and its request stays out (page.lifecycle.xtab's). */
async function removalOutInA(id: string, name: string) {
  const at = snapshot();
  const target = at.target as NonNullable<typeof at.target>;
  const meta = { base: 'lock:' + REMOVE_LOCK, target: { project: { id: target.project.id }, container: { id: target.container.id } }, realm: at.realm, identity: { id, name }, by: 'q:test@' + REMOVE_LOCK };
  let open: (v: { outcome: 'pending'; idem: string }) => void = () => {};
  const p = new Promise<{ outcome: 'pending'; idem: string }>((r) => { open = r; });
  outs.push(() => open({ outcome: 'pending', idem: 'K-after' }));
  const send = vi.fn((_k: string | undefined) => p);
  void C.guarded(C.realmScoped(`${REMOVE_LOCK}|${id}`), 'd', send, meta as never);
  for (let i = 0; i < 20 && !send.mock.calls.length; i++) await Promise.resolve();
  expect(send).toHaveBeenCalledTimes(1);
  await act(async () => { C.reloadChangesForTests(); });
}

async function askRemove(name: string) {
  await screen.findAllByRole('button', { name: `Restart ${name}` });
  const row = screen.getAllByText(name).map((el) => el.closest('tr')).find((tr): tr is HTMLTableRowElement => !!tr);
  if (!row) throw new Error('no row');
  await userEvent.click(within(row).getByRole('button', { name: 'Row actions' }));
  await userEvent.click(within(await screen.findByRole('menu')).getByRole('menuitem', { name: new RegExp(`^Remove ${name}`) }));
  return screen.findByRole('alertdialog');
}
const SLOW = 40000;

beforeEach(() => {
  C.resetChanges();
  opsStore.reset();
  removeStore.reset();
  sends.length = 0;
});
afterEach(async () => { for (const o of outs.splice(0)) o(); for (let i = 0; i < 50; i++) await Promise.resolve(); });

describe('programs: the Remove confirm while another tab removes the program', () => {
  it('another tab\'s removal of it going out closes the open confirm; nothing is sent from here', async () => {
    await renderPage(page, { state: 'many', path: '/programs' });
    const dialog = await askRemove('web');
    expect(within(dialog).getByRole('button', { name: strings['rm.go'] })).toBeTruthy();
    await removalOutInA('1', 'web');
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(sends).toEqual([]);
  }, SLOW);

  it('another tab\'s removal of ANOTHER program leaves the confirm open, and its Confirm sends this one', async () => {
    await renderPage(page, { state: 'many', path: '/programs' });
    const dialog = await askRemove('web');
    await removalOutInA('6', 'docs-preview');
    await act(() => new Promise<void>((r) => setTimeout(r, 200)));
    expect(screen.queryByRole('alertdialog')).not.toBeNull();
    await userEvent.click(within(dialog).getByRole('button', { name: strings['rm.go'] }));
    await waitFor(() => expect(sends).toEqual(['1']), { timeout: 10000 });
  }, SLOW);
});
