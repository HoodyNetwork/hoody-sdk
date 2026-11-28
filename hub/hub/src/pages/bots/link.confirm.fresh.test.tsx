// Vitest: a key's Revoke confirm opens on its own. A refused Pause of another key (the same key
// change) left its answer behind; the dialog does not show it as if the Revoke had failed.
import { beforeAll, describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, within } from '@app/testing';
import page from './page';
import strings from './strings.en.json';

beforeAll(async () => {
  await import('./view');
}, 30000);

const CHIEF = 'c-atlas~a1b2c3d4e5f60718293a4b5c~chief';

describe("a key's Revoke after a refused Pause", () => {
  it('opens with no outcome of its own', async () => {
    await renderPage(page, { state: 'keyChangeFailed', path: `/bots?sel=${encodeURIComponent(CHIEF)}&tab=link` });
    const table = await screen.findByRole('table', { name: /^\d+ keys?$/ });
    const menu = async (name: RegExp, item: string) => {
      await userEvent.click(within(within(table).getByRole('row', { name })).getByRole('button', { name: 'Row actions' }));
      await userEvent.click(await screen.findByRole('menuitem', { name: new RegExp(`^${item}`) }));
    };
    await menu(/website widget/, strings['key.pause']);
    // The refused pause is said on the page (its direct-change banner, an alert).
    expect(await screen.findByRole('alert', {}, { timeout: 10000 })).toBeInTheDocument();
    await menu(/ci checks/, strings['key.revoke']);
    const dlg = await screen.findByRole('alertdialog', { name: strings['key.revokeTitle'] });
    const slot = dlg.querySelector<HTMLElement>('[data-dialog-outcome]');
    expect(slot?.textContent ?? '').toBe('');
    expect(within(dlg).queryByRole('alert')).toBeNull();
  }, 30000);
});
