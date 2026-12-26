// Vitest: Import with Overwrite over an entry whose value is encrypted. The file's value is readable, so choosing Overwrite
// for such an entry ticks the encryption box and names the entry beside it; nothing goes out without a password unless the
// person unticks the box.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { resetChanges } from '@core/changes';
import { isEncrypted } from './crypto';
import { REALM_A, fixtureAdd, fixtureEntry, requestLog, resetFixtureVaults } from './fixtures';
import page from './page';
import strings from './strings.en.json';

vi.setConfig({ testTimeout: 60_000 });

beforeEach(() => {
  resetChanges();
  resetFixtureVaults();
  requestLog.length = 0;
  vi.stubGlobal('isSecureContext', true);
});
afterEach(() => {
  vi.unstubAllGlobals();
});

const WAIT = { timeout: 15_000 };
const puts = () => requestLog.filter((r) => r.method === 'PUT');
const over = (names: string) => strings['import.encryptOver'].replace('{{names}}', names);
const box = (dlg: HTMLElement) => within(dlg).getByRole('checkbox', { name: new RegExp(`^${strings['import.encrypt']}`) }) as HTMLInputElement;

/** The preview of a file with one name that is here encrypted (DB_PASS) and one that is here plain (API_URL). */
async function preview() {
  fixtureAdd('import', REALM_A, 'DB_PASS', 'fixture-envelope');
  fixtureEntry('import', REALM_A, 'DB_PASS', { encrypted: true });
  fixtureAdd('import', REALM_A, 'API_URL', 'fixture-url');
  await renderPage(page, { state: 'import', path: '/vault' });
  await userEvent.click(await screen.findByRole('button', { name: strings['action.more'] }));
  await userEvent.click(await screen.findByRole('menuitem', { name: strings['action.import'] }));
  const dlg = await screen.findByRole('dialog', { name: 'Import into Personal' });
  await userEvent.click(within(dlg).getByLabelText(strings['import.paste']));
  await userEvent.paste('DB_PASS=fixture-new-pass\nAPI_URL=fixture-new-url');
  await userEvent.click(within(dlg).getByRole('button', { name: strings['import.read'] }));
  await within(dlg).findByRole('button', { name: 'Overwrite DB_PASS' }, WAIT);
  return dlg;
}

describe('Overwrite of an encrypted entry', () => {
  it('ticks the encryption box, names the entry, and sends nothing without a password; with one, the value goes out encrypted', async () => {
    const dlg = await preview();
    expect(box(dlg).checked).toBe(false);
    await userEvent.click(within(dlg).getByRole('button', { name: 'Overwrite DB_PASS' }));
    expect(box(dlg).checked).toBe(true);
    expect(dlg).toHaveTextContent(over('DB_PASS'));
    await userEvent.click(within(dlg).getByRole('button', { name: 'Send 1 entry' }));
    expect(await within(dlg).findByText(strings['password.required'])).toBeInTheDocument();
    expect(puts()).toEqual([]);
    await userEvent.type(within(dlg).getByLabelText(strings['import.password']), 'fixture-pass-1');
    await userEvent.type(within(dlg).getByLabelText(strings['import.repeat']), 'fixture-pass-1');
    await userEvent.click(within(dlg).getByRole('button', { name: 'Send 1 entry' }));
    await waitFor(() => expect(puts()).toHaveLength(1), WAIT);
    expect(isEncrypted((puts()[0]!.body as { value: string }).value)).toBe(true);
  });

  it('"Overwrite all" ticks it too, and the person may untick it: the sentence stays, and the value then goes out as it is', async () => {
    const dlg = await preview();
    await userEvent.click(within(dlg).getByRole('button', { name: strings['import.overwriteAll'] }));
    expect(box(dlg).checked).toBe(true);
    await userEvent.click(box(dlg));
    expect(box(dlg).checked).toBe(false);
    expect(dlg).toHaveTextContent(over('DB_PASS'));
    await userEvent.click(within(dlg).getByRole('button', { name: 'Send 2 entries' }));
    await waitFor(() => expect(puts()).toHaveLength(2), WAIT);
    expect(puts().map((r) => (r.body as { value: string }).value)).toEqual(['fixture-new-pass', 'fixture-new-url']);
  });

  it('a plain entry leaves the box alone and says nothing (control)', async () => {
    const dlg = await preview();
    await userEvent.click(within(dlg).getByRole('button', { name: 'Overwrite API_URL' }));
    expect(box(dlg).checked).toBe(false);
    expect(dlg).not.toHaveTextContent('Encrypted now');
  });
});
