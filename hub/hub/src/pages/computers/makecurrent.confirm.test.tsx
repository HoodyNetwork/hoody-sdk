// Switching computers works at once, without a question. The menu item's line says what it does; one press in the
// head or the menu switches, no dialog opens on the way, and the way back is the same press on the other computer.
// atlas is the fixture world's current computer, so borealis offers the switch.
import { describe, expect, it } from 'vitest';
import { interpolate } from '@kit';
import { act, renderPage, screen, userEvent, waitFor, within, type RenderedPage } from '@app/testing';
import { cardOf, menuOf, pressIn } from './cards.testing';
import page from './page';
import strings from './strings.en.json';

const headButton = () => screen.findByRole('button', { name: strings['menu.makeCurrent.short'] }, { timeout: 20_000 });
/** From an opened computer back to all of them. */
const toList = (r: RenderedPage) => act(async () => { r.router.history.push('/computers'); await r.router.load(); });

describe('computers: switching works at once', () => {
  it('names the destination and says what the menu item does under its label', async () => {
    expect(strings['menu.makeCurrent']).toBe('Switch to {{name}}');
    expect(strings['menu.makeCurrent.short']).toBe('Switch to it');
    await renderPage(page, { path: '/computers' });
    const item = within(await menuOf('borealis')).getByRole('menuitem', { name: interpolate(strings['menu.makeCurrent'], { name: 'borealis' }) });
    expect(item).toHaveTextContent('Switch to borealis');
    expect(item).toHaveAccessibleDescription(strings['menu.makeCurrent.note']);
    expect(item).toHaveTextContent(strings['menu.makeCurrent.note']);
  }, 30000);

  it('one press in the head switches: no dialog, the chip moves, the focus stays in the head', async () => {
    const r = await renderPage(page, { path: '/computers?sel=borealis.00b2' });
    const button = await headButton();
    const head = button.closest('header');
    await userEvent.click(button);
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(await screen.findByText(strings['current.label'], {}, { timeout: 8000 })).toBeInTheDocument();
    // The pressed button is gone; the focus is on the control beside it, never lost to the page.
    expect(button).not.toBeInTheDocument();
    expect(head).toContainElement(document.activeElement as HTMLElement);
    await toList(r);
    expect(within(await cardOf('borealis')).getByText(strings['current.chip'])).toBeInTheDocument();
    expect(within(await cardOf('atlas')).queryByText(strings['current.chip'])).toBeNull();
  }, 40000);

  it('and back again: the same press on the other computer', async () => {
    const r = await renderPage(page, { path: '/computers?sel=borealis.00b2' });
    await userEvent.click(await headButton());
    await screen.findByText(strings['current.label'], {}, { timeout: 8000 });
    await toList(r);
    await pressIn('atlas', `^${interpolate(strings['menu.makeCurrent'], { name: 'atlas' })}`);
    await waitFor(async () => expect(within(await cardOf('atlas')).getByText(strings['current.chip'])).toBeInTheDocument());
    expect(within(await cardOf('borealis')).queryByText(strings['current.chip'])).toBeNull();
    expect(screen.queryByRole('alertdialog')).toBeNull();
  }, 40000);
});
