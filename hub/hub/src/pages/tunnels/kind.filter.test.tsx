// Vitest: the choice above the groups of tunnels shows what the list is narrowed to, and "All" takes it off again.
import { describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import strings from './strings.en.json';

const { default: page } = await import('./page');

describe('tunnels: which way they lead', () => {
  it('a choice narrows the list and stands chosen; All brings every tunnel back', async () => {
    // 60 tunnels of one kind, asked for the other.
    const r = await renderPage(page, { state: 'many', path: '/tunnels?kind=pull' });
    const tools = await screen.findByRole('radiogroup', { name: strings['col.reach'] }, { timeout: 12_000 });
    const [all, expose, pull] = within(tools).getAllByRole('radio');
    const kind = () => (r.router.state.location.search as { kind?: string }).kind;
    const rows = () => document.querySelectorAll('li[data-row-id]').length;
    expect(pull).toBeChecked();
    expect(all).not.toBeChecked();
    expect(rows()).toBe(0);
    await userEvent.click(all!);
    await waitFor(() => expect(rows()).toBe(60));
    expect(kind()).toBeUndefined();
    expect(all).toBeChecked();
    expect(pull).not.toBeChecked();
    await userEvent.click(expose!);
    await waitFor(() => expect(kind()).toBe('expose'));
    expect(expose).toBeChecked();
    expect(rows()).toBe(60);
  }, 40_000);
});
