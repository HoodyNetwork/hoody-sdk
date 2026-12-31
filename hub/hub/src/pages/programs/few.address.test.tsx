// A few programs have their search field and filter in sight as many have, so what a link's search or filter leaves out of the list is
// seen, and can be cleared.
import { describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, waitFor } from '@app/testing';
import page from './page';

const LONG = { timeout: 20_000 };
const box = () => screen.queryByRole('searchbox', { name: 'Search' });
const shows = (name: string) => screen.queryAllByRole('row').some((r) => (r.textContent ?? '').startsWith(name));
const [first, second] = ['web', 'docs-preview'];

describe('a few programs and the address', () => {
  it('with nothing asked for, the empty field stands in sight', async () => {
    await renderPage(page, { state: 'small', path: '/programs' });
    await waitFor(() => expect(shows(first)).toBe(true), LONG);
    expect(box()).toHaveValue('');
  }, 40_000);

  it('?q=: the field holds it; cleared, every program is there again and the field stays', async () => {
    await renderPage(page, { state: 'small', path: `/programs?q=${first}` });
    await waitFor(() => expect(box()).toHaveValue(first), LONG);
    await waitFor(() => expect(shows(first)).toBe(true), LONG);
    expect(shows(second)).toBe(false);
    await userEvent.clear(box()!);
    await waitFor(() => expect(shows(second)).toBe(true), LONG);
    expect(box()).not.toBeNull();
  }, 60_000);

  it('?state=stopped: a running one is left out, and the bar with the filter stands there', async () => {
    await renderPage(page, { state: 'small', path: '/programs?state=stopped' });
    await waitFor(() => expect(shows(second)).toBe(true), LONG);
    expect(shows(first)).toBe(false);
    expect(box()).not.toBeNull();
  }, 40_000);
});
