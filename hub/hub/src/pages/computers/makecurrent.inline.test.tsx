// "Switch to this computer" shows its result where the action was (inline first, no toast): the detail
// says Current computer and the list row gets its Current chip, with no toast on top. atlas is the fixture world's
// current computer, so borealis offers the switch.
import { describe, expect, it, vi } from 'vitest';
import type * as Kit from '@kit';
import { interpolate } from '@kit';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { cardOf } from './cards.testing';
import page from './page';
import own from './parts/inside/all/strings.en.json';
import quick from './quick/strings.en.json';
import strings from './strings.en.json';

const said = (name: string) => strings['said.current'].replace('{{name}}', name);
const w = vi.hoisted(() => ({ toasts: [] as { title: unknown }[] }));
vi.mock('@kit', async (orig) => {
  const real = await orig<typeof Kit>();
  return { ...real, showToast: (c: Parameters<typeof real.showToast>[0]) => (w.toasts.push({ title: c.title }), 'toast') };
});

describe('computers: Make current answers in place', () => {
  it('the detail and the row show Current; no toast', async () => {
    const { router } = await renderPage(page, { path: '/computers?sel=borealis.00b2' });
    await userEvent.click(await screen.findByRole('button', { name: strings['menu.makeCurrent.short'] }, { timeout: 8000 }));
    expect(await screen.findByText(strings['current.label'], {}, { timeout: 8000 })).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('button', { name: strings['menu.makeCurrent.short'] })).toBeNull());
    expect(screen.getAllByRole('status').some((x) => x.textContent === said('borealis'))).toBe(true);
    // Back in the list, its card says so too.
    await act(async () => { router.history.push('/computers'); await router.load(); });
    expect(within(await cardOf('borealis')).getByText(strings['current.chip'])).toBeInTheDocument();
    expect(w.toasts).toEqual([]);
  }, 40000);

  it('from the row menu by keyboard: focus goes back to the menu button and the result is read out; no toast', async () => {
    w.toasts.length = 0;
    await renderPage(page, { path: '/computers' });
    const row = await cardOf('borealis');
    const trigger = within(row).getByRole('button', { name: own['tile.menu'].replace('{{name}}', 'borealis') });
    act(() => trigger.focus());
    await userEvent.keyboard('{Enter}');
    // The switch waits behind More, in the same menu.
    const more = await screen.findByRole('menuitem', { name: quick.more }, { timeout: 8000 });
    act(() => more.focus());
    await userEvent.keyboard('{Enter}');
    const item = await screen.findByRole('menuitem', { name: interpolate(strings['menu.makeCurrent'], { name: 'borealis' }) });
    // jsdom does not move focus with the menu's arrow keys: focus the item, then press Enter on it as a keyboard user.
    act(() => item.focus());
    expect(document.activeElement).toBe(item);
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(screen.getAllByRole('status').some((x) => x.textContent === said('borealis'))).toBe(true));
    await waitFor(() => expect(document.activeElement).toBe(trigger));
    expect(within(row).getByText(strings['current.chip'])).toBeInTheDocument();
    expect(w.toasts).toEqual([]);
  }, 30000);
});
