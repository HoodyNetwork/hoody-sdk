// New realm, names not read: the failure sits directly under the Name field with Try again and Details (no band wedged
// between fields), and Create stays live: pressing it sends nothing and focuses the Name field.
import { beforeEach, describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, within } from '@app/testing';
import { realmSends, resetRealmsWorld } from './fixtures';
import { formWindow, liveCreate, nameField } from './new-realm.testkit';
import page from './page';
import strings from './strings.en.json';

beforeEach(() => resetRealmsWorld());

describe('realms: names not read', () => {
  it('shows the inline failure under Name and keeps Create live to focus the field', async () => {
    await renderPage(page, { path: '/realms/new', state: 'namesFailed' });
    expect(await screen.findByText(strings['names.failedShort'], undefined, { timeout: 8000 })).toBeInTheDocument();
    const win = await formWindow();
    expect(within(win).getByRole('button', { name: strings['names.retry'] })).toBeInTheDocument();
    expect(within(win).getByRole('button', { name: /details/i })).toBeInTheDocument();
    await userEvent.click(await liveCreate());
    expect(await nameField()).toHaveFocus();
    expect(realmSends.filter((x) => x.method === 'PUT')).toHaveLength(0);
  });
});
