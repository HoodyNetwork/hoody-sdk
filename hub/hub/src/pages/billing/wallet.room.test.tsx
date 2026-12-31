// Vitest: Wallet & usage by the room it has. A row of Server subscriptions says when it renews and since when it is unpaid
// at every width: a table without room for every column would drop the dates, so list rows stand there instead. AI usage
// draws a few servers as plain cards; more than two rows of them get the kit's bar (how many, sorting, one Refresh).
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import page from './page';
import strings from './strings.en.json';
import usageWords from './usage/strings.en.json';

const T = { timeout: 20000 };
const layout = vi.hoisted(() => ({ width: 1200 }));
const ownWidth = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientWidth');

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
  if (ownWidth) Object.defineProperty(HTMLElement.prototype, 'clientWidth', ownWidth);
  else Reflect.deleteProperty(HTMLElement.prototype, 'clientWidth');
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
    // More servers than stand as machines: the table with its search.
    await renderPage(page, { path: '/billing?view=wallet', state: 'many26' });
    // Each server is one of three: on hold, renewing, or changed. (Looked up directly: roles over 34 rows take too long.)
    await waitFor(() => {
      const rows = [...document.querySelectorAll(`table[aria-label="${strings['subs.heading']}"] tr`)].map((r) => r.textContent ?? '').filter((r) => /Staging \d/.test(r));
      expect(rows.some((r) => /Renews /.test(r))).toBe(true);
      expect(rows.some((r) => /Unpaid since /.test(r))).toBe(true);
    }, T);
  });

  it('up to nine servers: each row says what is due next, and the one on hold since when it is unpaid once it is open', async () => {
    await renderPage(page, { state: 'many', path: '/billing?view=wallet' });
    const row = async (name: string) => (await screen.findByRole('button', { name }, T)).closest('li') as HTMLElement;
    // Paid for eleven more days in the sample, whatever today is.
    const day = new Date(Date.now() + 11 * 86_400_000).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    await waitFor(async () => expect(await row('Swift Otter')).toHaveTextContent(new RegExp(`Next payment\\s*${day}(, \\d{4})?\\s*Your wallet covers it`)), T);
    await userEvent.click(await screen.findByRole('button', { name: 'Bright Lynx' }, T));
    expect(await screen.findByText(/^Unpaid since /, {}, T)).toBeInTheDocument();
  });
});

describe('AI usage by the number of servers', { timeout: 60000 }, () => {
  const usage = async (state?: string) => {
    layout.width = 600;
    // The list asks the element above it how wide it is.
    Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => 600 });
    await renderPage(page, { path: '/billing?view=wallet&show=usage', ...(state ? { state } : {}) });
    const region = await screen.findByRole('region', { name: usageWords.servers }, T);
    await waitFor(() => expect(region.querySelector('[data-usage="cards"] li, [data-usage="cards"] [data-row-id]')).toBeTruthy(), T);
    return region;
  };

  it('a few servers: plain rows in the area itself, Refresh once, no bar', async () => {
    const region = await usage('many');
    const list = within(region).getByRole('list', { name: strings['aiu.title'] });
    expect(list.children).toHaveLength(5);
    expect(within(list).getAllByRole('button', { name: strings['aiu.bareNamed'] }).length).toBeGreaterThan(0);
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
