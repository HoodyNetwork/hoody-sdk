// Bulk Start / Stop / Restart offer only what this sign-in may do, and run only on the selected computers whose state
// allows it: no bulk Restart without the right; a running and a stopped computer selected, Stop
// asks for one computer and stops only the running one.
import { describe, expect, it, vi } from 'vitest';
import { renderPage, screen, userEvent, within } from '@app/testing';
import { interpolate } from '@kit';
import { pickComputers } from './cards.testing';
import page from './page';
import inside from './parts/inside/all/strings.en.json';
import strings from './strings.en.json';
import type { Computer } from './types';
import type * as OpsModule from './parts/ops';

const runs = vi.hoisted(() => [] as [string, string][]);
vi.mock('./parts/ops', async (orig) => {
  const m = await orig<typeof OpsModule>();
  return {
    ...m,
    useLifecycleOps: (reload: () => Promise<unknown>) => {
      const o = m.useLifecycleOps(reload);
      return { ...o, run: (c: Computer, op: Parameters<typeof o.run>[1]) => { runs.push([c.name, op]); return o.run(c, op); } };
    },
  };
});

const open = (state?: string) => renderPage(page, { path: '/computers', ...(state ? { state } : {}) });

describe('computers: bulk changes follow rights and state', () => {
  it('a sign-in without restart offers no bulk Restart (Stop, which it may do, stays)', async () => {
    await open('noRestart');
    await pickComputers('ember', 'borealis');
    expect(await screen.findByRole('button', { name: strings['bulk.stop'] })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: strings['bulk.restart'] })).toBeNull();
    expect(screen.queryByRole('button', { name: inside.snap })).toBeNull();
  }, 60000);

  it('a sign-in that may take snapshots is offered Snapshot, also without rights on the whole account', async () => {
    await open('snapshotsOnly');
    await pickComputers('ember', 'borealis');
    expect(await screen.findByRole('button', { name: inside.snap })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: strings['bulk.stop'] })).toBeNull();
  }, 60000);

  it('a running and a stopped computer selected: Stop asks for one computer and stops only the running one', async () => {
    runs.length = 0;
    await open();
    await pickComputers('borealis', 'cedar'); // one runs, one is stopped
    await userEvent.click(await screen.findByRole('button', { name: strings['bulk.stop'] }));
    const dialog = await screen.findByRole('alertdialog');
    expect(within(dialog).getByText(interpolate(strings['bulk.stop.title_one'], { count: 1 }))).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: strings['menu.stop'] }));
    expect(runs.filter(([, op]) => op === 'stop')).toEqual([['borealis', 'stop']]);
  }, 60000);
});
