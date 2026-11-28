// One eligibility rule for a lifecycle change (view.tsx canRun): a start, stop or restart of a computer held (its answer
// lost) or still out takes that computer out of a bulk change and closes a one-computer confirm, even when the hold
// arrives while the confirm is open. Nothing is sent for it.
import { describe, expect, it, vi } from 'vitest';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { useSyncExternalStore } from 'react';
import { computers } from './fixtures';
import page from './page';
import strings from './strings.en.json';
import type { Computer } from './types';
import type * as OpsModule from './parts/ops';

// `held`: the computer ids whose lifecycle change is held, as the page's ops would report it; a change re-renders the page.
const h = vi.hoisted(() => ({ runs: [] as [string, string][], held: new Set<string>(), subs: new Set<() => void>(), v: 0 }));
vi.mock('./parts/ops', async (orig) => {
  const m = await orig<typeof OpsModule>();
  return {
    ...m,
    useLifecycleOps: (reload: () => Promise<unknown>) => {
      const o = m.useLifecycleOps(reload);
      const v = useSyncExternalStore((f) => { h.subs.add(f); return () => { h.subs.delete(f); }; }, () => h.v);
      const ops = { ...o.ops };
      for (const id of h.held) ops[id] = { kind: 'pending', op: 'restart' };
      void v;
      return { ...o, ops, run: (c: Computer, op: Parameters<typeof o.run>[1]) => { h.runs.push([c.name, op]); return o.run(c, op); } };
    },
  };
});
const idOf = (name: string) => computers.find((c) => c.name === name)!.id;
const hold = (id: string) => act(() => { h.held.add(id); h.v++; for (const f of h.subs) f(); });

async function listRow(name: string): Promise<HTMLElement> {
  const cells = await screen.findAllByText(name, {}, { timeout: 20000 });
  return cells.map((e) => e.closest('[data-row-id]')).find((r) => r && r.tagName !== 'ARTICLE' && !r.querySelector('article')) as HTMLElement;
}
async function openList() {
  h.runs.length = 0;
  h.held.clear();
  await renderPage(page, { path: '/computers' });
  await screen.findAllByText('ember', {}, { timeout: 20000 });
  await userEvent.click(screen.getByRole('radio', { name: /^List$/i }));
}

describe('a lifecycle hold arriving while a confirm is open', () => {
  it('bulk Stop: the held computer drops out, the confirm closes, and nothing is stopped', async () => {
    await openList();
    const row = await listRow('borealis');
    await userEvent.click(within(row).getByRole('checkbox'));
    await userEvent.click(await screen.findByRole('button', { name: strings['bulk.stop'] }));
    expect(await screen.findByRole('alertdialog')).toBeInTheDocument();
    hold(idOf('borealis'));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(h.runs).toEqual([]);
  }, 60000);

  it('bulk Stop with only a held computer selected is off and says why', async () => {
    await openList();
    hold(idOf('borealis'));
    await userEvent.click(within(await listRow('borealis')).getByRole('checkbox'));
    const stop = await screen.findByRole('button', { name: strings['bulk.stop'] });
    expect(stop).toHaveAttribute('aria-disabled', 'true');
    expect(stop).toHaveAccessibleDescription(strings['bulk.noneCan']);
  }, 60000);

  it("one computer's Stop: the confirm closes once its restart is held, and nothing is sent", async () => {
    await openList();
    const row = await listRow('borealis');
    await userEvent.click(within(row).getByRole('button', { name: /Row actions/ }));
    await userEvent.click(await screen.findByRole('menuitem', { name: strings['menu.stop'] }));
    expect(await screen.findByRole('alertdialog')).toBeInTheDocument();
    hold(idOf('borealis'));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(h.runs).toEqual([]);
  }, 60000);
});
