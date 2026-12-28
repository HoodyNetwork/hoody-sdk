// A delete answered after another key was opened closes only the deleted key's pane. ci-deploy is deleted from its pane, and the
// browser goes back to sdk-readonly while the delete is out: sdk-readonly's pane stays.
import { afterEach, beforeEach, expect, it } from 'vitest';
import { act, cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, reply, type FixtureAnswer } from '@core';
import { resetChanges } from '@core/changes';
import { keys, resetFixtureServer } from './fixtures';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';
import { inspPane, pickInsp } from './testInsp';

const T = { timeout: 8000 };
const w = { gone: false, sent: 0, answer: () => undefined as void };
const first = keys[0]!.id;
const rules = [
  reply(routes.list, () => ({ status: 200, body: { data: keys.filter((k) => !(w.gone && k.id === first)), truncated: false } }) as never),
  reply(routes.remove, async (): Promise<FixtureAnswer<never>> => {
    w.sent += 1;
    await new Promise<void>((go) => (w.answer = go));
    w.gone = true;
    return answers.ok({ ok: true }) as never;
  }),
];
beforeEach(() => {
  w.gone = false;
  w.sent = 0;
});
afterEach(() => {
  cleanup();
  resetChanges();
  resetFixtureServer();
});

const open = (name: RegExp) =>
  waitFor(
    async () => {
      const row = screen.getByRole('row', { name });
      if (row.getAttribute('aria-selected') !== 'true') await userEvent.click(row);
      expect(screen.getByRole('row', { name })).toHaveAttribute('aria-selected', 'true');
    },
    { timeout: 10000, interval: 300 },
  );
const paneTitle = () => inspPane().querySelector('h2[data-hub-title]')?.textContent ?? '';
const answered = async () => {
  await act(async () => void w.answer());
  await waitFor(() => expect(screen.queryByRole('row', { name: /ci-deploy/ })).toBeNull(), { timeout: 10000 });
  await act(async () => void (await new Promise((z) => setTimeout(z, 300))));
};
async function deleteCi() {
  await open(/ci-deploy/);
  await pickInsp(strings['act.deleteKey'], 'ci-deploy');
  const dialog = await screen.findByRole('alertdialog', {}, T);
  await userEvent.click(within(dialog).getByRole('button', { name: strings['del.go'] }));
  await waitFor(() => expect(w.sent).toBe(1), T);
}

it('the key gone back to while the delete is out keeps its pane', async () => {
  const { router } = await renderPage(page, { path: '/keys', rules });
  await open(/sdk-readonly/);
  const readonly = router.state.location.href;
  await deleteCi();
  await act(async () => { await router.navigate({ href: readonly } as never); });
  await waitFor(() => expect(paneTitle()).toMatch(/sdk-readonly/), T);
  await answered();
  expect(router.state.location.href).toBe(readonly);
  expect(paneTitle()).toMatch(/sdk-readonly/);
}, 60_000);

it('control: the deleted key was still open, and its pane closes', async () => {
  await renderPage(page, { path: '/keys', rules });
  await deleteCi();
  await answered();
  expect(paneTitle).toThrow();
}, 60_000);
