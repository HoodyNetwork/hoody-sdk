// A create form left while its save is out (Ctrl+K leads to another one) closes nothing when the answer comes: the form open by then
// stays, with what was typed. The same form left and opened again is another form too. (The kit's drawer hook decides it, for every
// form in the address: kit/overlays/Drawer.param.test.tsx.) The cases are desktop-fix's.
import { afterEach, describe, expect, it } from 'vitest';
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
const form = (title: string) => screen.findByRole('dialog', { name: new RegExp(title) }, WAIT);
const press = async (d: HTMLElement, name: string) => {
  await waitFor(() => expect(within(d).getByRole('button', { name })).not.toHaveAttribute('aria-disabled', 'true'), WAIT);
  await userEvent.click(within(d).getByRole('button', { name }));
};
const typed = (d: HTMLElement, field: string) => within(d).getByRole('textbox', { name: field });

describe('a form left while its save is out', () => {
  it('New alias, then New mailbox: the mailbox form stays with its text', async () => {
    const h = held(routes.addressAdd, { id: 'ad0000000000000000000099', address: 'shop@ada.example.test', kind: 'alias', state: 'active' });
    const r = await renderPage(page, { path: '/mail/addresses?new=alias', shell: ALL, rules: [h.rule] });
    const alias = await form(strings['addr.newAlias']);
    await userEvent.type(typed(alias, strings['addr.local']), 'shop');
    await press(alias, strings['addr.createAlias']);
    await h.out();
    await go(r, '/mail/addresses?new=mailbox');
    await userEvent.type(typed(await form(strings['addr.newMailbox']), strings['addr.local']), 'office');
    await h.answer();
    expect(at(r).search).toMatchObject({ new: 'mailbox' });
    expect(typed(await form(strings['addr.newMailbox']), strings['addr.local'])).toHaveValue('office');
  });

  it('New alias, then New throwaway: another form, not the same one with a new title', async () => {
    const h = held(routes.addressAdd, { id: 'ad0000000000000000000099', address: 'shop@ada.example.test', kind: 'alias', state: 'active' });
    const r = await renderPage(page, { path: '/mail/addresses?new=alias', shell: ALL, rules: [h.rule] });
    const alias = await form(strings['addr.newAlias']);
    await userEvent.type(typed(alias, strings['addr.local']), 'shop');
    await press(alias, strings['addr.createAlias']);
    await h.out();
    await go(r, '/mail/addresses?new=throwaway');
    await form(strings['addr.newThrowaway']);
    await h.answer();
    expect(at(r).search).toMatchObject({ new: 'throwaway' });
    expect(await form(strings['addr.newThrowaway'])).toBeInTheDocument();
  });

  it('Block a sender, left and opened again: the second form stays with its text', async () => {
    const h = held(routes.senderRuleAddAccount, { id: '700000000000000000000099', list: 'block', match: 'address', value: 'one@example.test', mailbox_id: null, note: null });
    const r = await renderPage(page, { path: '/mail/senders?new=1', shell: ALL, rules: [h.rule] });
    const first = await form(strings['senders.addBlock']);
    await userEvent.type(typed(first, strings['senders.address']), 'one@example.test');
    await press(first, strings['senders.blockGo']);
    await h.out();
    await go(r, '/mail/senders');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull(), WAIT);
    await go(r, '/mail/senders?new=1');
    await userEvent.type(typed(await form(strings['senders.addBlock']), strings['senders.address']), 'two@');
    await h.answer();
    expect(typed(await form(strings['senders.addBlock']), strings['senders.address'])).toHaveValue('two@');
  });

  it('Add forwarding address, left and opened again: the second form stays, and the tab too', async () => {
    const h = held(routes.destinationAdd, { id: 'de0000000000000000000099', address: 'one@example.test', state: 'pending', pause_reason: null, confirm_sends: 1 });
    const r = await renderPage(page, { path: '/mail/forwarding?new=destination', shell: ALL, rules: [h.rule] });
    const first = await form(strings['fwd.addDest']);
    await userEvent.type(typed(first, strings['senders.address']), 'one@example.test');
    await press(first, strings['fwd.addGo']);
    await h.out();
    await go(r, '/mail/forwarding');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull(), WAIT);
    await go(r, '/mail/forwarding?new=destination');
    await userEvent.type(typed(await form(strings['fwd.addDest']), strings['senders.address']), 'two@');
    await h.answer();
    expect(typed(await form(strings['fwd.addDest']), strings['senders.address'])).toHaveValue('two@');
    // Nor does the first answer turn the page to another tab once the second form is left (empty, so it goes with no question).
    await userEvent.clear(typed(await form(strings['fwd.addDest']), strings['senders.address']));
    await go(r, '/mail/forwarding');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull(), WAIT);
    await act(async () => { await new Promise((res) => setTimeout(res, 100)); });
    expect(at(r).search).not.toHaveProperty('tab');
  });
});
