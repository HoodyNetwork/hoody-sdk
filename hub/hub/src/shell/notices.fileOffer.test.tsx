// notices.tsx: the standalone Hub whose Hoody offers a newer file shows a band in the notice row (NoticeRow, the shell's
// first row, in flow) with the version, Download (the Hoody's download address, a new tab) and Dismiss, which drops the
// offer for this page load. It is never the stale-chunk banner (CoreNotices, laid over the top of the page), never in
// focus mode, never on the served Hub (core keeps no offer there), and no offer shows nothing. The built file's layout
// (the top bar stays reachable, the band is not fixed) is checked in standalone/onefile.file.spec.ts.
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { hubFileOffer, offerHubFile } from '@core/shell';
import { installShared, shared } from '@core/session';
import { CoreNotices, NoticeRow } from './notices';

const OFFER = { version: '1.0.4', url: 'https://api.cloud.test/auth/hoody-hub.html' };
const TEXT = 'A newer Hub file is available: 1.0.4.';

/** This page as the standalone Hub (shared.js hubStandalonePage) on top of the test's shared.js. */
function standalone(): () => void {
  const real = shared();
  installShared({ ...real, hubStandalonePage: () => true });
  return () => { installShared(real); };
}

let undo: () => void = () => {};
afterEach(() => {
  cleanup();
  offerHubFile(null);
  undo();
  undo = () => {};
});

/** The band that says TEXT: the kit Band (data-hub-band) inside the notice row. */
const band = () => screen.getByText(TEXT).closest<HTMLElement>('[role="status"]');

describe('the newer-file band in the notice row', () => {
  it('the standalone Hub with a newer file offered: the version, Download to the Hoody\'s address, and Dismiss', () => {
    undo = standalone();
    offerHubFile(OFFER);
    render(<NoticeRow />);
    expect(band()).not.toBeNull();
    const link = screen.getByRole('link', { name: 'Download' });
    expect(link).toHaveAttribute('href', OFFER.url);
    // An address outside the page opens in a new tab: the Hub stays as it is.
    expect(link).toHaveAttribute('target', '_blank');
    expect(screen.getByRole('button', { name: 'Dismiss' })).toBeInTheDocument();
  });

  it('it is in the notice row, in flow: not the stale-chunk banner laid over the page, and not drawn by CoreNotices', () => {
    undo = standalone();
    offerHubFile(OFFER);
    render(<NoticeRow />);
    const b = band()!;
    expect(b.closest('[data-hub-notice-row]')).not.toBeNull();
    // Nothing between the band and the row sets a position of its own (the row is a grid area of the shell).
    for (let el: HTMLElement | null = b; el && !el.hasAttribute('data-hub-notice-row'); el = el.parentElement) {
      expect(el.style.position, el.outerHTML.slice(0, 80)).toBe('');
    }
    cleanup();
    render(<CoreNotices />);
    expect(screen.queryByText(TEXT)).toBeNull();
  });

  it('Dismiss hides it and drops the offer, so the page shows it no more (a remount included)', async () => {
    undo = standalone();
    offerHubFile(OFFER);
    const { unmount } = render(<NoticeRow />);
    await act(async () => { screen.getByRole('button', { name: 'Dismiss' }).click(); });
    expect(screen.queryByText(TEXT)).toBeNull();
    expect(hubFileOffer()).toBeNull();
    unmount();
    render(<NoticeRow />);
    expect(screen.queryByText(TEXT)).toBeNull();
  });

  it('Dismiss with focus on it hands focus to the page (the content area), not to nothing', async () => {
    undo = standalone();
    offerHubFile(OFFER);
    render(
      <>
        <NoticeRow />
        <main id="hub-main" tabIndex={-1} />
      </>,
    );
    const close = screen.getByRole('button', { name: 'Dismiss' });
    close.focus();
    await act(async () => { close.click(); });
    expect(screen.queryByText(TEXT)).toBeNull();
    expect(document.activeElement).toBe(document.getElementById('hub-main'));
  });

  it('focus mode (the shell draws no chrome): not drawn, and the offer stays for when it ends', () => {
    undo = standalone();
    offerHubFile(OFFER);
    render(<NoticeRow hidden />);
    expect(screen.queryByText(TEXT)).toBeNull();
    expect(hubFileOffer()).toEqual(OFFER);
  });

  it('the standalone Hub with no offer: nothing', () => {
    undo = standalone();
    render(<NoticeRow />);
    expect(screen.queryByText(/A newer Hub file/)).toBeNull();
  });

  it('the served Hub: never, even when something tried to keep an offer', () => {
    offerHubFile(OFFER);
    render(<NoticeRow />);
    expect(screen.queryByText(TEXT)).toBeNull();
    expect(screen.queryByRole('link', { name: 'Download' })).toBeNull();
  });
});
