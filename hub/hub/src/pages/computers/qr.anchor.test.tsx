// Copy and the menu of the row of one of Hoody's own programs sit at the row's end, laid out at rest as on hover, so nothing appears,
// moves or covers the row. Opening the QR code (an entry of that menu) moves focus and the pointer into the popover,
// which lives outside the row; the actions stay laid out, so the popover keeps its anchor (a hidden anchor would put it
// at the page's top-left corner).
import { afterEach, describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { interpolate } from '@kit';
import qrStrings from '@kit/qr/strings.en.json';
import strings from './strings.en.json';
import page from './page';
import { PLACE, SLOW, words } from './place.testing';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// The page's own stylesheet, read as text (the test DOM gets no CSS from the module import). Vitest may run from the
// repo root or from hub/.
const CSS_PATH = ['hub/src', 'src'].map((r) => join(process.cwd(), r, 'pages/computers/parts/parts.module.css')).find((p) => existsSync(p));
const css = CSS_PATH ? readFileSync(CSS_PATH, 'utf8') : '';

const TERMINAL = strings['program.terminal'];
/** Programs & addresses with Hoody's own programs unfolded: each has a row with its actions. */
async function openHoody() {
  await renderPage(page, { path: PLACE });
  await userEvent.click(await screen.findByRole('button', { name: words['group.system'] }, SLOW));
}

let sheet: HTMLStyleElement | null = null;
afterEach(() => {
  sheet?.remove();
  sheet = null;
});

describe('computers: the tile actions row is always laid out, so an open QR keeps its anchor', () => {
  it('the actions show at rest, and keep their box after the code opens and the pointer leaves', async () => {
    await openHoody();
    expect(css).toContain('.useActions');
    // The old floating row is gone from the page's stylesheet (the Home widget used it last).
    expect(css).not.toContain('.useHover');
    sheet = document.createElement('style');
    sheet.textContent = css;
    document.head.appendChild(sheet);
    const actions = await screen.findByRole('group', { name: interpolate(strings['use.actions'], { what: TERMINAL }) }, { timeout: 8000 });
    // At rest: laid out, never hidden until hover (the old floating row was display: none).
    expect(getComputedStyle(actions).display).not.toBe('none');
    const more = within(actions).getByRole('button', { name: interpolate(strings['menu.actions'], { name: TERMINAL }) });
    await userEvent.click(more);
    await userEvent.click(await screen.findByRole('menuitem', { name: strings['use.qr'] }));
    await screen.findByRole('dialog', {}, { timeout: 3000 });
    await userEvent.unhover(more);
    // Focus is in the popover now, outside the tile, and the pointer has left it.
    expect(actions.contains(document.activeElement)).toBe(false);
    expect(getComputedStyle(actions).display).not.toBe('none');
  });

  it('closing the code gives the focus back to the menu button of its row, by Escape and by Close', async () => {
    await openHoody();
    const more = await screen.findByRole('button', { name: interpolate(strings['menu.actions'], { name: TERMINAL }) }, { timeout: 8000 });
    for (const shut of [() => userEvent.keyboard('{Escape}'), async (d: HTMLElement) => { await userEvent.click(within(d).getByRole('button', { name: qrStrings['qr.close'] })); }]) {
      await userEvent.click(more);
      await userEvent.click(await screen.findByRole('menuitem', { name: strings['use.qr'] }));
      const dialog = await screen.findByRole('dialog', {}, { timeout: 3000 });
      await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));
      await shut(dialog);
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
      await waitFor(() => expect(more).toHaveFocus());
    }
  });
});
