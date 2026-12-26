// The address list at phone width (list rows): the state beside the address is the short word, and a throwaway's last day
// stands on the row's second line. A dated state took the address's room there, so it broke inside a word.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, renderPage, screen, waitFor, within } from '@app/testing';
import { WORLD_NOW } from '@core';
import { formatDate } from '@kit';
import page from './page';
import strings from './strings.en.json';

// Every measured box is phone-wide.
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
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('the last day of a throwaway on a phone', () => {
  it('stands on the second line; the state stays the short word', { timeout: 40_000 }, async () => {
    // The day the fixture's addresses are dated from: by today's clock this one has ended.
    vi.useFakeTimers({ now: WORLD_NOW, toFake: ['Date'] });
    await renderPage(page, { path: '/mail/addresses?q=quiet-otter' });
    const row = await waitFor(() => {
      const found = screen.getAllByRole('row').find((r) => (r.textContent ?? '').includes('quiet-otter'));
      expect(found).toBeDefined();
      return found!;
    }, WAIT);
    const until = strings['addr.until'].replace('{{date}}', formatDate(WORLD_NOW + 6 * 86_400_000));
    expect(within(row).getByText(strings['addr.state.active']).closest('[class*="listStatus"]')).not.toBeNull();
    expect(within(row).getByText(until).closest('[class*="listMeta"]')).not.toBeNull();
  });
});
