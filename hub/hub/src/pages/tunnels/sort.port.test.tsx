// Vitest: the list sorts by port. It opens lowest first, ?sort=-port puts the highest first, and the toolbar's port
// order turns it and writes ?sort. One session sharing 60 web addresses (ports 3000-3059).
import { describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import page from './page';
import strings from './strings.en.json';

/** The ports of the drawn rows, in order, read from each row's "Port 3000" button. */
async function ports(): Promise<number[]> {
  const tb = await screen.findByRole('group', { name: strings.title });
  await waitFor(() => expect(within(tb).getAllByRole('button', { name: /^Port \d+/ }).length).toBeGreaterThan(3));
  return within(tb).getAllByRole('button', { name: /^Port \d+/ }).map((el) => Number(/^Port (\d+)/.exec(el.textContent ?? '')![1]));
}

describe('tunnels: sort by port', () => {
  it('opens lowest port first', async () => {
    await renderPage(page, { state: 'many' });
    const p = await ports();
    expect(p[0]).toBe(3000);
    expect(p).toEqual([...p].sort((a, b) => a - b));
  });

  it('?sort=-port puts the highest port first', async () => {
    await renderPage(page, { state: 'many', path: '/tunnels?sort=-port' });
    const p = await ports();
    expect(p[0]).toBe(3059);
    expect(p).toEqual([...p].sort((a, b) => b - a));
  });

  it('?sort=port is lowest first', async () => {
    await renderPage(page, { state: 'many', path: '/tunnels?sort=port' });
    const p = await ports();
    expect(p[0]).toBe(3000);
    expect(p).toEqual([...p].sort((a, b) => a - b));
  });

  it('the toolbar port order turns the rows (highest first)', async () => {
    await renderPage(page, { state: 'many' });
    expect((await ports())[0]).toBe(3000);
    await userEvent.click(screen.getByRole('button', { name: strings['sort.portDesc'] }));
    await waitFor(async () => expect((await ports())[0]).toBe(3059));
  });
});
