// FirstRun.tsx + Card.tsx: the link's choice (shared.js standaloneChoice). The built-in server is never named; another
// listed server is named in a warn band in every state, with "Use the built-in server" (the same file without the
// parameter, a new load); a refused parameter says so once and never shows the value it asked for. The server asked
// and named is always the choice's origin.
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Origin from '@core/origin';
import type { HubConfigRead, StandaloneChoice } from '@core/origin';
import { HUB_FILE_BUILD } from './build';
import { signInCard } from './testCard';

const m = vi.hoisted(() => ({
  read: vi.fn<(origin: string) => Promise<HubConfigRead>>(),
  set: vi.fn(() => 'set'),
  replace: vi.fn(),
  stop: vi.fn(),
}));
vi.mock('@core/origin', async (orig) => ({ ...(await orig<typeof Origin>()), readHubConfig: m.read, setStandaloneApi: m.set }));
vi.mock('./device', () => ({ startDeviceSignIn: () => ({ stop: m.stop }) }));

const { FirstRun } = await import('./FirstRun');

const ok: HubConfigRead = { ok: true, realmApiDomain: 'api.cloud.test', proxyDomain: 'computers.cloud.test', fileMin: HUB_FILE_BUILD };
const HREF = 'https://files.example.test/hoody-hub.html?x=1&hoody=dev#/';
const BAND = /^Not the built-in Hoody\. This page signs you in to /;

beforeEach(() => {
  m.read.mockReset();
  m.read.mockResolvedValue(ok);
  m.set.mockClear();
  m.replace.mockReset();
  Object.defineProperty(window, 'location', { configurable: true, value: { ...window.location, href: HREF, replace: m.replace, reload: vi.fn() } });
  (globalThis as { isSecureContext?: boolean }).isSecureContext = true;
});
afterEach(cleanup);

const show = async (choice: StandaloneChoice) => {
  render(<FirstRun start={{ kind: 'first-run', step: 'sign-in', choice }} />);
  await act(async () => { await Promise.resolve(); await Promise.resolve(); });
};

/** Another server is a WARNING, not a note: the kit's warn band (role alert, the warn look and icon), holding the
 *  sentence and the way back, and it is the title's description. */
const expectWarning = (sentence: string) => {
  const band = screen.getByRole('alert');
  expect(band).toHaveTextContent(sentence);
  expect(band.className).toMatch(/\bwarn\b/);
  expect(within(band).getByRole('button', { name: /^Use the built-in server$/ })).toBeInTheDocument();
  const h1 = screen.getByRole('heading', { level: 1 });
  expect(document.getElementById(h1.getAttribute('aria-describedby') ?? '')?.contains(band)).toBe(true);
};

