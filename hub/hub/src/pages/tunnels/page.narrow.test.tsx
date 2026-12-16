// Session headers use readable device labels ("Device at 203.0.113.x") at every width, never raw session ids or
// "streams of 1024" counts.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderPage, screen, waitFor, within } from '@app/testing';
import page from './page';
import strings from './strings.en.json';

const atWidth = (width: number) =>
  class {
    constructor(private cb: (e: { contentRect: { width: number } }[]) => void) {}
    observe() {
      this.cb([{ contentRect: { width } }]);
    }
    unobserve() {}
    disconnect() {}
  };

describe('tunnels: the session row at narrow and wide pane widths', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('a desktop list pane of 480 px shows readable device headers with no stream cap', async () => {
    vi.stubGlobal('ResizeObserver', atWidth(480));
    await renderPage(page, { state: 'disconnect' });
    const tb = await screen.findByRole('table', { name: strings.title });
    await waitFor(() => expect(within(tb).getByText('Device at 203.0.113.x')).toBeInTheDocument());
    expect(within(tb).getByText('Device at 192.0.2.x')).toBeInTheDocument();
    expect(within(tb).queryByText(/streams of 1024/)).toBeNull();
  });

  it('a wide list pane keeps the same clean device header without raw session ids', async () => {
    vi.stubGlobal('ResizeObserver', atWidth(900));
    await renderPage(page, { state: 'disconnect' });
    const tb = await screen.findByRole('table', { name: strings.title });
    expect(await within(tb).findByText('Device at 203.0.113.x')).toBeInTheDocument();
    expect(within(tb).queryByText(/Session 4f2a9c/)).toBeNull();
  });
});
