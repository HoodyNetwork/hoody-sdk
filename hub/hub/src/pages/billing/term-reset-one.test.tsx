// Vitest: back from Add funds with a billing term the plan no longer sells, on a plan left with one term. There is no
// term field to say it under, so the drawer says the reset on its own (buy.termReset_*). A plan with several terms
// says it under its field. And the kept term and location go when Add funds is left without a top-up: they would otherwise
// be put over those of the next checkout of that plan.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { resetUnknownCheckouts } from './data';
import order from './order/strings.en.json';
import page from './page';
import strings from './strings.en.json';

const fx = vi.hoisted(() => ({ resume: null as number | null, region: null as string | null, forgot: 0 }));
vi.mock('./data', async (orig) => {
  const a: Record<string, any> = await orig();
  return {
    ...a,
    resumeTerm: (family: string | null) => (family ? fx.resume : null),
    forgetResumeTerm: () => {
      fx.forgot += 1;
      fx.resume = null;
    },
    forgetResumeRegion: () => {
      fx.region = null;
    },
    // Add funds keeps the term and the location of the plan being bought (core's record on a real page); no other kind of
    // checkout keeps them.
    markResume: (kind: string) => {
      if (kind !== 'buy') return;
      fx.resume = 12;
      fx.region = 'fi-hel';
    },
  };
});

afterEach(() => {
  fx.resume = null;
  fx.region = null;
  fx.forgot = 0;
});

let router: Awaited<ReturnType<typeof renderPage>>['router'] | undefined;
async function open(plan: string, state = 'plans-terms') {
  ({ router } = await renderPage(page, { state, path: `/billing?checkout=buy&plan=${plan}` }));
  return screen.findByRole('dialog', undefined, { timeout: 20000 });
}

describe('a kept term the plan no longer sells', () => {
  const resetToYearly = strings['buy.termReset_other'].replace('{{count}}', '12');
  it('a plan with one term left: the reset is its own notice, and no term field is drawn', async () => {
    fx.resume = 3;
    const dialog = await open('fam-plus', 'plans-one-term');
    expect(await within(dialog).findByText(resetToYearly, undefined, { timeout: 20000 })).toBeInTheDocument();
    expect(within(dialog).queryByRole('radiogroup', { name: order.term })).toBeNull();
    expect(fx.forgot).toBe(1);
  });
  it('nothing kept: no reset is said', async () => {
    const dialog = await open('fam-plus', 'plans-one-term');
    await within(dialog).findByRole('checkbox', undefined, { timeout: 20000 });
    expect(within(dialog).queryByText(resetToYearly)).toBeNull();
  });
  it('a plan with several terms says it under its field, once', async () => {
    fx.resume = 6;
    const dialog = await open('fam-pro');
    const field = await within(dialog).findByRole('radiogroup', { name: order.term }, { timeout: 20000 });
    expect(await within(dialog).findAllByText(strings['buy.termReset_one'])).toHaveLength(1);
    expect(field).toBeInTheDocument();
  });
});

// 'wallet-short': the wallet does not cover the plan, so the review offers Add funds in place.
describe('the term and the location kept while Add funds is open', () => {
  beforeEach(() => resetUnknownCheckouts());
  const back = async (dialog: HTMLElement) =>
    userEvent.click(within(dialog.querySelector('footer') as HTMLElement).getByRole('button', { name: strings['co.backToCheckout'] }));
  const toFunds = async () => {
    const review = await open('fam-plus', 'wallet-short');
    await userEvent.click(await within(review).findByRole('button', { name: strings.addFunds }, { timeout: 20000 }));
    const dialog = await screen.findByRole('dialog');
    await within(dialog).findByRole('button', { name: strings['top.go'] }, { timeout: 20000 });
    expect(fx.resume).toBe(12);
    expect(fx.region).toBe('fi-hel');
    return dialog;
  };
  it('Back without a top-up: nothing waits to be continued, so the next checkout of the plan opens on its own term and location', async () => {
    const dialog = await toFunds();
    await back(dialog);
    await waitFor(() => expect(fx.resume).toBeNull());
    expect(fx.region).toBeNull();
    expect(await within(await screen.findByRole('dialog')).findByRole('button', { name: strings.addFunds }, { timeout: 20000 })).toBeInTheDocument();
  });
  it("the browser's Back out of Add funds, nothing sent: both go too, for no step back to the checkout comes", async () => {
    await toFunds();
    await act(async () => { await router!.navigate({ href: '/billing' } as never); });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(fx.resume).toBeNull();
    expect(fx.region).toBeNull();
  });
  it("the browser's Back after the payment page was opened: both stay (control)", async () => {
    const dialog = await toFunds();
    const go = within(dialog).getByRole('button', { name: strings['top.go'] });
    await waitFor(() => expect(go).toBeEnabled());
    await userEvent.click(go);
    await within(dialog).findByRole('link', { name: strings['top.open'] }, { timeout: 20000 });
    await act(async () => { await router!.navigate({ href: '/billing' } as never); });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(fx.resume).toBe(12);
    expect(fx.region).toBe('fi-hel');
  });
  it('a plan still waits for its top-up, then Add funds and Back in an upgrade: the plan keeps its term and location', async () => {
    fx.resume = 12;
    fx.region = 'fi-hel';
    await renderPage(page, { state: 'wallet-short', path: '/billing?checkout=upgrade&sub=a1b2c3d4e5f60718293a4b01&plan=fam-pro' });
    const review = await screen.findByRole('dialog', undefined, { timeout: 20000 });
    await userEvent.click((await within(review).findAllByRole('button', { name: strings.addFunds }, { timeout: 20000 }))[0]!);
    const dialog = await screen.findByRole('dialog');
    await within(dialog).findByRole('button', { name: strings['top.go'] }, { timeout: 20000 });
    await back(dialog);
    expect((await within(await screen.findByRole('dialog')).findAllByRole('button', { name: strings.addFunds }, { timeout: 20000 })).length).toBeGreaterThan(0);
    expect(fx.resume).toBe(12);
    expect(fx.region).toBe('fi-hel');
    expect(fx.forgot).toBe(0);
  });
  it('Back after the payment page was opened: both stay for the way back (control)', async () => {
    const dialog = await toFunds();
    const go = within(dialog).getByRole('button', { name: strings['top.go'] });
    await waitFor(() => expect(go).toBeEnabled());
    await userEvent.click(go);
    await within(dialog).findByRole('link', { name: strings['top.open'] }, { timeout: 20000 });
    await back(dialog);
    expect(await within(await screen.findByRole('dialog')).findByRole('button', { name: strings.addFunds }, { timeout: 20000 })).toBeInTheDocument();
    expect(fx.resume).toBe(12);
    expect(fx.region).toBe('fi-hel');
  });
});
