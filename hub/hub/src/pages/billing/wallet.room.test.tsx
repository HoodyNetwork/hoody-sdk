// Vitest: Wallet & usage by the room it has. A row of Server subscriptions says when it renews and since when it is unpaid
// at every width: a table without room for every column would drop the dates, so list rows stand there instead. AI usage
// draws a few servers as plain cards; more than two rows of them get the kit's bar (how many, sorting, one Refresh).
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import page from './page';
import strings from './strings.en.json';

const T = { timeout: 20000 };
const layout = vi.hoisted(() => ({ width: 1200 }));

beforeEach(() => {
  layout.width = 1200;
  // Every observer reports this width for what it observes, like a real layout at that width.
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(private cb: (entries: unknown[], o: unknown) => void) {}
      observe(el: Element) {
        const size = [{ inlineSize: layout.width, blockSize: 600 }];
        queueMicrotask(() => this.cb([{ target: el, contentRect: { width: layout.width, height: 600 }, contentBoxSize: size, borderBoxSize: size }], this));
      }
      unobserve() {}
      disconnect() {}
    },
  );
});
afterEach(() => {
  document.getElementById('hub-main')?.remove();
  vi.unstubAllGlobals();
});

describe('Server subscriptions by width', { timeout: 60000 }, () => {
  it.each([600, 860, 940, 1040, 1100, 1160, 1200, 1400])('%d px: a row says when it renews, and since when it is unpaid', async (w) => {
    layout.width = w;
    // The page region around the section, with its padding: the page chooses table or list rows by its width.
    const box = document.createElement('div');
    box.id = 'hub-main';
    Object.defineProperty(box, 'clientWidth', { configurable: true, value: w + 48 });
    document.body.appendChild(box);
    await renderPage(page, { path: '/billing?view=wallet' });
    const section = await screen.findByRole('region', { name: strings['subs.heading'] }, T);
    const table = await within(section).findByRole('table', { name: strings['subs.heading'] }, T);
    const row = (name: string) => within(table).getAllByRole('row').find((r) => r.textContent?.includes(name));
    await waitFor(() => {
      expect(row('Swift Otter')).toHaveTextContent(/Renews /);
      expect(row('Bright Lynx')).toHaveTextContent(/Unpaid since /);
    }, T);
  });
});

describe('AI usage by the number of servers', { timeout: 60000 }, () => {
  const usage = async (state?: string) => {
    await renderPage(page, { path: '/billing?view=wallet', ...(state ? { state } : {}) });
    const region = await screen.findByRole('region', { name: strings['aiu.title'] }, T);
    await waitFor(() => expect(region.querySelector('[data-usage="cards"] [role="row"]')).toBeTruthy(), T);
    return region;
  };

  it('a few servers: plain cards, Refresh once, no bar', async () => {
    const region = await usage();
    expect(within(region).queryByRole('button', { name: 'View options' })).toBeNull();
    expect(within(region).getAllByRole('button', { name: /^Refresh/ })).toHaveLength(1);
  });

  it('many servers: how many there are, sorting by server, and still one Refresh', async () => {
    const region = await usage('many26');
    expect(within(region).getByText(strings['subs.count_other'].replace('{{count}}', '8'))).toBeInTheDocument();
    expect(within(region).getAllByRole('button', { name: /^Refresh/ })).toHaveLength(1);
    await userEvent.click(within(region).getByRole('button', { name: 'View options' }));
    const menu = await screen.findByRole('menu', {}, T);
    expect(menu).toHaveTextContent(/sort/i);
    expect(menu).toHaveTextContent(strings['col.server']);
  });
});
