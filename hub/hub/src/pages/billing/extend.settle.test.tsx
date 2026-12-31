// Vitest: Extend rental once a held send is freed, over an API a test steers (the rentals read can fail, a lost send can
// land late). A freed hold that cannot be read stays an unknown outcome with the confirm locked; a success is said once
// (one toast, no "may have gone through" left behind) and the dialog closes, StrictMode included; a send whose end did
// not move keeps its length; a held send shows one end per length; every success reads the server rows again.
import { act, configure, fireEvent, isOff, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, commerce, queryClient, reply } from '@core';
import { holdOfLock, lockBase, pendingOf, release, resetChanges } from '@core/changes';
import type * as ToastModule from '@kit/states/Toast';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EXTEND_LOCK, extendHolds } from './extend.data';
import { saidHolds } from './extend-logic';
import { EXT_N12, extendSent, resetExtendFixture } from './fixtures';
import page from './page';
import lost from '@kit/states/lostAnswer.strings.en.json';
import ext from './parts/ExtendDialog.strings.en.json';

const T = { timeout: 20000 };
const PATH = `/billing?view=wallet&extend=${EXT_N12}`;
const fill = (s: string, v: Record<string, string>) => s.replace(/\{\{(\w+)\}\}/g, (_, k: string) => v[k] ?? '');
const NAME = fill(ext['ext.titleOf'], { server: 'Swift Otter' });
const DAY = 86_400_000;
const iso = (d: number) => new Date(Date.now() + d * DAY).toISOString();
const day = (ms: number) => new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
const plus = (isoEnd: string, days: number) => {
  const m = new Date(Date.parse(isoEnd));
  m.setUTCDate(m.getUTCDate() + days);
  return m.getTime();
};

const toasts = vi.hoisted(() => ({ shown: [] as Array<{ title: string; tone?: string }> }));
vi.mock('@kit/states/Toast', async (orig) => ({
  ...(await orig<typeof ToastModule>()),
  showToast: (c: { title: string; tone?: string }) => {
    toasts.shown.push(c);
    return `t${toasts.shown.length}`;
  },
}));
const extendedToasts = () => toasts.shown.filter((x) => /^Extended\./.test(x.title));

const dlg = () => screen.findByRole('dialog', { name: NAME }, T);
const closed = () => waitFor(() => expect(screen.queryByRole('dialog', { name: NAME })).toBeNull(), T);
const confirm = (d: HTMLElement) => within(d).findByRole('button', { name: ext['ext.confirm'] }, T);
const enabled = (b: HTMLElement) => waitFor(() => expect(isOff(b)).toBe(false), T);
const group = (d: HTMLElement) => within(d).getByRole('radiogroup', { name: ext['ext.lengthLabel'] });
const radio = (d: HTMLElement, days: number) => within(group(d)).queryByRole('radio', { name: new RegExp(`^${days} days`) }) as HTMLInputElement | null;
const body = (i: number) => extendSent[i] as { additional_days: number; expected_rental_end: string; max_charge_cents: number };
const wait = (ms: number) => act(async () => new Promise((r) => setTimeout(r, ms)));
async function press(d: HTMLElement) {
  const b = await confirm(d);
  await enabled(b);
  await userEvent.click(b);
}

