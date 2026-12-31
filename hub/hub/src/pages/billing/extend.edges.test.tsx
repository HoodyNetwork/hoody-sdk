// Vitest: Extend rental at its edges, over an API a test steers. A length that leaves the list (the clock moved, a
// fresh read, a refusal, a held send's length, an old address) leaves nothing picked and the confirm off until the
// person picks; a read while a press is out leaves that press's answer to finish it, with the amount; leaving during
// the press's read sends nothing; a price or an end that changed takes no press for a moment; a closed dialog's check keeps its warning; a hold from another end retires the line
// about the old send.
import { act, configure, fireEvent, isOff, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, commerce, queryClient, reply } from '@core';
import { holdOfLock, lockBase, pendingOf, release, resetChanges } from '@core/changes';
import { GATE_ARM, withGateArm } from '@kit/agent/gateArm';
import type * as ToastModule from '@kit/states/Toast';
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import type * as DataModule from './extend.data';
import { EXTEND_LOCK, extendHolds } from './extend.data';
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

// A hold another tab's send left (its identity), shown in this tab when set.
const ctl = vi.hoisted(() => ({ hold: null as null | { vars: { id: string; days: number; expected: string; max: number }; hold: string } }));
vi.mock('./extend.data', async (orig) => {
  const m = await orig<typeof DataModule>();
  return { ...m, extendHolds: (id: string) => (ctl.hold && ctl.hold.vars.id === id ? [ctl.hold] : m.extendHolds(id)) };
});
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
const api = { end: '', month: 3500, failGet: false, getDelay: 0, postDelay: 0, city: 'Singapore', status: 'active' as 'active' | 'hold', post: 'pending' as 'pending' | 'lostApplied' | 'done' | 'lengthGone' };
const row = () => ({
  id: EXT_N12,
  rental_start: iso(-29),
  rental_end: api.end,
  status: api.status,
  amount: '80.00',
  remaining_days: Math.max(0, Math.ceil((Date.parse(api.end) - Date.now()) / DAY)),
  server_id: '5e0000000000000000000012',
  is_free_tier: false,
  renewal_pricing_frozen: { '30': api.month, '90': 9900 },
  server: { id: '5e0000000000000000000012', name: 'n12', display_name: 'Swift Otter', city: api.city, country: 'SG', is_vm: false },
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
      if (api.post === 'lengthGone') return answers.refused(400, 'INVALID_DURATION');
      api.end = new Date(plus(api.end, b.additional_days ?? 0)).toISOString();
      if (api.post === 'lostApplied') return answers.lost();
      return answers.ok({ statusCode: 200, data: { rental: { id: EXT_N12, rental_end: api.end, status: 'active' }, transaction: { id: '7e00000000000000000000aa', amount: 30, currency: 'USD' } } }, api.postDelay || undefined);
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
  Object.assign(api, { end: iso(1), month: 3500, failGet: false, getDelay: 0, postDelay: 0, city: 'Singapore', status: 'active', post: 'pending' });
  ctl.hold = null;
});
afterEach(() => {
  vi.restoreAllMocks();
  resetExtendFixture();
  configure({ reactStrictMode: false });
});

const refetchRentals = () =>
  act(async () => {
    await queryClient.refetchQueries({ predicate: (q) => JSON.stringify(q.queryKey).includes('extendRentals') });
  });
const later = (days: number) => {
  const real = Date.now();
  vi.spyOn(Date, 'now').mockImplementation(() => real + days * DAY);
};
// The month of a held rental that ended two days ago, open with the month picked.
async function heldMonth() {
  api.status = 'hold';
  api.end = iso(-2);
  const r = await renderPage(page, { state: 'extend-hold-funded', path: PATH, rules: apiRules() });
  const d = await dlg();
  return { ...r, d };
}
async function nothingPicked(d: HTMLElement) {
  await waitFor(() => expect(radio(d, 30)).toBeNull(), T);
  expect(radio(d, 90)?.checked).toBe(false);
  const b = await confirm(d);
  expect(isOff(b)).toBe(true);
  expect(b).toHaveAccessibleDescription(ext['ext.whyPick']);
  return b;
}
async function noSendThenPick(d: HTMLElement, b: HTMLElement, posts: number) {
  api.post = 'done';
  fireEvent.click(b);
  await wait(500);
  expect(extendSent).toHaveLength(posts);
  await userEvent.click(radio(d, 90)!);
  await enabled(b);
}
async function toNotYet(d: HTMLElement) {
  await press(d);
  await within(d).findByText(ext['ext.unknown'], undefined, T);
  await stopTracking(d);
  await within(d).findByText(/^Not extended yet/, undefined, T);
}

