// Vitest: the owner's Country list draws every country (more than the kit's default rows), so the last one is there to
// pick without typing: in a contact's form and in a domain's address change.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, userEvent, within } from '@app/testing';
import { hubLocale } from '@kit';
import { COUNTRY_CODES, countryChoices } from './contactChecks';
import { resetFixtureServer } from './fixtures';
import page from './page';
import strings from './strings.en.json';

afterEach(() => {
  cleanup();
  resetFixtureServer();
});

/** The rows a kit Select draws when its field passes no row count of its own. */
const DEFAULT_ROWS = 100;

const say = (key: keyof typeof strings, vars: Record<string, string | number> = {}) =>
  Object.entries(vars).reduce((s, [k, v]) => s.replaceAll(`{{${k}}}`, String(v)), strings[key] as string);

/** Opens the Country list in `scope` and checks it holds every country, the last one included, with no "more match". */
async function everyCountryIn(scope: HTMLElement) {
  expect(COUNTRY_CODES.length).toBeGreaterThan(DEFAULT_ROWS);
  const last = countryChoices(hubLocale()).at(-1)!;
  const user = userEvent.setup();
  await user.click(within(scope).getByRole('button', { name: new RegExp(strings['contact.f.country']) }));
  const list = await screen.findByRole('listbox');
  expect(within(list).getAllByRole('option')).toHaveLength(COUNTRY_CODES.length);
  expect(within(list).getByRole('option', { name: last.label })).toBeTruthy();
  expect(screen.queryByText(/more match/)).toBeNull();
}

describe('the Country list holds every country', () => {
  it('in a new contact', async () => {
    await renderPage(page, { path: '/domains/contacts?contact=new' });
    const dialog = await screen.findByRole('dialog', { name: strings['contact.addTitle'] }, { timeout: 20000 });
    await within(dialog).findByRole('button', { name: new RegExp(strings['contact.f.country']) }, { timeout: 20000 });
    await everyCountryIn(dialog);
  }, 60_000);

  it("in a domain's address change", async () => {
    await renderPage(page, { path: '/domains/ada.dev?owner=address' });
    const dialog = await screen.findByRole('dialog', { name: say('owner.addressTitle', { name: 'ada.dev' }) }, { timeout: 20000 });
    await within(dialog).findByRole('button', { name: new RegExp(strings['contact.f.country']) }, { timeout: 20000 });
    await everyCountryIn(dialog);
  }, 60_000);
});
