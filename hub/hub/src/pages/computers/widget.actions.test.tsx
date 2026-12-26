// On Home, the widget's program tiles carry one menu each in a fixed actions row of their own: a named group under each
// tile that is there at rest (never a hover-only row floating over the tile). The menu holds Copy and the QR code by name.
import { describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, within } from '@app/testing';
import { interpolate } from '@kit';
import strings from './strings.en.json';
import page from './page';

const host = { ...page, load: () => import('./widget') };

describe('computers widget: tile actions sit in a row of their own', () => {
  it('Terminal has a named row under its tile, outside the tile button, whose menu holds Copy and the QR code', async () => {
    await renderPage(host, {});
    const name = strings['program.terminal'];
    const row = await screen.findByRole('group', { name: interpolate(strings['use.actions'], { what: name }) }, { timeout: 8000 });
    expect(row.closest('button')).toBeNull();
    expect(row.className).toMatch(/useActions/);
    await userEvent.click(within(row).getByRole('button', { name: interpolate(strings['menu.actions'], { name }) }));
    const menu = await screen.findByRole('menu');
    expect(within(menu).getByRole('menuitem', { name: strings['use.qr'] })).toBeInTheDocument();
    expect(within(menu).getByRole('menuitem', { name: interpolate(strings['copy.what'], { what: name }) })).toBeInTheDocument();
  });
});
