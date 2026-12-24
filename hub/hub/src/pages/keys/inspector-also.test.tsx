// The "Also" row of a key's pane names only what Rights, below it, does not list: making keys, the vault, and Events when
// Rights does not name it (a Full key lists no single right; a list that did not load names none).
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, waitFor, within } from '@app/testing';
import userEvent from '@testing-library/user-event';
import page from './page';
import strings from './strings.en.json';
import { inspPane } from './testInsp';

afterEach(cleanup);

const open = async (name: RegExp) => {
  const row = await waitFor(() => screen.getByRole('row', { name }), { timeout: 10000 });
  await userEvent.click(row);
  await waitFor(() => expect(inspPane().querySelector('h2[data-hub-title]')?.textContent).toMatch(name), { timeout: 8000 });
};

describe('the "Also" row of a key', () => {
  it('a key that may read events and has nothing more: no "Also" row', async () => {
    await renderPage(page, {});
    await open(/ci-deploy/);
    expect(within(inspPane()).getAllByText(strings['insp.ends']).length).toBeGreaterThan(0);
    expect(within(inspPane()).queryByText(strings['insp.flags'])).toBeNull();
    // Rights names Events instead.
    expect(within(inspPane()).getByText(strings['right.resources.events'])).toBeInTheDocument();
  }, 30000);

  it('a Full key: Rights names no single right, so the row names Events beside making keys', async () => {
    await renderPage(page, {});
    await open(/hoody-agent auto 7f3a/);
    expect(within(inspPane()).getByText(strings['insp.flags'])).toBeInTheDocument();
    expect(within(inspPane()).getByText(`${strings['insp.canMake']} · ${strings['right.resources.events']}`)).toBeInTheDocument();
  }, 30000);

  it('the rights did not load: the row names Events, since Rights cannot', async () => {
    await renderPage(page, { state: 'noCatalogue' });
    await open(/ci-deploy/);
    expect(within(inspPane()).getByText(strings['insp.rightsUnknown'])).toBeInTheDocument();
    expect(within(inspPane()).getByText(strings['insp.flags'])).toBeInTheDocument();
    expect(within(inspPane()).getByText(strings['right.resources.events'])).toBeInTheDocument();
  }, 30000);
});
