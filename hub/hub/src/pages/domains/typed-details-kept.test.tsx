// Vitest: typed owner details are never lost without a question. The command palette's "Find a domain" over a checkout and
// "Domain contacts" over a contact lead to this same page without the drawer: "Discard changes?" comes first, as for
// Close. Nothing typed asks nothing, and closing by the drawer's own button asks once.
import { act, cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { reply, type FixtureAnswer } from '@core';
import kitStrings from '@kit/strings.en.json';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { resetFixtureServer } from './fixtures';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

vi.setConfig({ testTimeout: 60_000 });

afterEach(() => {
  cleanup();
  resetFixtureServer();
});

const WAIT = { timeout: 20_000 };
const ok = (data: unknown): FixtureAnswer => ({ status: 200, body: { statusCode: 200, message: 'OK', data } });
type R = Awaited<ReturnType<typeof renderPage>>;
/** A step the page may hold with its question, so it is never waited for. */
const go = (r: R, href: string) =>
  act(async () => {
    void r.router.navigate({ href } as never);
    await new Promise((res) => setTimeout(res, 20));
  });
const search = (r: R) => r.router.state.location.search as Record<string, unknown>;
const asks = () => screen.findByText(kitStrings['drawer.discardAsk'], undefined, WAIT);
const noAsk = () => expect(screen.queryByText(kitStrings['drawer.discardAsk'])).toBeNull();
const press = async (label: string) => userEvent.click(await screen.findByRole('button', { name: label }, WAIT));

const BUY = 'Buy ada-studio.com';
const EDIT = strings['contact.editTitle'].replace('{{label}}', 'Personal');
const cases = [
  { what: 'a new owner at the checkout', title: BUY, param: 'quote', path: '/domains/new?quote=ada-studio.com', bare: '/domains/new', options: { state: 'empty', rules: [reply(routes.contacts, () => ok({ items: [] }))] } },
  { what: 'a new contact', title: strings['contact.addTitle'], param: 'contact', path: '/domains/contacts?contact=new', bare: '/domains/contacts', options: {} },
  { what: 'a saved contact', title: EDIT, param: 'contact', path: '/domains/contacts?contact=personal-0001', bare: '/domains/contacts', options: {} },
];

describe.each(cases)('$what, and this page without the drawer', ({ title, param, path, bare, options }) => {
  const open = async () => {
    const r = await renderPage(page, { path, ...options });
    const dialog = await screen.findByRole('dialog', { name: title }, WAIT);
    const city = (await within(dialog).findByLabelText(strings['contact.f.city'], undefined, WAIT)) as HTMLInputElement;
    return { r, city };
  };
  const closed = () => waitFor(() => expect(screen.queryByRole('dialog', { name: title })).toBeNull(), WAIT);

  it('typed: asks; Keep editing keeps it, Discard closes the drawer', async () => {
    const { r, city } = await open();
    await userEvent.clear(city);
    await userEvent.type(city, 'Fixtureville');
    await go(r, bare);
    await asks();
    expect(search(r)).toHaveProperty(param);
    await press(kitStrings['drawer.keepEditing']);
    await waitFor(noAsk, WAIT);
    expect(city).toBeInTheDocument();
    expect(city).toHaveValue('Fixtureville');
    await go(r, bare);
    await asks();
    await press(kitStrings['drawer.discard']);
    await closed();
    expect(search(r)).not.toHaveProperty(param);
  });

  it('nothing typed: the drawer closes without a question (control)', async () => {
    const { r } = await open();
    await go(r, bare);
    await closed();
    noAsk();
  });

  it('typed, then closed by Escape: asked once, not again by the address (control)', async () => {
    const { r, city } = await open();
    await userEvent.clear(city);
    await userEvent.type(city, 'Fixtureville');
    await userEvent.keyboard('{Escape}');
    await asks();
    await press(kitStrings['drawer.discard']);
    await closed();
    noAsk();
    expect(search(r)).not.toHaveProperty(param);
  });
});
