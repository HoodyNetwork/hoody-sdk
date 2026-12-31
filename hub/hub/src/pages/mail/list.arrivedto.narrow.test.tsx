// The mail list at phone width (list rows, no To column): a catch-all arrival shows only the plain Catch-all tag, with
// no address, no "to …" and no control inside the row (the name it came to is in the reader). Every other row, an
// alias's included, stays as it was. Fixture world({ arrivals: true }) (fixtures.ts ARRIVALS).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, renderPage, screen, waitFor } from '@app/testing';
import { world } from './fixtures';
import page from './page';

// The page region is narrow (no rail), and every measured box is phone-wide.
vi.mock('@kit/media', async (orig) => ({ ...(await orig<Record<string, unknown>>()), useContainerNarrow: () => true }));
class PhoneObserver {
  constructor(private readonly cb: ResizeObserverCallback) {}
  observe(el: Element): void {
    this.cb([{ target: el, contentRect: { width: 360, height: 700 } } as unknown as ResizeObserverEntry], this as unknown as ResizeObserver);
  }
  unobserve(): void {}
  disconnect(): void {}
}
vi.stubGlobal('ResizeObserver', PhoneObserver);

const WAIT = { timeout: 8000 };
afterEach(() => cleanup());

async function openInbox(rules: ReturnType<typeof world>) {
  const r = await renderPage(page, { rules, path: '/mail?group=0' });
  await screen.findAllByText('Sign-in code', undefined, WAIT);
  await waitFor(() => expect(r.queryClient.isFetching()).toBe(0), WAIT);
  await waitFor(() => expect(r.queryClient.isFetching()).toBe(0), WAIT);
}

describe('where an email reached the person, on a phone', () => {
  it('the three catch-all arrivals show the plain tag; no address, no "to …", no button for it', async () => {
    await openInbox(world({ arrivals: true }));
    await waitFor(() => expect(screen.getAllByText('Catch-all')).toHaveLength(3), WAIT);
    expect(screen.queryByText(/hello-desk@|alerts@ada\.example\.test|signups@ada\.hoody\.email/)).toBeNull();
    expect(screen.queryByText((text) => text.startsWith('to '))).toBeNull();
    // The whole line is one button that opens the email; the tag is no button of its own.
    expect(screen.getAllByText('Catch-all').every((el) => el.closest('button')?.hasAttribute('data-email'))).toBe(true);
  });

  // Text only: a separator drawn by the stylesheet is not seen here (the page's screenshots measure that one).
  it('the tag has no separator text before it, and sits after the +tag in one place', async () => {
    await openInbox(world({ arrivals: true }));
    await waitFor(() => expect(screen.getAllByText('Catch-all')).toHaveLength(3), WAIT);
    const rows = screen.getAllByText('Catch-all').map((el) => el.closest('li'));
    expect(rows.every((r) => r !== null)).toBe(true);
    for (const r of rows) expect(r?.textContent ?? '').not.toContain('·');
    // m0007 (+github) came to a +tag form of a catch-all name: its +tag, then the Catch-all tag.
    const both = rows.find((r) => (r?.textContent ?? '').includes('+github'));
    expect(both).toBeDefined();
    const text = both?.textContent ?? '';
    expect(text.indexOf('+github')).toBeLessThan(text.indexOf('Catch-all'));
  });

  it('without a catch-all arrival no row has the tag', async () => {
    await openInbox(world());
    expect(screen.queryByText('Catch-all')).toBeNull();
  });
});
