// The Remove question of a stopped program does not say that a removal stops it. When the program starts elsewhere while the
// question is open, the question closes (nothing is sent), and a new one says it.
import { answers, programRoutes, queryClient, reply } from '@core';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { beforeEach, expect, it } from 'vitest';
import { many } from './fixtures';
import page from './page';
import { removeRoute, removeStore } from './parts/remove';
import strings from './strings.en.json';

const w = { started: false, sends: 0 };
const rules = [
  reply(programRoutes.overview, () => answers.ok({
    ...many,
    programs: (many.programs ?? []).map((p) => (p.id === 6 && w.started ? { ...p, status: 'running', instances: [{ port: 3100, status: 'running', pid: 4100, uptime_s: 5 }] } : p)),
  })),
  reply(removeRoute, () => {
    w.sends += 1;
    return answers.ok({ success: true, id: 6 });
  }),
];
beforeEach(() => {
  removeStore.reset();
  w.started = false;
  w.sends = 0;
});

async function ask() {
  const row = await waitFor(() => {
    const r = screen.getAllByText('docs-preview').map((el) => el.closest('tr')).find((tr): tr is HTMLTableRowElement => !!tr);
    if (!r) throw new Error('no row');
    return r;
  }, { timeout: 10000 });
  await userEvent.click(within(row).getByRole('button', { name: 'Row actions' }));
  await userEvent.click(within(await screen.findByRole('menu')).getByRole('menuitem', { name: /^Remove docs-preview/ }));
  return screen.findByRole('alertdialog');
}
const readAgain = () => act(async () => void (await queryClient.invalidateQueries()));

it('a program started since the question was asked closes it; the next question says it is running', async () => {
  await renderPage(page, { state: 'many', path: '/programs', rules });
  expect(await ask()).not.toHaveTextContent(strings['rm.running']);
  w.started = true;
  await readAgain();
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull(), { timeout: 8000 });
  expect(w.sends).toBe(0);
  expect(await ask()).toHaveTextContent(strings['rm.running']);
}, 40_000);

it('control: read again while it is still stopped, the question stays', async () => {
  await renderPage(page, { state: 'many', path: '/programs', rules });
  await ask();
  await readAgain();
  await act(async () => void (await new Promise((z) => setTimeout(z, 300))));
  expect(screen.getByRole('alertdialog')).toBeInTheDocument();
}, 40_000);
