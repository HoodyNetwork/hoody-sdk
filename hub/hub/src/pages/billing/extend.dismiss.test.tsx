// Vitest: Extend rental when Stop tracking fails to free the hold (the dismiss answers false). The send stays held as it
// was, so when it lands late and another tab frees the hold, the dialog says it went through: one toast, it closes, no
// "Not extended yet" beside the moved end, and nothing is sent again.
import { act, configure, isOff, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, commerce, reply } from '@core';
import { holdOfLock, lockBase, pendingOf, release, resetChanges } from '@core/changes';
import type * as ToastModule from '@kit/states/Toast';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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
const plus = (isoEnd: string, days: number) => {
  const m = new Date(Date.parse(isoEnd));
  m.setUTCDate(m.getUTCDate() + days);
  return m.getTime();
};

const ctl = vi.hoisted(() => ({ dismissFail: false }));
vi.mock('./extend.data', async (orig) => {
  const m = await orig<typeof DataModule>();
  return {
    ...m,
    useExtendRental: () => {
      const r = m.useExtendRental();
      return { ...r, dismissHeld: async (h: Parameters<typeof r.dismissHeld>[0]) => (ctl.dismissFail ? false : r.dismissHeld(h)) };
    },
  };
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
  ctl.dismissFail = false;
});
afterEach(() => {
  vi.restoreAllMocks();
  resetExtendFixture();
  configure({ reactStrictMode: false });
});

describe('Extend rental: a Stop tracking that fails', { timeout: 90_000 }, () => {
  it('keeps the send held; when it lands and another tab frees the hold, the dialog says it went through and charges nothing more', async () => {
    await renderPage(page, { state: 'extend-funded', path: PATH, rules: apiRules() });
    const d = await dlg();
    await press(d);
    await within(d).findByText(ext['ext.unknown'], undefined, T);
    ctl.dismissFail = true;
    await stopTracking(d);
    await wait(800);
    expect(extendHolds(EXT_N12)).toHaveLength(1);
    expect(within(d).queryByText(/^Not extended yet/)).toBeNull();
    landLate();
    await releaseElsewhere();
    await waitFor(() => expect(extendedToasts()).toHaveLength(1), T);
    await closed();
    expect(screen.queryByText(/^Not extended yet/)).toBeNull();
    api.post = 'done';
    await wait(500);
    expect(extendSent).toHaveLength(1);
  });
});
