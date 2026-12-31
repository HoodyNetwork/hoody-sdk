// A script that is turned off: its Overview says why nothing calls it, and the press beside it only opens Settings, where its switch is.
import { renderPage, screen, userEvent, waitFor } from '@app/testing';
import { describe, expect, it } from 'vitest';
import page from './page';
import strings from './strings.en.json';

const WAIT = { timeout: 15_000 };
/** A script opens on its code; what its calls answered stands under Results. */
const results = async () => userEvent.click(await screen.findByRole('tab', { name: new RegExp(`^${strings['bench.results']}`) }, WAIT));

describe('the Overview of a script that is turned off', () => {
  it('says so, and Open Settings leads to its switch without moving it', async () => {
    const r = await renderPage(page, { path: '/scripts' });
    await userEvent.click(await screen.findByText('Old report', undefined, WAIT));
    await results();
    const open = await screen.findByRole('button', { name: 'Open Settings' }, WAIT);
    expect(screen.getByText(strings['change.turned_off'])).toBeInTheDocument();
    await userEvent.click(open);
    await waitFor(() => expect(r.router.state.location.search).toMatchObject({ tab: 'settings' }), WAIT);
    expect(await screen.findByRole('switch', { name: strings['magic.f.enabled'] }, WAIT)).not.toBeChecked();
  }, 60_000);

  it('offers no way there while this page may not write the script', async () => {
    await renderPage(page, { path: '/scripts', state: 'ownershipUnknown' });
    await userEvent.click(await screen.findByText('Old report', undefined, WAIT));
    await results();
    expect(await screen.findByText(strings['change.turned_off'], undefined, WAIT)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Open Settings' })).toBeNull();
  }, 60_000);
});
