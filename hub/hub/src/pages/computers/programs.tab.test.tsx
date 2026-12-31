// Programs & addresses of a computer, what runs: one row per program with its state, everything else unfolds under it.
// Hoody's own programs stand folded at the end; stopping or restarting one of them asks first, without the danger colour.
import { describe, expect, it, vi, afterEach } from 'vitest';
import { heldChanges, programLock } from '@core';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import type * as Kit from '@kit';
import type { PageLink } from '@kit';
import page from './page';
import { hoodyRows, PLACE, placeRow, SLOW, unfoldedRow, words } from './place.testing';
import strings from './strings.en.json';

const logs = vi.hoisted(() => ({ link: undefined as PageLink | null | undefined }));
vi.mock('@kit', async (orig) => {
  const kit = await orig<typeof Kit>();
  return { ...kit, usePageLink: (id: string) => (id === 'logs' && logs.link !== undefined ? logs.link : kit.usePageLink(id)) };
});
afterEach(() => { logs.link = undefined; });

vi.setConfig({ testTimeout: 60_000 });

describe('computers: what runs, on Programs & addresses', () => {
  it('each program is one row with its state; the ones that need a look stand first, folded, with the reason and one button', async () => {
    await renderPage(page, { path: PLACE });
    expect(await placeRow('web')).toHaveTextContent(words['state.works']);
    const worker = await placeRow('worker');
    expect(worker).toHaveTextContent(words['reason.failed']);
    const look = screen.getByRole('region', { name: words['group.look'] });
    expect(look).toContainElement(worker);
    expect(look.compareDocumentPosition(screen.getByRole('region', { name: words['group.web'] })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(worker).getByRole('button', { name: 'worker' })).toHaveAttribute('aria-expanded', 'false');
    expect(within(worker).getByRole('button', { name: `${words['again.start']}: worker` })).toBeInTheDocument();
    expect(within(worker).queryByRole('button', { name: `${words.repair}: worker` })).toBeNull();
    expect(within(worker).queryByRole('region', { name: words['log.last'] })).toBeNull();
    // Its log is one press away, from the reason itself; the press goes then, and the keyboard stands on the row's name. An
    // agent to repair it stands beside the log. A program that works has no such press.
    expect(screen.getAllByRole('button', { name: new RegExp(`^${words['why.name'].replace('{{name}}', '')}`) })).toHaveLength(1);
    await userEvent.click(within(worker).getByRole('button', { name: words['why.name'].replace('{{name}}', 'worker') }));
    const open = await placeRow('worker');
    expect(within(open).getByRole('button', { name: 'worker' })).toHaveFocus();
    expect(within(open).queryByRole('button', { name: words['why.name'].replace('{{name}}', 'worker') })).toBeNull();
    expect(await within(open).findByRole('region', { name: words['log.last'] })).toBeInTheDocument();
    expect(within(open).getByRole('button', { name: `${words.repair}: worker` })).toBeInTheDocument();
    const cron = await placeRow('cron-sync');
    expect(cron).toHaveTextContent(words['state.stopped']);
    expect(within(cron).getByRole('button', { name: `${strings['prog.start']}: cron-sync` })).toBeInTheDocument();
  });

  it("the way to a program's log opens that program on this computer; with the Logs page hidden there is none", async () => {
    logs.link = { kind: 'hub', href: '/logs' };
    const first = await renderPage(page, { path: PLACE });
    expect(within(await unfoldedRow('web')).getByRole('link', { name: `${words.log}: web` }))
      .toHaveAttribute('href', expect.stringMatching(/\/logs\?computer=atlas\.0000000000a1&src=programs&program=1$/));
    first.unmount();
    logs.link = null;
    await renderPage(page, { path: PLACE });
    const row = await unfoldedRow('web');
    expect(await within(row).findByRole('region', { name: words['log.last'] })).toBeInTheDocument();
    expect(within(row).queryByRole('link', { name: new RegExp(words.log) })).toBeNull();
  });

  it("Hoody's own programs are folded away, and a restart of one asks with the accent action, not danger", async () => {
    await renderPage(page, { path: PLACE });
    await placeRow('web');
    expect(screen.queryByText('hoody-agent')).toBeNull();
    await userEvent.click(within(await hoodyRows()).getByRole('button', { name: strings['menu.actions'].replace('{{name}}', 'hoody-agent') }));
    await userEvent.click(await screen.findByRole('menuitem', { name: strings['prog.restart'] }));
    const dialog = await screen.findByRole('alertdialog');
    expect(within(dialog).getByRole('button', { name: strings['prog.restart'] }).className).not.toMatch(/danger/i);
  });

  it('a stop that may have gone through offers a warned Dismiss; confirming frees the row and the lock in core', async () => {
    await renderPage(page, { state: 'pendingPrograms', path: PLACE });
    await userEvent.click(within(await unfoldedRow('web')).getByRole('button', { name: `${strings['prog.stop']}: web` }));
    // Short words in the row; the full sentence is their tip.
    const pill = await within(await placeRow('web')).findByRole('button', { name: strings['op.pill.pending'] }, SLOW);
    await userEvent.click(pill);
    expect(pill).toHaveAccessibleDescription(strings['op.pending']);
    await userEvent.keyboard('{Escape}');
    expect(heldChanges(programLock.stop)).toHaveLength(1);
    await userEvent.click(within(await placeRow('web')).getByRole('button', { name: `${strings['held.dismiss']}: web` }));
    const dialog = await screen.findByRole('alertdialog', { name: strings['held.dismissTitle'] });
    expect(within(dialog).getByText(strings['held.dismissBodyChange'])).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: strings['held.dismissGo'] }));
    await waitFor(async () => expect(within(await placeRow('web')).queryByRole('button', { name: strings['op.pill.pending'] })).toBeNull(), SLOW);
    expect(heldChanges(programLock.stop)).toHaveLength(0);
  });

  it('with its server not known yet, a running computer says so and reads no programs', async () => {
    const r = await renderPage(page, { path: PLACE, state: 'noServer' });
    expect(await screen.findByText(words.noServer.replace('{{name}}', 'atlas'), undefined, SLOW)).toBeInTheDocument();
    expect(screen.queryByText(words.empty)).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
    await new Promise((res) => setTimeout(res, 300));
    const ran = r.queryClient.getQueryCache().getAll().filter((q) => JSON.stringify(q.queryKey).includes('programs') && (q.state.dataUpdatedAt > 0 || q.state.errorUpdatedAt > 0 || q.state.fetchStatus !== 'idle'));
    expect(ran).toEqual([]);
  });

  it('a stopped computer says that its addresses stay', async () => {
    await renderPage(page, { path: PLACE.replace('atlas.00a1', 'cedar.00c3') });
    expect(await screen.findByText(words.off.replace('{{name}}', 'cedar'), undefined, SLOW)).toBeInTheDocument();
    expect(await placeRow('my-app')).toHaveTextContent(words['state.off']);
    expect(screen.queryByRole('button', { name: words.run })).toBeNull();
  });
});
