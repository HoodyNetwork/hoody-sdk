// Vitest: Link settings' delete confirm belongs to one opening of the settings, on the page itself. Asked, then the settings go without
// an answer (Back, another Bot) or with one (the link is deleted): the address keeps no question, so the next opening shows the
// settings, never that confirm.
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { beforeAll, expect, it } from 'vitest';
import page from './page';
import strings from './strings.en.json';

const CHIEF = 'c-atlas~a1b2c3d4e5f60718293a4b5c~chief';
const SUPPORT = 'c-atlas~a1b2c3d4e5f60718293a4b5c~support';
const at = (bot: string) => `/bots?sel=${encodeURIComponent(bot)}&tab=link`;
type Page = Awaited<ReturnType<typeof renderPage>>;
const search = (r: Page) => r.router.state.location.search as Record<string, unknown>;
const question = () => screen.queryByRole('alertdialog', { name: strings['linkSet.deleteTitle'] });

beforeAll(async () => { await import('./view'); }, 180_000);

/** The settings as the page's own button opens them. */
async function openSettings() {
  await userEvent.click(await screen.findByRole('button', { name: strings['addr.limits'] }, { timeout: 20_000 }));
  return screen.findByRole('dialog', { name: strings['linkSet.title'] }, { timeout: 20_000 });
}
async function asked() {
  const r = await renderPage(page, { path: at(CHIEF) });
  await userEvent.click(within(await openSettings()).getByRole('button', { name: strings['linkSet.deleteGo'] }));
  await waitFor(() => expect(question()).not.toBeNull());
  // The question is in the address: it is what must not stay there.
  expect(String(search(r).win)).toMatch(/^bot-delete-link:/);
  return r;
}

it.each([
  ['Back', async (r: Page) => {
    for (let i = 0; i < 2 && search(r).drawer !== undefined; i++) await act(async () => { r.router.history.back(); await new Promise((go) => setTimeout(go, 50)); });
  }],
  ['another Bot, and this one again', async (r: Page) => {
    await act(async () => { r.router.history.push(at(SUPPORT)); });
    await act(async () => { r.router.history.push(at(CHIEF)); });
  }],
])('a delete confirm left open does not come back on the next opening: %s', async (_n, leave) => {
  const r = await asked();
  await leave(r);
  await waitFor(() => expect(search(r).drawer).toBeUndefined());
  expect(search(r).win).toBeUndefined();
  await waitFor(() => expect(question()).toBeNull());
  await openSettings();
  expect(question()).toBeNull();
}, 90_000);

it('a confirmed delete takes the settings and its question out of the address together', async () => {
  const r = await asked();
  await userEvent.click(within(question()!).getByRole('button', { name: strings['linkSet.deleteGo'] }));
  await waitFor(() => expect(search(r).drawer).toBeUndefined(), { timeout: 20_000 });
  expect(search(r).win).toBeUndefined();
  expect(question()).toBeNull();
}, 90_000);
