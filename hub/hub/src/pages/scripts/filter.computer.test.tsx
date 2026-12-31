// The Scripts list's Computer filter and a link that names its computer share one address parameter (`computer`). The filter's value is the
// computer's handle (name.last4): the list shows that computer's scripts, the address keeps it and the top bar keeps its computer. A link
// carries core's computerSel (name.last12): that computer becomes the top bar's and the parameter goes (shell/LinkedComputer.test.tsx).
import { answers, chooseComputer, computerHandle, computerSel, containersRoute, CoreQueryProvider, fixtureWorld, reply, useCurrentComputer } from '@core';
import { act, renderHook, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import page from './page';
import strings from './strings.en.json';

const [A, B] = fixtureWorld.computers as unknown as [typeof fixtureWorld.current, typeof fixtureWorld.current];
const shown = () => renderHook(() => useCurrentComputer()?.container.id, { wrapper: CoreQueryProvider }).result.current;
const chip = () => document.querySelector<HTMLElement>('[data-chip="computer"] button')!;
/** How many script rows the list draws. */
const rows = () => document.querySelectorAll('[data-row-id]').length;
const ofComputer = (c: { id: string; name: string }) => [...document.querySelectorAll<HTMLElement>('[data-row-id]')].filter((r) => r.dataset.rowId!.startsWith(`${computerHandle(c)}~`)).length;
/** Pick a computer in the toolbar's Computer filter. */
async function pick(name: string): Promise<void> {
  await waitFor(() => expect(chip()).not.toBeNull(), { timeout: 12_000 });
  await userEvent.click(chip());
  await userEvent.click(within(await screen.findByRole('menu', { name: strings['filter.computer'] })).getByRole('menuitemradio', { name }));
}

beforeEach(() => { act(() => void chooseComputer(A)); });
afterEach(() => { act(() => void chooseComputer(A)); });

describe('Scripts: the Computer filter', () => {
  it('a computer picked there: only its scripts are listed, the address keeps it and the top bar keeps its computer', async () => {
    const r = await renderPage(page, { state: 'colours', path: '/scripts' });
    await waitFor(() => expect(ofComputer(A)).toBeGreaterThan(0));
    expect(ofComputer(B)).toBeGreaterThan(0);
    await pick(B.name);
    await waitFor(() => expect(ofComputer(A)).toBe(0));
    expect(ofComputer(B)).toBe(rows());
    expect(rows()).toBeGreaterThan(0);
    expect(r.router.state.location.search).toHaveProperty('computer', computerHandle(B));
    expect(shown()).toBe(A.id);
  }, 40_000);

  it('an address that holds the filter opens the list filtered', async () => {
    const r = await renderPage(page, { state: 'colours', path: `/scripts?computer=${encodeURIComponent(computerHandle(B))}` });
    await waitFor(() => expect(chip()).toHaveTextContent(new RegExp(`^${strings['filter.computer']}${B.name}$`)));
    expect(ofComputer(B)).toBeGreaterThan(0);
    expect(ofComputer(A)).toBe(0);
    expect(r.router.state.location.search).toHaveProperty('computer', computerHandle(B));
    expect(shown()).toBe(A.id);
  }, 40_000);

  it('Back to the filtered list: the filter is still set and the top bar keeps its computer', async () => {
    const r = await renderPage(page, { state: 'colours', path: '/scripts' });
    await pick(B.name);
    await waitFor(() => expect(ofComputer(A)).toBe(0));
    await act(async () => { r.router.history.push('/scripts'); });
    await waitFor(() => expect(ofComputer(A)).toBeGreaterThan(0));
    await act(async () => { r.router.history.back(); });
    await waitFor(() => expect(ofComputer(A)).toBe(0));
    expect(ofComputer(B)).toBeGreaterThan(0);
    expect(r.router.state.location.search).toHaveProperty('computer', computerHandle(B));
    expect(shown()).toBe(A.id);
  }, 40_000);

  it('a link that names B, then a pick in the filter: the link shows B in the top bar, the pick filters and changes nothing there', async () => {
    const rules = [reply(containersRoute, answers.ok({ data: { computers: [A, B], pagination: { totalPages: 1 } } }), { when: (q) => q.query.include_expired !== 'true' })];
    const r = await renderPage(page, { state: 'colours', realm: 'all', rules, path: `/scripts?computer=${encodeURIComponent(computerSel(B))}` });
    await waitFor(() => expect(r.router.state.location.search).toHaveProperty('computer', computerHandle(B)), { timeout: 12_000 });
    expect(shown()).toBe(B.id);
    await waitFor(() => expect(ofComputer(B)).toBeGreaterThan(0));
    expect(ofComputer(A)).toBe(0);
    // One press shows every computer's scripts again.
    await userEvent.click(within(document.querySelector<HTMLElement>('[data-chip="computer"]')!).getAllByRole('button').at(-1)!);
    await waitFor(() => expect(ofComputer(A)).toBeGreaterThan(0));
    expect(r.router.state.location.search).not.toHaveProperty('computer');
    await pick(A.name);
    await waitFor(() => expect(ofComputer(B)).toBe(0));
    expect(ofComputer(A)).toBeGreaterThan(0);
    expect(r.router.state.location.search).toHaveProperty('computer', computerHandle(A));
    expect(shown()).toBe(B.id);
  }, 40_000);
});