// n12's rental as the API sends it, with an end a test moves, a rentals read that can fail, and an extend answer it
// picks: lost before it applies ('pending'), applied and lost ('lostApplied'), or done.
const api = { end: '', failGet: false, getDelay: 0, status: 'active' as 'active' | 'hold', post: 'pending' as 'pending' | 'lostApplied' | 'done' };
const row = () => ({
  id: EXT_N12,
  rental_start: iso(-29),
  rental_end: api.end,
  status: api.status,
  amount: '80.00',
  remaining_days: Math.max(0, Math.ceil((Date.parse(api.end) - Date.now()) / DAY)),
  server_id: '5e0000000000000000000012',
  is_free_tier: false,
  renewal_pricing_frozen: { '30': 3500, '90': 9900 },
  server: { id: '5e0000000000000000000012', name: 'n12', display_name: 'Swift Otter', city: 'Singapore', country: 'SG', is_vm: false },
});
const apiRules = () => {
  const { rentalsRoute, extendRoute } = commerce.commerceRoutes;
  return [
    reply(rentalsRoute, () => (api.failGet ? answers.refused(500, 'INTERNAL') : answers.ok({ statusCode: 200, data: [row()] }, api.getDelay || undefined))),
    reply(extendRoute, (req) => {
      extendSent.push(req.body);
      const b = (req.body ?? {}) as { additional_days?: number; expected_rental_end?: string };
      if (b.expected_rental_end !== api.end) return answers.refused(409, 'EXTENSION_ALREADY_APPLIED');
      if (api.post === 'pending') return answers.pending5xx();
      api.end = new Date(plus(api.end, b.additional_days ?? 0)).toISOString();
      if (api.post === 'lostApplied') return answers.lost();
      return answers.ok({ statusCode: 200, data: { rental: { id: EXT_N12, rental_end: api.end, status: 'active' }, transaction: { id: '7e00000000000000000000aa', amount: 35, currency: 'USD' } } });
    }),
  ];
};
// The last send lands after the read that followed it.
const landLate = () => {
  const b = body(extendSent.length - 1);
  api.end = new Date(plus(b.expected_rental_end, b.additional_days)).toISOString();
};
// Another tab frees this rental's hold (its own warned Stop tracking).
async function releaseElsewhere() {
  const c = pendingOf(lockBase(EXTEND_LOCK))[0]!;
  await act(async () => {
    await release(c.scope, c.digest, holdOfLock(c.scope, c.digest)!, { warned: true });
  });
  await waitFor(() => expect(extendHolds(EXT_N12)).toHaveLength(0), T);
}

async function stopTracking(d: HTMLElement) {
  await userEvent.click(within(d).getByRole('button', { name: lost.more }));
    await userEvent.click(await screen.findByRole('menuitem', { name: /Stop tracking/ }));
  const warn = await screen.findByRole('alertdialog', undefined, T);
  await userEvent.click(within(warn).getByRole('button', { name: /Stop tracking it/ }));
}

beforeEach(() => {
  resetChanges();
  resetExtendFixture();
  toasts.shown.length = 0;
  Object.assign(api, { end: iso(1), failGet: false, getDelay: 0, status: 'active', post: 'pending' });
});
afterEach(() => {
  vi.restoreAllMocks();
  resetExtendFixture();
  configure({ reactStrictMode: false });
});