describe('Extend rental: a length that leaves the list leaves nothing picked', { timeout: 90_000 }, () => {
  it('a press after the month passed says so, checks nothing, and the confirm waits for a pick', async () => {
    const { d } = await heldMonth();
    await waitFor(() => expect(radio(d, 30)?.checked).toBe(true), T);
    const b = await confirm(d);
    await enabled(b);
    later(29);
    fireEvent.click(b);
    await within(d).findByText(ext['ext.refused.lengthGone'], undefined, T);
    await nothingPicked(d);
    await noSendThenPick(d, b, 0);
  });

  it('the month passing while the dialog sits open checks nothing on the next redraw', async () => {
    const { d } = await heldMonth();
    await waitFor(() => expect(radio(d, 30)?.checked).toBe(true), T);
    later(29);
    api.city = 'Singapura';
    await refetchRentals();
    const b = await nothingPicked(d);
    await noSendThenPick(d, b, 0);
  });

  it('a length the API says is no longer offered leaves the list for this visit, and nothing is checked', async () => {
    await renderPage(page, { state: 'extend-funded', path: PATH, rules: apiRules() });
    const d = await dlg();
    api.post = 'lengthGone';
    await press(d);
    await within(d).findByText(ext['ext.refused.lengthGone'], undefined, T);
    const b = await nothingPicked(d);
    await noSendThenPick(d, b, 1);
  });

  it('a held month that passed before another tab freed it unchanged checks nothing', async () => {
    const { d } = await heldMonth();
    await press(d);
    await within(d).findByText(ext['ext.unknown'], undefined, T);
    later(29);
    await releaseElsewhere();
    await within(d).findByText(/^Not extended yet/, undefined, T);
    const b = await nothingPicked(d);
    await noSendThenPick(d, b, 1);
  });

  it('an address naming a length no longer offered opens with nothing checked', async () => {
    api.status = 'hold';
    api.end = iso(-31);
    await renderPage(page, { state: 'extend-hold-funded', path: `${PATH}&days=30`, rules: apiRules() });
    const d = await dlg();
    await within(d).findByRole('radiogroup', undefined, T);
    const b = await nothingPicked(d);
    await noSendThenPick(d, b, 0);
  });

  it('opening with no length named still picks the month', async () => {
    await renderPage(page, { state: 'extend-funded', path: PATH, rules: apiRules() });
    const d = await dlg();
    await waitFor(() => expect(radio(d, 30)?.checked).toBe(true), T);
    await enabled(await confirm(d));
  });
});

describe('Extend rental: reads, leaving and other tabs around a send', { timeout: 90_000 }, () => {
  it('a rentals read while a press is out leaves that press to finish, with the amount it charged', async () => {
    await renderPage(page, { state: 'extend-funded', path: PATH, rules: apiRules() });
    const d = await dlg();
    await toNotYet(d);
    api.post = 'done';
    api.postDelay = 1500;
    await press(d);
    await wait(300);
    expect(extendSent).toHaveLength(2);
    await refetchRentals();
    await wait(300);
    expect(extendedToasts()).toHaveLength(0);
    await waitFor(() => expect(extendedToasts()).toHaveLength(1), T);
    expect(extendedToasts()[0]!.title).toMatch(/and \$30\.00 was charged\.$/);
    await closed();
  });

  it.each([
    ['price', () => { api.month = 4200; }],
    ['end, moved by an extension made elsewhere,', () => { api.end = new Date(plus(api.end, 30)).toISOString(); }],
  ])('another %s found at the press: shown, and the second half of a double-click charges nothing; a press after that sends what is shown', async (_, change) => {
    await renderPage(page, { state: 'extend-funded', path: PATH, rules: apiRules() });
    const d = await dlg();
    const b = await confirm(d);
    await enabled(b);
    api.post = 'done';
    change();
    // The moment after the change is held open, however slow the test runs.
    const back = withGateArm(60_000);
    onTestFinished(back);
    await userEvent.click(b);
    await within(d).findByText(ext['ext.changed'], undefined, T);
    await enabled(b);
    await userEvent.click(b);
    await wait(300);
    expect(extendSent).toHaveLength(0);
    expect(within(d).getByText(ext['ext.changed'])).toBeInTheDocument();
    back();
    await wait(GATE_ARM.ms + 100);
    const end = api.end;
    await userEvent.click(b);
    await waitFor(() => expect(extendSent).toHaveLength(1), T);
    expect(body(0)).toMatchObject({ additional_days: 30, expected_rental_end: end, max_charge_cents: api.month });
  });

  it('leaving while the press reads the rental sends nothing', async () => {
    const { router } = await renderPage(page, { state: 'extend-funded', path: PATH, rules: apiRules() });
    const d = await dlg();
    api.post = 'done';
    const b = await confirm(d);
    await enabled(b);
    api.getDelay = 800;
    fireEvent.click(b);
    await wait(100);
    await act(async () => {
      await router.navigate({ href: '/billing?view=wallet' });
    });
    await closed();
    await wait(1500);
    expect(extendSent).toHaveLength(0);
  });

  it("a closed dialog's check, with the hold freed elsewhere and the end unchanged, keeps the warning", async () => {
    const { router } = await renderPage(page, { state: 'extend-funded', path: PATH, rules: apiRules() });
    const d = await dlg();
    await press(d);
    await within(d).findByText(ext['ext.unknown'], undefined, T);
    await act(async () => {
      await router.navigate({ href: '/billing?view=wallet' });
    });
    await closed();
    await releaseElsewhere();
    const unknown = toasts.shown.find((x) => x.tone === 'unknown') as { action?: { onAction: () => Promise<boolean> | boolean } } | undefined;
    expect(unknown?.action).toBeDefined();
    let res: unknown = null;
    await act(async () => {
      res = await unknown!.action!.onAction();
    });
    expect(res).toBe(false);
    expect(extendedToasts()).toHaveLength(0);
  });

  it('a hold from another end retires the line about the old send, and says that send went through', async () => {
    await renderPage(page, { state: 'extend-funded', path: PATH, rules: apiRules() });
    const d = await dlg();
    await toNotYet(d);
    landLate();
    // Another tab sends from the moved end; its send is held, and this tab shows that hold.
    ctl.hold = { vars: { id: EXT_N12, days: 30, expected: api.end, max: 3500 }, hold: 'another-tab' };
    api.city = 'Singapura';
    await refetchRentals();
    await waitFor(() => expect(within(d).queryByText(/^Not extended yet/)).toBeNull(), T);
    await waitFor(() => expect(extendedToasts()).toHaveLength(1), T);
    expect(extendedToasts()[0]!.title).toContain(day(Date.parse(api.end)));
    expect(extendSent).toHaveLength(1);
  });
});
