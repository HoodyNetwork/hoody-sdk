// drawn: whether a question opens from the address is known only to the drawn page
// Vitest: a question about a VM stands in the address (?win=) and belongs to the computer it was asked on. On another computer that
// has a VM of the same name, Forward opens nothing.
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { capture, fixtureWorld } from '@core';
import { setTarget } from '@core/ctx';
import { beforeEach, expect, it, vi } from 'vitest';
import { world } from './fixtures';
import { freshVms, resetChangeFixtures } from './fixtures.ports';
import page from './page';
import strings from './strings.en.json';

vi.setConfig({ testTimeout: 45000 });
const WAIT = { timeout: 10000 };
const say = (key: keyof typeof strings, vars: Record<string, string | number>): string =>
  Object.entries(vars).reduce((s, [k, v]) => s.replaceAll(`{{${k}}}`, String(v)), strings[key]);
const question = () => screen.queryByText(strings['storage.disc.ejectBodyStopped']);
const drives = () => screen.findByRole('list', { name: say('storage.discs.label', { vm: 'win11' }) }, WAIT);
const show = (win = '') => {
  const vms = freshVms();
  (vms.find((v) => v.name === 'win11')!.spec as { cdroms: (string | null)[] }).cdroms = ['/isos/first.iso', null];
  return renderPage(page, { path: `/vms/win11?tab=storage${win}`, rules: world({ vms }) });
};
beforeEach(() => resetChangeFixtures());

it('Eject asked on one computer: Forward opens it there again, and not on another one', async () => {
  const { router } = await show();
  const row = within(await drives()).getByText(new RegExp(`^${say('storage.slot', { n: 1 })}`)).closest('li')!;
  await userEvent.click(within(row).getByRole('button', { name: /more actions/i }));
  await userEvent.click(await screen.findByRole('menuitem', { name: new RegExp(`^${strings['storage.disc.eject']}`) }, WAIT));
  await waitFor(() => expect(question()).not.toBeNull(), WAIT);
  const asked = router.state.location.searchStr;
  await act(async () => { router.history.back(); });
  await waitFor(() => expect(question()).toBeNull(), WAIT);
  await act(async () => { router.history.forward(); });
  await waitFor(() => expect(question()).not.toBeNull(), WAIT);
  await act(async () => { router.history.back(); });
  await waitFor(() => expect(question()).toBeNull(), WAIT);
  const here = capture().target!;
  const other = fixtureWorld.computers.find((c) => c.id !== here.container.id && c.status === 'running')!;
  await act(async () => { setTarget({ project: here.project, container: { id: other.id, server_name: other.server_name ?? 's' } }); });
  await drives();
  await act(async () => { router.history.forward(); });
  await waitFor(() => expect(router.state.location.searchStr).toBe(asked), WAIT);
  await drives();
  await act(async () => { await Promise.resolve(); });
  expect(question()).toBeNull();
});

it('a short link that names no computer opens it for the one shown', async () => {
  await show('&win=eject.1');
  await waitFor(() => expect(question()).not.toBeNull(), WAIT);
});
