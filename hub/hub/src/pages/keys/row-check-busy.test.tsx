// Keys > API keys: while a Check again is reading, Check again shows it is busy and Stop tracking is
// off in both the inspector band and the row menu (a Dismiss now could free a change the read is about to settle).
import { afterEach, describe, expect, it } from 'vitest';
import kitStrings from '@kit/strings.en.json';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import page from './page';
import strings from './strings.en.json';
import { inspPane, itemOff } from './testInsp';
import { slowGate } from './fixtures';

afterEach(() => slowGate.reset());

describe('keys: a Check again that is out', () => {
  it('marks Check again busy and turns Stop tracking off until the read answers', async () => {
    await renderPage(page, { state: 'readSlow' });
    const row = () => screen.getByRole('row', { name: /ci-deploy/ });
    await screen.findByRole('row', { name: /ci-deploy/ }, { timeout: 8000 });
    await userEvent.click(row());
    await userEvent.click(await screen.findByRole('button', { name: strings['act.pause'] }));
    await within(row()).findByText(strings['state.unknown'], {}, { timeout: 8000 });
    const insp = inspPane();
    const check = await within(insp).findByRole('button', { name: strings['action.checkAgain'] }, { timeout: 8000 });
    const dismiss = () => within(insp).getByRole('button', { name: strings['dismiss.act'] });
    expect(dismiss()).toBeEnabled();
    slowGate.hold();
    await userEvent.click(check);
    await waitFor(() => expect(slowGate.arrived).toBeGreaterThan(0));
    await waitFor(() => expect(within(insp).getByRole('button', { name: strings['action.checkAgain'] })).toHaveAttribute('data-pending'));
    expect(dismiss()).toBeDisabled();
    // The row's ⋯ menu also keeps Check again and Stop tracking off until the read answers.
    await userEvent.click(within(row()).getByRole('button', { name: kitStrings['table.rowActions'] }));
    const menu = await screen.findByRole('menu');
    expect(itemOff(within(menu).getByRole('menuitem', { name: new RegExp(strings['dismiss.act']) }))).toBe(true);
    await userEvent.keyboard('{Escape}');
    slowGate.release();
    await waitFor(() => expect(dismiss()).toBeEnabled(), { timeout: 8000 });
  }, 40000);
});
