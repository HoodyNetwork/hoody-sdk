// Vitest: the live terminal's money hand-off (parts/moneyHandoff.term.tsx) never reaches the web. On the web no live
// gate is installed, parts/moneyHandoff.tsx answers "not handed off" and draws nothing, and a checkout's review and the
// Add funds drawer keep their footers exactly as before: the Buy button and Continue to payment, no hand-off words.
// The web side does not read the gate at all, so even a gate set by mistake changes nothing here.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { liveGateInstalled, setLiveGate, type LiveGate } from '@core/live-gate';
import { resetUnknownCheckouts } from './data';
import { PAY } from './order/order.testing';
import page from './page';
import { MoneyHandoff, moneyInWebHub } from './parts/moneyHandoff';
import strings from './strings.en.json';

const GATE: LiveGate = { direct: () => Promise.reject(Object.assign(new Error('not sent'), { kind: 'not_sent', notSent: true })) };
const TERM_WORDS = 'made in the web Hub';

const file = vi.hoisted(() => ({ active: false, host: 'https://cloud.example/auth/home#' }));
vi.mock('@core', async orig => ({
  ...await orig<Record<string, unknown>>(),
  isStandalone: () => file.active,
  servedHubUrl: (route: string) => file.host + route,
}));

afterEach(() => {
  file.active = false;
  setLiveGate(null);
});

async function openDialog(path: string, ready: (d: HTMLElement) => Promise<unknown>) {
  resetUnknownCheckouts();
  await renderPage(page, { state: 'many', path });
  const dialog = await screen.findByRole('dialog', undefined, { timeout: 20000 });
  await ready(dialog);
  return dialog;
}

describe('web: no money hand-off', () => {
  it('no live gate on the web; the web side hands nothing off and draws nothing', () => {
    expect(liveGateInstalled()).toBe(false);
    expect(moneyInWebHub()).toBe(false);
    const { container } = render(<MoneyHandoff />);
    expect(container.innerHTML).toBe('');
  });

  it.each([false, true])('a checkout review keeps its Confirm footer (gate set by mistake: %s)', async (gated) => {
    if (gated) setLiveGate(GATE);
    const dialog = await openDialog('/billing?checkout=buy&plan=fam-plus', (d) => within(d).findByRole('checkbox', undefined, { timeout: 20000 }));
    // As checkout-standalone.test.tsx's served case: the terms ticked, Confirm is there and can act.
    expect(within(dialog).getByRole('checkbox')).toBeChecked();
    expect(within(dialog).getByRole('button', { name: PAY.buy })).toBeEnabled();
    expect(dialog.textContent).not.toContain(TERM_WORDS);
  });

  it.each([false, true])('Add funds keeps "Continue to payment" (gate set by mistake: %s)', async (gated) => {
    if (gated) setLiveGate(GATE);
    const dialog = await openDialog('/billing?sheet=funds', (d) =>
      waitFor(() => expect(d.querySelector('dl[aria-label="Wallet"]')).not.toBeNull(), { timeout: 20000 }));
    expect(await within(dialog).findByRole('button', { name: strings['top.go'] })).toBeInTheDocument();
    expect(dialog.textContent).not.toContain(TERM_WORDS);
  });
});

describe('single-file billing destinations', () => {
  it.each([
    'checkout=buy&plan=fam-plus',
    'checkout=pay&sub=a1b2c3d4e5f60718293a4b02',
    'checkout=upgrade&sub=a1b2c3d4e5f60718293a4b01&plan=fam-pro',
    'checkout=rent&item=mkt_sin_m&days=30',
    'sheet=funds',
  ] as const)('preserves the hosted return for %s', async search => {
    file.active = true;
    const dialog = await openDialog('/billing?' + search + '&from=%2Fhome%3Fsetup%3D1', d =>
      within(d).findByRole('link', { name: strings['co.standaloneOpen'] }, { timeout: 20000 }));
    const band = within(dialog);
    // What is bought stands on the page Plans; what is paid for something one has, and the wallet, stay on Billing.
    const page = /^checkout=(buy|upgrade|rent)/.test(search) ? '/plans?' : '/billing?';
    expect(band.getByRole('link', { name: strings['co.standaloneOpen'] })).toHaveAttribute('href', file.host + page + search + '&from=%2Fhome%3Fsetup%3D1');
    for (const label of [PAY.buy, PAY.rent, PAY.pay, PAY.upgrade, strings['top.go']]) {
      expect(band.queryByRole('button', { name: label })).toBeNull();
    }
  });
});

// Whether an account can have Free changes nothing about the plans on sale: one line under them says why there is none.
describe('Plans without an offer', () => {
  it.each(['buyer', 'availabilityUnread'])('keeps paid plans on sale for %s, and offers no Free server', async (state) => {
    await renderPage(page, { state, path: '/billing?view=plans', realm: 'all', computer: false });
    expect(await screen.findByRole('button', { name: 'Get Plus' }, { timeout: 10000 })).toBeEnabled();
    expect(screen.queryByText('Get your free server')).toBeNull();
    expect(screen.queryAllByText(/Free plan/).length).toBeLessThanOrEqual(1);
  });
});
