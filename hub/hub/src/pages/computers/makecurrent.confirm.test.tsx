// "Switch to this computer" works at once, without a question. The menu item's line says what it does; one press in the
// head or the menu switches, no dialog opens on the way, and the way back is the same press on the other computer.
// atlas is the fixture world's current computer, so borealis offers the switch.
import { describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import page from './page';
import strings from './strings.en.json';

// Waits for the named row itself: the first rows can be on screen before this one is.
const rowOf = (name: string) =>
  waitFor(() => {
    const row = screen.queryAllByRole('row').find((r) => within(r).queryByText(name, { selector: 'h3, strong' }));
    if (!row) throw new Error(`${name} row`);
    return row;
  }, { timeout: 8000 });
const headButton = () => screen.findByRole('button', { name: strings['menu.makeCurrent'] }, { timeout: 8000 });

describe('computers: Switch to this computer works at once', () => {
  it('says "Switch to this computer", and the menu item says what it does under its label', async () => {
    expect(strings['menu.makeCurrent']).toBe('Switch to this computer');
    await renderPage(page, { path: '/computers' });
    const row = await rowOf('borealis');
    await userEvent.click(within(row).getByRole('button', { name: 'Row actions' }));
    const item = await screen.findByRole('menuitem', { name: strings['menu.makeCurrent'] });
    expect(item).toHaveAccessibleDescription(strings['menu.makeCurrent.note']);
    expect(item).toHaveTextContent(strings['menu.makeCurrent.note']);
  }, 30000);

  it('one press in the head switches: no dialog, the chip moves, the focus stays in the head', async () => {
    await renderPage(page, { path: '/computers?sel=borealis.00b2' });
    const button = await headButton();
    const head = button.closest('header');
    await userEvent.click(button);
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(await screen.findByText(strings['current.label'], {}, { timeout: 8000 })).toBeInTheDocument();
    expect(within(await rowOf('borealis')).getByText(strings['current.chip'])).toBeInTheDocument();
    expect(within(await rowOf('atlas')).queryByText(strings['current.chip'])).toBeNull();
    // The pressed button is gone; the focus is on the control beside it, never lost to the page.
    expect(button).not.toBeInTheDocument();
    expect(head).toContainElement(document.activeElement as HTMLElement);
  }, 30000);

  it('and back again: the same press on the other computer', async () => {
    await renderPage(page, { path: '/computers?sel=borealis.00b2' });
    await userEvent.click(await headButton());
    await screen.findByText(strings['current.label'], {}, { timeout: 8000 });
    const atlas = await rowOf('atlas');
    await userEvent.click(within(atlas).getByRole('button', { name: 'Row actions' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: strings['menu.makeCurrent'] }));
    await waitFor(async () => expect(within(await rowOf('atlas')).getByText(strings['current.chip'])).toBeInTheDocument());
    expect(within(await rowOf('borealis')).queryByText(strings['current.chip'])).toBeNull();
    expect(screen.queryByRole('alertdialog')).toBeNull();
  }, 30000);
});