describe('the link\'s choice on the sign-in card', () => {
  it('the built-in server: no band, no host, no footer; that origin asked and named', async () => {
    await show({ origin: 'https://api.cloud.test', asked: 'default' });
    expect(screen.queryByText(BAND)).toBeNull();
    expect(screen.queryByRole('button', { name: /^Use the built-in server$/ })).toBeNull();
    expect(screen.queryByText(/api\.cloud\.test/)).toBeNull();
    expect(screen.queryByText(/Hoody Hub · Build/)).toBeNull();
    expect(m.read).toHaveBeenCalledWith('https://api.cloud.test');
    expect(m.set).toHaveBeenCalledWith({ origin: 'https://api.cloud.test', realmApiDomain: 'api.cloud.test', proxyDomain: 'computers.cloud.test' });
  });

  it('the alternative: named in a warn band; "Use the built-in server" loads the same file without the parameter', async () => {
    await show({ origin: 'https://other.cloud.test', asked: 'alt' });
    expect(screen.getByText('Not the built-in Hoody. This page signs you in to other.cloud.test.')).toBeInTheDocument();
    expectWarning('Not the built-in Hoody. This page signs you in to other.cloud.test.');
    expect(m.read).toHaveBeenCalledWith('https://other.cloud.test');
    expect(m.set).toHaveBeenCalledWith(expect.objectContaining({ origin: 'https://other.cloud.test' }));
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /^Use the built-in server$/ })); });
    expect(m.replace).toHaveBeenCalledWith('https://files.example.test/hoody-hub.html?x=1#/');
  });

  it('this machine: named with its port', async () => {
    await show({ origin: 'http://localhost:3000', asked: 'local' });
    expect(screen.getByText('Not the built-in Hoody. This page signs you in to localhost:3000.')).toBeInTheDocument();
    expectWarning('Not the built-in Hoody. This page signs you in to localhost:3000.');
    expect(screen.getByRole('button', { name: /^Use the built-in server$/ })).toBeInTheDocument();
    expect(m.read).toHaveBeenCalledWith('http://localhost:3000');
  });

  it('the band shows in every state: also while connecting and when Hoody cannot be reached', async () => {
    m.read.mockReturnValue(new Promise(() => {}));
    render(<FirstRun start={{ kind: 'first-run', step: 'sign-in', choice: { origin: 'https://other.cloud.test', asked: 'alt' } }} />);
    expect(screen.getByText(BAND)).toBeInTheDocument();
    cleanup();
    m.read.mockResolvedValue({ ok: false, why: 'refused' });
    await show({ origin: 'https://other.cloud.test', asked: 'alt' });
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent("Hoody can't open this Hub right now");
    expect(screen.getByText(BAND)).toBeInTheDocument();
    cleanup();
    render(<FirstRun start={{ kind: 'first-run', step: 'blocked', why: 'signed_in', choice: { origin: 'https://other.cloud.test', asked: 'alt' } }} />);
    expect(screen.getByText(BAND)).toBeInTheDocument();
  });

  it('a refused parameter: the built-in server is used, the card says so, and the asked value is never shown', async () => {
    await show({ origin: 'https://api.cloud.test', asked: 'refused' });
    expect(screen.getByText('This link asked for a server this page does not use. It signs you in to cloud.test.')).toBeInTheDocument();
    // A refused link changed nothing: a quiet note, not a warning.
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByRole('button', { name: /^Use the built-in server$/ })).toBeNull();
    expect(document.body.textContent).not.toMatch(/hoody=dev|files\.example\.test/);
    expect(m.read).toHaveBeenCalledWith('https://api.cloud.test');
  });

  it('focus: another server or a refused link focuses the card title first, described by the band; the built-in one focuses the email field', async () => {
    for (const [choice, band] of [
      [{ origin: 'https://other.cloud.test', asked: 'alt' }, 'Not the built-in Hoody. This page signs you in to other.cloud.test.'],
      [{ origin: 'https://api.cloud.test', asked: 'refused' }, 'This link asked for a server this page does not use. It signs you in to cloud.test.'],
    ] as const) {
      await show(choice);
      await waitFor(() => { expect(screen.getByLabelText(/^Password/)).toBeInTheDocument(); });
      const h1 = screen.getByRole('heading', { level: 1 });
      expect(document.activeElement).toBe(h1);
      const note = document.getElementById(h1.getAttribute('aria-describedby') ?? '');
      expect(note?.textContent).toContain(band);
      cleanup();
    }
    await show({ origin: 'https://api.cloud.test', asked: 'default' });
    await waitFor(() => { expect(screen.getByLabelText(/^Password/)).toBeInTheDocument(); });
    expect(screen.getByRole('heading', { level: 1 })).not.toHaveAttribute('aria-describedby');
    expect(document.activeElement).toBe(screen.getByLabelText(/^Email or username/));
  });

  it('the brand: Hoody\'s mark and "Hoody" stand above the card, hidden from assistive tech; the title is the one h1', async () => {
    await show({ origin: 'https://api.cloud.test', asked: 'default' });
    const main = screen.getByRole('main');
    const brand = main.querySelector('p[aria-hidden="true"]');
    // The Hoody stock lockup (uppercase H, 112 x 32), not the Hub logo; its name as one line of hidden text.
    expect(brand?.querySelector('[data-brand-mark="lg"]')).not.toBeNull();
    expect(brand?.querySelector('[data-brand-art="hoody-32"] svg')?.getAttribute('viewBox')).toBe('0 0 112 32');
    expect(brand?.textContent).toBe('Hoody');
    // Above the card, on the page ground, as on Hoody's own sign-in page.
    expect(signInCard().contains(brand)).toBe(false);
    expect(brand && signInCard().compareDocumentPosition(brand) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy();
    expect(brand?.querySelector('svg')).not.toBeNull();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  });
});
