// The held bands say when they may be wrong: a refresh that failed keeps the
// last read's bands with an out-of-date note and Try again; a list cut short says a held server may be missing. Wallet &
// usage has neither: its servers say it themselves. Plans may say a held server in its own row.
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import page from './page';
import strings from './strings.en.json';

const fx = vi.hoisted(() => ({ fail: false, refetch: vi.fn() }));
vi.mock('./data', async (orig) => {
  const a = await orig<{ useSubs: () => Record<string, unknown> }>();
  return {
    ...a,
    // A failed refresh: the read keeps its last answer and says it failed.
    useSubs: () => {
      const r = a.useSubs();
      return fx.fail ? { ...r, isError: true, error: new Error('refresh failed'), refetch: fx.refetch } : r;
    },
  };
});

beforeEach(() => {
  fx.fail = false;
  fx.refetch.mockReset();
});

const held = async () => {
  await waitFor(() => expect(document.querySelector('[data-band="held-server"]')).not.toBeNull(), { timeout: 10_000 });
  return document.querySelector('[data-band="held-server"]') as HTMLElement;
};
const staleBand = () => document.querySelector('[data-band="held-stale"]') as HTMLElement | null;
const partialBand = () => document.querySelector('[data-band="held-partial"]') as HTMLElement | null;

describe('held bands after a failed refresh', () => {
  // Servers says a failed refresh in its own row of servers (parts/have/have.stale.test.tsx).
  for (const path of ['/billing?view=documents']) {
    it(`on ${path}: the last read stays, says it may be out of date, Try again reads again, Pay now stays`, async () => {
      fx.fail = true;
      await renderPage(page, { state: 'many', path });
      const b = await held();
      expect(b).toHaveTextContent(/^Bright Lynx is on hold\. Deleted after /);
      const s = staleBand();
      expect(s).not.toBeNull();
      expect(s).toHaveTextContent(strings['subs.heldStale']);
      // Enabled and not the kit's soft disable, which toBeEnabled passes.
      const pay = within(b).getByRole('button', { name: /^Pay now/ });
      expect(pay).toBeEnabled();
      expect(pay).not.toHaveAttribute('aria-disabled', 'true');
      // Nothing reads again on its own, so the one call below is the button's.
      expect(fx.refetch).not.toHaveBeenCalled();
      await userEvent.click(within(s as HTMLElement).getByRole('button', { name: strings['action.tryAgain'] }));
      expect(fx.refetch).toHaveBeenCalledTimes(1);
    });
  }

  it('a healthy read says nothing about being out of date', async () => {
    await renderPage(page, { state: 'many', path: '/billing?view=documents' });
    await held();
    expect(staleBand()).toBeNull();
  });

  it('on Wallet & usage: one warning for one failed read, with the servers of the last read and Pay now still there', async () => {
    fx.fail = true;
    await renderPage(page, { state: 'many', path: '/billing?view=wallet' });
    const note = await screen.findByText(strings['servers.failedPlans'], {}, { timeout: 10_000 });
    expect(staleBand()).toBeNull();
    expect(document.querySelector('[data-band="held-server"]')).toBeNull();
    const pay = await screen.findByRole('button', { name: /^Pay now · .*Bright Lynx/ });
    expect(pay).toBeEnabled();
    expect(pay).not.toHaveAttribute('aria-disabled', 'true');
    expect(fx.refetch).not.toHaveBeenCalled();
    await userEvent.click(within(note.closest('[data-band="list-failed"]') as HTMLElement).getByRole('button', { name: strings['action.tryAgain'] }));
    expect(fx.refetch).toHaveBeenCalledTimes(1);
  });

  it('a failed refresh with no held server: no held bands and no out-of-date note', async () => {
    fx.fail = true;
    await renderPage(page, { state: 'empty', path: '/billing?view=documents' });
    await screen.findByRole('table', { name: strings['doc.list.title'] }, { timeout: 10_000 });
    expect(document.querySelector('[data-band="held-server"]')).toBeNull();
    expect(staleBand()).toBeNull();
  });
});

describe('held bands on a list cut short', () => {
  for (const path of ['/billing?view=servers', '/billing?view=documents']) {
    it(`on ${path}: says a held server may be missing, with the counts`, async () => {
      fx.fail = false;
      await renderPage(page, { state: 'partial', path });
      await waitFor(() => expect(partialBand()).not.toBeNull(), { timeout: 10_000 });
      expect(partialBand()).toHaveTextContent(strings['subs.heldPartial'].replace('{{shown}}', '4').replace('{{total}}', '9'));
    });
  }

  it('on Wallet & usage: no held note, the table says the list is incomplete', async () => {
    await renderPage(page, { state: 'partial', path: '/billing?view=wallet' });
    await waitFor(() => expect(document.querySelector('[data-band="partial"]')).not.toBeNull(), { timeout: 10_000 });
    expect(partialBand()).toBeNull();
  });

  it('a whole list: no held note', async () => {
    await renderPage(page, { state: 'many', path: '/billing?view=documents' });
    await held();
    expect(partialBand()).toBeNull();
  });
});
