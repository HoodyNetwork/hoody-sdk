// A new program opens once the list has been read again. Another program opened while that read is out stays open: the toast
// names the new one, and the list shows it.
import { answers, programRoutes, reply } from '@core';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { beforeEach, expect, it } from 'vitest';
import { many } from './fixtures';
import page from './page';
import { sandboxRoutes } from './sandbox/routes';

const T = { timeout: 8000 };
const w = { added: false, gate: null as Promise<void> | null, open: () => undefined as void };
const rules = [
  reply(programRoutes.overview, async () => {
    if (w.gate) await w.gate;
    const made = { id: 21, name: 'my-app', status: 'stopped', states_known: true, hoody_kit: false, instances: [] };
    return answers.ok({ ...many, programs: [...(many.programs ?? []), ...(w.added ? [made] : [])] });
  }),
  reply(sandboxRoutes.add, () => {
    // The page's own read after this answer waits.
    w.added = true;
    w.gate = new Promise<void>((go) => (w.open = go));
    return answers.ok({ success: true, program: { id: 21, name: 'my-app', command: 'node server.js' } });
  }),
];
beforeEach(() => {
  w.added = false;
  w.gate = null;
});

async function add() {
  const r = await renderPage(page, { state: 'many', path: '/programs', rules });
  await userEvent.click(await screen.findByRole('button', { name: 'Keep a program running' }, T));
  const dlg = await screen.findByRole('dialog', { name: 'Keep a program running' }, T);
  await userEvent.type(within(dlg).getByRole('textbox', { name: /^Name/ }), 'my-app');
  await userEvent.type(within(dlg).getByRole('textbox', { name: /^Command/ }), 'node server.js');
  await userEvent.click(within(dlg).getByRole('button', { name: 'Add program' }));
  await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Keep a program running' })).toBeNull(), T);
  expect(w.gate).not.toBeNull();
  return r;
}
const answer = () => act(async () => {
  w.gate = null;
  w.open();
  await new Promise((z) => setTimeout(z, 300));
});
const openId = (r: Awaited<ReturnType<typeof renderPage>>) => (r.router.state.location.search as Record<string, string | undefined>).sel;

it('another program opened while the list is read stays open', async () => {
  const r = await add();
  await act(async () => { await r.router.navigate({ to: '/programs', search: { sel: 'prog:1' } } as never); });
  await waitFor(() => expect(openId(r)).toBe('prog:1'), T);
  await answer();
  expect(openId(r)).toBe('prog:1');
}, 40_000);

it('control: with nothing opened meanwhile the new program opens', async () => {
  const r = await add();
  await answer();
  await waitFor(() => expect(openId(r)).toBe('prog:21'), T);
}, 40_000);
