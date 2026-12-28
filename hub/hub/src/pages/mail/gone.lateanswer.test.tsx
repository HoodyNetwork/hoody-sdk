// A webhook or a domain deleted while the person has gone on to another Email page does not pull them back to its list.
import { afterEach, expect, it } from 'vitest';
import { act, cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, reply } from '@core';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const WAIT = { timeout: 8000 };
const ALL = { realms: [], realmId: 'all', computers: [] };
type Page = Awaited<ReturnType<typeof renderPage>>;
afterEach(() => cleanup());

/** A route answered only when `answer` is called. */
function held(route: Parameters<typeof reply>[0], data: Record<string, unknown>) {
  let open!: () => void;
  const gate = new Promise<void>((res) => { open = res; });
  let asked = 0;
  const rule = reply(route, async () => {
    asked += 1;
    await gate;
    return answers.ok({ statusCode: 200, message: 'OK', data });
  });
  return {
    rule,
    out: () => waitFor(() => expect(asked).toBe(1), WAIT),
    answer: () => act(async () => { open(); await new Promise((r) => setTimeout(r, 300)); }),
  };
}
const go = (r: Page, href: string) => act(async () => { await r.router.navigate({ href } as never); });
const at = (r: Page) => r.router.state.location;
const remove = async (item: string) => {
  await userEvent.click((await screen.findAllByRole('button', { name: /more|actions|⋯/i }, WAIT))[0]!);
  const entry = await screen.findByRole('menuitem', { name: new RegExp(item) }, WAIT);
  await waitFor(() => expect(entry).not.toHaveAttribute('aria-disabled', 'true'), WAIT);
  await userEvent.click(entry);
  const sure = await screen.findByRole('alertdialog', undefined, WAIT);
  await waitFor(() => expect(within(sure).getByRole('button', { name: item })).not.toHaveAttribute('aria-disabled', 'true'), WAIT);
  await userEvent.click(within(sure).getByRole('button', { name: item }));
};

it('a webhook: the page opened since stays', async () => {
  const h = held(routes.hookRemove, { id: '400000000000000000000001', removed: true });
  const r = await renderPage(page, { path: '/mail/hooks/400000000000000000000001', shell: ALL, rules: [h.rule] });
  await remove(strings['hook.remove']);
  await h.out();
  await go(r, '/mail/addresses');
  await h.answer();
  expect(at(r).pathname).toMatch(/\/mail\/addresses$/);
});

it('a webhook whose page is still shown: its list, as before', async () => {
  const h = held(routes.hookRemove, { id: '400000000000000000000001', removed: true });
  const r = await renderPage(page, { path: '/mail/hooks/400000000000000000000001', shell: ALL, rules: [h.rule] });
  await remove(strings['hook.remove']);
  await h.out();
  await h.answer();
  await waitFor(() => expect(at(r).pathname).toMatch(/\/mail\/hooks$/), WAIT);
});

it('a domain: the page opened since stays', async () => {
  const h = held(routes.domainRemove, { deleted: true });
  const r = await renderPage(page, { path: '/mail/domains/d00000000000000000000001', realm: 'all', shell: ALL, rules: [h.rule] });
  await remove(strings['domain.remove']);
  await h.out();
  await go(r, '/mail/addresses');
  await h.answer();
  expect(at(r).pathname).toMatch(/\/mail\/addresses$/);
});
