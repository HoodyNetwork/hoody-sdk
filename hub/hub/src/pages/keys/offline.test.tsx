// Keys: a key made, copied or edited, and a share edited, without a connection. Each is refused at once with its reason, and
// none goes out by itself when the connection is back: a new key or a wider right must never appear long after the press.
import { beforeEach, describe, expect, it } from 'vitest';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { pressOffline } from '@app/testing.offline';
import { resetAttempts } from '@core/attempts';
import { resetChanges } from '@core/changes';
import { setRealm } from '@core/ctx';
import { managedShare, REALM_A, sent, sharedServer } from './fixtures';
import page from './page';
import { resetLedgers } from './share-logic';
import strings from './strings.en.json';
import { pickInsp } from './testInsp';

const LONG = { timeout: 10000 };
const says = (text: string) => () => screen.queryAllByText(text).length;

beforeEach(() => {
  resetAttempts();
  resetChanges();
  resetLedgers();
  sent.create = 0;
  sent.copy = 0;
  sent.edit = 0;
});

const pickKey = () => waitFor(async () => {
  const row = screen.getByRole('row', { name: /ci-deploy/ });
  if (row.getAttribute('aria-selected') !== 'true') await userEvent.click(row);
  expect(screen.getByRole('row', { name: /ci-deploy/ })).toHaveAttribute('aria-selected', 'true');
}, { ...LONG, interval: 300 });

describe('pressed without a connection: refused at once, and nothing goes out when the connection is back', () => {
  it('a new key', async () => {
    await renderPage(page);
    await screen.findByText('ci-deploy', undefined, LONG);
    await userEvent.click(screen.getAllByRole('button', { name: strings['action.new'] })[0]!);
    await userEvent.type(await screen.findByLabelText(strings['nk.name']), 'ci');
    const go = screen.getByRole('button', { name: strings['nk.go'] });
    const said = await pressOffline(() => userEvent.click(go), says(strings['out.refused.OFFLINE']));
    expect(sent.create).toBe(0);
    expect(said).toBeGreaterThan(0);
    // The form is still there: a press now makes it, once.
    await userEvent.click(screen.getByRole('button', { name: strings['nk.go'] }));
    await waitFor(() => expect(sent.create).toBe(1), LONG);
  }, 40000);

  it('a copy with a new secret', async () => {
    await renderPage(page);
    await pickKey();
    await pickInsp(strings['act.copy']);
    const go = within(await screen.findByRole('dialog')).getByRole('button', { name: strings['cp.go'] });
    const said = await pressOffline(() => userEvent.click(go), says(strings['out.refused.OFFLINE']));
    expect(sent.copy).toBe(0);
    expect(said).toBeGreaterThan(0);
  }, 40000);

  it('an edit of what a key may do', async () => {
    await renderPage(page);
    await pickKey();
    await userEvent.click(await screen.findByRole('button', { name: strings['act.editKey'] }));
    const d = await screen.findByRole('dialog', { name: /^Edit / });
    // The end is one of the groups an edit replaces: the key is read again before it goes.
    await userEvent.click(within(d).getByRole('radio', { name: strings['nk.endsNever'] }));
    const said = await pressOffline(() => userEvent.click(within(d).getByRole('button', { name: strings['ed.go'] })), says(strings['out.refused.EDIT_NO_CHECK']));
    expect(sent.edit).toBe(0);
    expect(said).toBeGreaterThan(0);
  }, 40000);

  it("a share's name", async () => {
    sharedServer.reset([managedShare(4, 70, { alias: 'hoody share efghijklmnop Robin' })]);
    await renderPage(page, { state: 'sharedServer', path: '/keys/shared' });
    act(() => setRealm(REALM_A));
    const row = await screen.findByRole('row', { name: /Robin/ }, LONG);
    await userEvent.click(within(row).getByRole('button', { name: /^More for the / }));
    await userEvent.click(within(await screen.findByRole('menu')).getByRole('menuitem', { name: new RegExp(strings['share.editDetails']) }));
    const who = (await screen.findByRole('dialog')).querySelector<HTMLElement>('[data-share-field="who"]')!;
    await userEvent.click(within(who).getByRole('button', { name: strings['share.editChange'] }));
    const name = within(who).getByLabelText(strings['share.who']);
    await userEvent.clear(name);
    await userEvent.type(name, 'Sam');
    const go = within(who).getByRole('button', { name: strings['share.editGo'] });
    const said = await pressOffline(() => userEvent.click(go), () => screen.queryAllByText(/did not change\. Try again/).length);
    expect(sharedServer.sent).toEqual([]);
    expect(said).toBeGreaterThan(0);
  }, 40000);
});
