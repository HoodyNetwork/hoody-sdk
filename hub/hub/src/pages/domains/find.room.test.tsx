// Vitest: Find a domain by the room it has. A name always says what it costs after the first year and its least term: where
// the table would drop the renewal column, cards stand instead. A long name wraps, so its ending can be read.
// .shop: $2.99 now, $39.99 a year after. .ai: 2 years at least.
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { afterEach, expect, it, vi } from 'vitest';
import { resetFixtureServer } from './fixtures';
import page from './page';
import strings from './strings.en.json';

const T = { timeout: 20_000 };
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  resetFixtureServer();
  document.getElementById('hub-main')?.remove();
});

const atWidth = (width: number) =>
  class {
    constructor(private cb: (e: { contentRect: { width: number } }[]) => void) {}
    observe() { this.cb([{ contentRect: { width } }]); }
    unobserve() {}
    disconnect() {}
  };

for (const width of [1400, 1200, 1060, 960, 880, 820, 760, 700, 600, 390]) {
  it(`${width} px: a name's renewal and its least term show beside its first year`, { timeout: 60_000 }, async () => {
    vi.stubGlobal('ResizeObserver', atWidth(width));
    // The page's own box, which useContainerNarrow reads: the table and the page's padding (24 px each side).
    const box = document.createElement('div');
    box.id = 'hub-main';
    Object.defineProperty(box, 'clientWidth', { configurable: true, value: width + 48 });
    document.body.appendChild(box);
    await renderPage(page, { path: '/domains/new' });
    const user = userEvent.setup();
    await user.type(await screen.findByRole('textbox', { name: strings['find.names'] }, T), 'ada-labs.shop ada-labs.ai');
    await user.click(screen.getByRole('button', { name: strings['find.check'] }));
    await screen.findByText('ada-labs.shop', {}, T);
    const row = (name: string) => screen.getByText(name).closest('tr, [role="row"]') as HTMLElement;
    await waitFor(() => {
      expect(row('ada-labs.shop')).toHaveTextContent('2.99');
      expect(row('ada-labs.ai')).toHaveTextContent('69.99');
    }, T);
    expect(row('ada-labs.shop')).toHaveTextContent('39.99');
    expect(row('ada-labs.ai')).toHaveTextContent(strings['find.minimum_other'].replace('{{count}}', '2'));
  });
}

it('a long name in the table wraps: its ending is never cut', { timeout: 60_000 }, async () => {
  const name = 'northwind-consulting-group';
  await renderPage(page, { path: '/domains/new' });
  await userEvent.type(await screen.findByRole('textbox', {}, T), name);
  await userEvent.keyboard('{Enter}');
  const table = await screen.findByLabelText(strings['find.results'], { selector: 'table' }, T);
  const shown = await within(table).findByText(`${name}.com`, {}, T);
  expect(shown.closest('[data-cell-wraps], [data-meta-wraps], .cardTitle')).not.toBeNull();
});