describe('Extend rental: settling a freed hold', { timeout: 90_000 }, () => {
  it('a freed hold whose read fails stays unknown with no confirm offered; once the read works, Check again says it went through', async () => {
    const { router } = await renderPage(page, { state: 'extend-funded', path: PATH, rules: apiRules() });
    let d = await dlg();
    await press(d);
    await within(d).findByText(ext['ext.unknown'], undefined, T);
    await waitFor(() => expect(extendHolds(EXT_N12)).toHaveLength(1), T);
    landLate();
    // A reload: nothing cached, no dialog state; core keeps the hold.
    await act(async () => {
      await router.navigate({ href: '/billing?view=wallet' });
    });
    queryClient.removeQueries({ predicate: (q) => JSON.stringify(q.queryKey).includes('extendRentals') });
    await act(async () => {
      await router.navigate({ href: PATH });
    });
    d = await dlg();
    await within(d).findByText(ext['ext.unknown'], undefined, T);
    api.failGet = true;
    await releaseElsewhere();
    await wait(500);
    // Nothing that sends is offered while the outcome is unknown.
    expect(within(d).queryByRole('button', { name: ext['ext.confirm'] })).toBeNull();
    expect(within(d).getByText(ext['ext.unknown'])).toBeInTheDocument();
    // The read working again and a send that would succeed: still nothing is sent by itself, and no confirm comes back.
    api.failGet = false;
    api.post = 'done';
    await wait(500);
    expect(within(d).queryByRole('button', { name: ext['ext.confirm'] })).toBeNull();
    expect(extendSent).toHaveLength(1);
    await userEvent.click(await within(d).findByRole('button', { name: /Check again/ }, T));
    await waitFor(() => expect(extendedToasts()).toHaveLength(1), T);
    await closed();
    expect(extendSent).toHaveLength(1);
  });

  it('under StrictMode a done extension closes the dialog, and nothing more is sent', async () => {
    configure({ reactStrictMode: true });
    await renderPage(page, { state: 'extend-funded', path: PATH });
    const d = await dlg();
    await press(d);
    await waitFor(() => expect(extendedToasts()).toHaveLength(1), T);
    await closed();
    await wait(500);
    expect(extendSent).toHaveLength(1);
  });

  it('a lost answer proved in the open dialog leaves exactly one toast: the done one, with no "may have gone through"', async () => {
    await renderPage(page, { state: 'extend-lost', path: PATH });
    const d = await dlg();
    await press(d);
    await waitFor(() => expect(extendedToasts()).toHaveLength(1), T);
    await closed();
    await wait(1500);
    expect(toasts.shown).toHaveLength(1);
    expect(toasts.shown[0]!.tone).toBe('ok');
    expect(toasts.shown[0]!.title).toMatch(/^Extended\. Swift Otter is now rented until /);
  });

  it('a held quarter freed with the end unchanged keeps the quarter, says it is not extended yet, and the next press sends the quarter', async () => {
    await renderPage(page, { state: 'extend-funded', path: PATH, rules: apiRules() });
    const d = await dlg();
    await within(d).findByRole('radiogroup', undefined, T);
    await userEvent.click(radio(d, 90)!);
    await press(d);
    await within(d).findByText(ext['ext.unknown'], undefined, T);
    expect(body(0).additional_days).toBe(90);
    await userEvent.click(within(d).getByRole('button', { name: lost.more }));
    await userEvent.click(await screen.findByRole('menuitem', { name: /Stop tracking/ }));
    const warn = await screen.findByRole('alertdialog', undefined, T);
    await userEvent.click(within(warn).getByRole('button', { name: /Stop tracking it/ }));
    await within(d).findByText(fill(ext['ext.notYet'], { server: 'Swift Otter', date: day(Date.parse(api.end)) }), undefined, T);
    expect(radio(d, 90)?.checked).toBe(true);
    expect(within(d).queryByText(/the page changed while it ran/)).toBeNull();
    api.post = 'done';
    await press(d);
    await waitFor(() => expect(extendSent).toHaveLength(2), T);
    expect(body(1).additional_days).toBe(90);
  });

  it('a held month whose end then moved, opened again before any proof: the option and the summary show the same new end', async () => {
    const { router } = await renderPage(page, { state: 'extend-funded', path: PATH, rules: apiRules() });
    let d = await dlg();
    await press(d);
    await within(d).findByText(ext['ext.unknown'], undefined, T);
    await waitFor(() => expect(extendHolds(EXT_N12)).toHaveLength(1), T);
    const sentEnd = body(0).expected_rental_end;
    landLate();
    await act(async () => {
      await router.navigate({ href: '/billing?view=wallet' });
    });
    await act(async () => {
      await router.navigate({ href: PATH });
    });
    d = await dlg();
    await within(d).findByText(ext['ext.unknown'], undefined, T);
    // The rental read now ends a month later; the held send still means its own end plus a month.
    await within(d).findAllByText(day(Date.parse(api.end)), undefined, T);
    const want = day(plus(sentEnd, 30));
    const other = day(plus(api.end, 30));
    // Once in the month's option and once as the summary's new end date; the read end plus a month nowhere.
    await waitFor(() => expect((d.textContent ?? '').split(want).length - 1).toBeGreaterThanOrEqual(2), T);
    expect(radio(d, 30)?.checked).toBe(true);
    expect(d.textContent).not.toContain(other);
    expect(extendSent).toHaveLength(1);
  });

  it('a success said after Stop tracking reads the server rows again', async () => {
    await renderPage(page, { state: 'extend-funded', path: PATH, rules: apiRules() });
    const key = ['hub', 'test', 'test', 'test', 'src', 'computers', 'servers'];
    queryClient.setQueryData(key, []);
    const d = await dlg();
    await press(d);
    await within(d).findByText(ext['ext.unknown'], undefined, T);
    await waitFor(() => expect(extendHolds(EXT_N12)).toHaveLength(1), T);
    landLate();
    await userEvent.click(within(d).getByRole('button', { name: lost.more }));
    await userEvent.click(await screen.findByRole('menuitem', { name: /Stop tracking/ }));
    const warn = await screen.findByRole('alertdialog', undefined, T);
    await userEvent.click(within(warn).getByRole('button', { name: /Stop tracking it/ }));
    await waitFor(() => expect(extendedToasts()).toHaveLength(1), T);
    await waitFor(() => expect(queryClient.getQueryState(key)?.isInvalidated).toBe(true), T);
    queryClient.removeQueries({ queryKey: key, exact: true });
  });

  it('a send that lands after "Not extended yet" finishes as done at the next press, and nothing more is charged', async () => {
    await renderPage(page, { state: 'extend-funded', path: PATH, rules: apiRules() });
    const d = await dlg();
    await press(d);
    await within(d).findByText(ext['ext.unknown'], undefined, T);
    await stopTracking(d);
    await within(d).findByText(/^Not extended yet/, undefined, T);
    landLate();
    api.post = 'done';
    await press(d);
    await waitFor(() => expect(extendedToasts()).toHaveLength(1), T);
    expect(extendedToasts()[0]!.title).toContain(day(Date.parse(api.end)));
    await closed();
    await wait(500);
    expect(extendSent).toHaveLength(1);
  });

  it('a send that lands after "Not extended yet" finishes as done as soon as a read shows the moved end', async () => {
    await renderPage(page, { state: 'extend-funded', path: PATH, rules: apiRules() });
    const d = await dlg();
    await press(d);
    await within(d).findByText(ext['ext.unknown'], undefined, T);
    await stopTracking(d);
    await within(d).findByText(/^Not extended yet/, undefined, T);
    landLate();
    await act(async () => {
      await queryClient.refetchQueries({ predicate: (q) => JSON.stringify(q.queryKey).includes('extendRentals') });
    });
    await waitFor(() => expect(extendedToasts()).toHaveLength(1), T);
    await closed();
    expect(screen.queryByText(/^Not extended yet/)).toBeNull();
    expect(extendSent).toHaveLength(1);
  });

  it('a held month that expired before an unchanged Stop tracking leaves nothing picked and the confirm off until a pick', async () => {
    api.status = 'hold';
    api.end = iso(-2);
    await renderPage(page, { state: 'extend-hold-funded', path: PATH, rules: apiRules() });
    const d = await dlg();
    await waitFor(() => expect(radio(d, 30)?.checked).toBe(true), T);
    await press(d);
    await within(d).findByText(ext['ext.unknown'], undefined, T);
    const real = Date.now();
    vi.spyOn(Date, 'now').mockImplementation(() => real + 29 * DAY);
    await stopTracking(d);
    await within(d).findByText(/^Not extended yet/, undefined, T);
    await wait(300);
    expect(radio(d, 30)).toBeNull();
    expect(radio(d, 90)?.checked).toBe(false);
    const b = await confirm(d);
    expect(isOff(b)).toBe(true);
    api.post = 'done';
    fireEvent.click(b);
    await wait(500);
    expect(extendSent).toHaveLength(1);
    await userEvent.click(radio(d, 90)!);
    await enabled(b);
  });

  it('a success another dialog already said still closes this one, with no second toast and nothing sent again', async () => {
    await renderPage(page, { state: 'extend-funded', path: PATH, rules: apiRules() });
    const d = await dlg();
    await press(d);
    await within(d).findByText(ext['ext.unknown'], undefined, T);
    // The same send, said by a dialog that was closed and opened again while its proof was out.
    saidHolds.add(extendHolds(EXT_N12)[0]!.hold);
    landLate();
    await userEvent.click(await within(d).findByRole('button', { name: /Check again/ }, T));
    await closed();
    expect(extendedToasts()).toHaveLength(0);
    api.post = 'done';
    await wait(500);
    expect(extendSent).toHaveLength(1);
  });
});
