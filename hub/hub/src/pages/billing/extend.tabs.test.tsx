// Vitest: Extend rental while another tab sends for the same rental, over an API a test steers. Another tab's send that
// is freed unchanged leaves nothing checked, whatever this dialog showed (a length, nothing, the address's length) and
// also when the dialog opened behind it; this dialog's own send that landed is said even when another tab's hold reached
// it first or while a check was out, and a slow check never rewrites the newer hold the dialog shows; a closed dialog's
// check that finds no row keeps its warning; opening with the month no longer offered checks nothing; the address's
// length is taken once; a retry line whose length goes says so.
import { act, configure, fireEvent, isOff, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, commerce, queryClient, reply } from '@core';
import { holdOfLock, lockBase, pendingOf, release, resetChanges } from '@core/changes';
import type * as CoreModule from '@core';
import type * as ToastModule from '@kit/states/Toast';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as DataModule from './extend.data';
import { EXTEND_LOCK, extendHolds } from './extend.data';
import { EXT_N12, extendSent, resetExtendFixture } from './fixtures';
import page from './page';
import lost from '@kit/states/lostAnswer.strings.en.json';
import ext from './parts/ExtendDialog.strings.en.json';
import pageStrings from './strings.en.json';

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
// The one-file Hub, when a test sets it: the dialog hands off to the served Hub with a link.
const hub = vi.hoisted(() => ({ standalone: false }));
vi.mock('@core', async (orig) => ({
  ...(await orig<typeof CoreModule>()),
  isStandalone: () => hub.standalone,
  servedHubUrl: (route = '') => `https://served.example/#${route}`,
}));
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
const api = { gate: null as null | Promise<void>, gets: 0, end: '', noRow: false, tiers: { '30': 3500, '90': 9900 } as Record<string, number>, failGet: false, getDelay: 0, postDelay: 0, city: 'Singapore', status: 'active' as 'active' | 'hold', post: 'pending' as 'pending' | 'lostApplied' | 'done' | 'lengthGone' };
const row = () => ({
  id: EXT_N12,
  rental_start: iso(-29),
  rental_end: api.end,
  status: api.status,
  amount: '80.00',
  remaining_days: Math.max(0, Math.ceil((Date.parse(api.end) - Date.now()) / DAY)),
  server_id: '5e0000000000000000000012',
  is_free_tier: false,
  renewal_pricing_frozen: api.tiers,
  server: { id: '5e0000000000000000000012', name: 'n12', display_name: 'Swift Otter', city: api.city, country: 'SG', is_vm: false },
});
const apiRules = () => {
  const { rentalsRoute, extendRoute } = commerce.commerceRoutes;
  return [
    reply(rentalsRoute, async () => {
      api.gets += 1;
      const a = api.failGet ? answers.refused(500, 'INTERNAL') : answers.ok({ statusCode: 200, data: api.noRow ? [] : [row()] }, api.getDelay || undefined);
      // A read a test holds back answers what the rental was when it was asked, once the test lets it go.
      const g = api.gate;
      api.gate = null;
      if (g) await g;
      return a;
    }),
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
// The next rentals read waits until the returned function lets it answer.
const holdNextRead = () => {
  let open = () => undefined as void;
  api.gate = new Promise<void>((r) => {
    open = r;
  });
  return () =>
    act(async () => {
      open();
      await new Promise((r) => setTimeout(r, 0));
    });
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
  Object.assign(api, { gate: null, gets: 0, end: iso(1), noRow: false, tiers: { '30': 3500, '90': 9900 }, failGet: false, getDelay: 0, postDelay: 0, city: 'Singapore', status: 'active', post: 'pending' });
  ctl.hold = null;
  hub.standalone = false;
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

let pokes = 0;
// A redraw with nothing read again (another tab's hold reaches this one before any read): the address moves.
const poke = (router: { navigate: (o: { href: string }) => Promise<unknown> }) =>
  act(async () => {
    pokes += 1;
    await router.navigate({ href: `${PATH}&poke=${pokes}` });
  });
const otherHold = (days: number, expected: string) => {
  ctl.hold = { vars: { id: EXT_N12, days, expected, max: days === 90 ? 9900 : 3500 }, hold: `another-tab-${days}-${expected}` };
};
const checked = (d: HTMLElement) => [30, 90].filter((n) => radio(d, n)?.checked);
// Nothing checked while the lengths are still offered: the confirm waits for a pick.
async function noneChecked(d: HTMLElement) {
  await waitFor(() => expect(checked(d)).toEqual([]), T);
  const b = await confirm(d);
  expect(isOff(b)).toBe(true);
  expect(b).toHaveAccessibleDescription(ext['ext.whyPick']);
  return b;
}

describe('Extend rental: another tab sends while this dialog is open', { timeout: 90_000 }, () => {
  it("another tab's send of another length freed unchanged checks nothing and offers no retry: a next send is a new pick", async () => {
    const { router } = await renderPage(page, { state: 'extend-funded', path: PATH, rules: apiRules() });
    const d = await dlg();
    await waitFor(() => expect(radio(d, 30)?.checked).toBe(true), T);
    otherHold(90, api.end);
    await poke(router);
    await waitFor(() => expect(radio(d, 90)?.checked).toBe(true), T);
    ctl.hold = null;
    await poke(router);
    await within(d).findByText(fill(ext['ext.notYetChoose'], { server: 'Swift Otter', date: day(Date.parse(api.end)) }), undefined, T);
    expect(within(d).queryByText(/can't be charged twice/)).toBeNull();
    const b = await noneChecked(d);
    await noSendThenPick(d, b, 0);
  });

  it("this dialog's own quarter, held, closed and opened again, then freed unchanged: the quarter stays checked and is what a retry sends", async () => {
    const { router } = await renderPage(page, { state: 'extend-funded', path: PATH, rules: apiRules() });
    let d = await dlg();
    await within(d).findByRole('radiogroup', undefined, T);
    await userEvent.click(radio(d, 90)!);
    await press(d);
    await within(d).findByText(ext['ext.unknown'], undefined, T);
    await act(async () => {
      await router.navigate({ href: '/billing?view=wallet' });
    });
    await closed();
    await act(async () => {
      await router.navigate({ href: PATH });
    });
    d = await dlg();
    await waitFor(() => expect(checked(d)).toEqual([90]), T);
    await stopTracking(d);
    await within(d).findByText(fill(ext['ext.notYet'], { server: 'Swift Otter', date: day(Date.parse(api.end)) }), undefined, T);
    expect(checked(d)).toEqual([90]);
    api.post = 'done';
    await press(d);
    await waitFor(() => expect(extendSent).toHaveLength(2), T);
    expect(body(1).additional_days).toBe(90);
    expect(body(1).max_charge_cents).toBe(9900);
    expect(body(1).expected_rental_end).toBe(body(0).expected_rental_end);
  });

  it("another tab's send freed after this dialog's own pick left the list checks nothing", async () => {
    const { router, d } = await heldMonth();
    await waitFor(() => expect(radio(d, 30)?.checked).toBe(true), T);
    otherHold(90, api.end);
    await poke(router);
    await waitFor(() => expect(radio(d, 90)?.checked).toBe(true), T);
    later(29);
    ctl.hold = null;
    await poke(router);
    await within(d).findByText(/^Not extended yet/, undefined, T);
    const b = await nothingPicked(d);
    await noSendThenPick(d, b, 0);
  });

  it("this dialog's send that landed is said when a read shows it, even when another tab's hold came first", async () => {
    const { router } = await renderPage(page, { state: 'extend-funded', path: PATH, rules: apiRules() });
    const d = await dlg();
    await toNotYet(d);
    landLate();
    // The other tab sends a quarter from the moved end; its hold reaches this tab before this tab reads the rental again.
    otherHold(90, api.end);
    await poke(router);
    await waitFor(() => expect(within(d).queryByText(/^Not extended yet/)).toBeNull(), T);
    expect(extendedToasts()).toHaveLength(0);
    api.city = 'Singapura';
    await refetchRentals();
    await waitFor(() => expect(extendedToasts()).toHaveLength(1), T);
    expect(extendedToasts()[0]!.title).toContain(day(Date.parse(api.end)));
    // The other tab's send is freed with the end unchanged: nothing more is said; this dialog's own send went through, so
    // nothing is checked and no retry is offered (a press would buy the month a second time).
    ctl.hold = null;
    await poke(router);
    await within(d).findByText(fill(ext['ext.endsNow'], { server: 'Swift Otter', date: day(Date.parse(api.end)) }), undefined, T);
    expect(within(d).queryByText(/can't be charged twice/)).toBeNull();
    expect(extendedToasts()).toHaveLength(1);
    const b = await noneChecked(d);
    await noSendThenPick(d, b, 1);
  });

  it("a slow check of this dialog's freed send leaves another tab's newer hold as it is shown", async () => {
    const { router } = await renderPage(page, { state: 'extend-funded', path: PATH, rules: apiRules() });
    const d = await dlg();
    await press(d);
    await within(d).findByText(ext['ext.unknown'], undefined, T);
    const gets = api.gets;
    const answer = holdNextRead();
    await releaseElsewhere();
    // The check of the freed send has asked for the rental; its answer (the end unchanged) waits.
    await waitFor(() => expect(api.gets).toBe(gets + 1), T);
    otherHold(90, api.end);
    await poke(router);
    await waitFor(() => expect(radio(d, 90)?.checked).toBe(true), T);
    // The slow read arrives after the newer hold was taken in.
    await answer();
    await wait(300);
    expect(within(d).queryByText(/^Not extended yet/)).toBeNull();
    expect(within(d).getByText(ext['ext.unknown'])).toBeInTheDocument();
    expect(checked(d)).toEqual([90]);
    expect(within(d).queryByRole('button', { name: ext['ext.confirm'] })).toBeNull();
  });

  it("a slow check that shows this dialog's send landed says so, and leaves another tab's newer hold open", async () => {
    const { router } = await renderPage(page, { state: 'extend-funded', path: PATH, rules: apiRules() });
    const d = await dlg();
    await press(d);
    await within(d).findByText(ext['ext.unknown'], undefined, T);
    const first = body(0).expected_rental_end;
    landLate();
    api.getDelay = 1200;
    await releaseElsewhere();
    await wait(100);
    // The other tab sent from the same end this dialog's send did (the API applies at most one of the two).
    otherHold(90, first);
    await poke(router);
    await waitFor(() => expect(radio(d, 90)?.checked).toBe(true), T);
    await wait(1800);
    api.getDelay = 0;
    await waitFor(() => expect(extendedToasts()).toHaveLength(1), T);
    await wait(300);
    expect(screen.queryByRole('dialog', { name: NAME })).not.toBeNull();
    expect(within(d).getByText(ext['ext.unknown'])).toBeInTheDocument();
    expect(extendSent).toHaveLength(1);
  });

  it("a closed dialog's check whose read has no row for the rental keeps the warning", async () => {
    const { router } = await renderPage(page, { state: 'extend-funded', path: PATH, rules: apiRules() });
    const d = await dlg();
    await press(d);
    await within(d).findByText(ext['ext.unknown'], undefined, T);
    await act(async () => {
      await router.navigate({ href: '/billing?view=wallet' });
    });
    await closed();
    await releaseElsewhere();
    api.noRow = true;
    const unknown = toasts.shown.find((x) => x.tone === 'unknown') as { action?: { onAction: () => Promise<boolean> | boolean } } | undefined;
    expect(unknown?.action).toBeDefined();
    let res: unknown = null;
    await act(async () => {
      res = await unknown!.action!.onAction();
    });
    expect(res).toBe(false);
  });
});

describe('Extend rental: what is offered', { timeout: 90_000 }, () => {
  it('opening with the month no longer offered checks nothing, and the confirm waits for a pick', async () => {
    api.status = 'hold';
    api.end = iso(-31);
    await renderPage(page, { state: 'extend-hold-funded', path: PATH, rules: apiRules() });
    const d = await dlg();
    await within(d).findByRole('radiogroup', undefined, T);
    const b = await nothingPicked(d);
    await noSendThenPick(d, b, 0);
  });

  it('the API refusing the only length offered says no length can be bought now, with the way to Support', async () => {
    api.tiers = { '30': 3500 };
    await renderPage(page, { state: 'extend-funded', path: PATH, rules: apiRules() });
    const d = await dlg();
    api.post = 'lengthGone';
    await press(d);
    await within(d).findByText(ext['ext.noneLeft'], undefined, T);
    expect(within(d).queryByRole('radiogroup')).toBeNull();
    expect(within(d).queryByText(ext['ext.whyPick'])).toBeNull();
    expect(within(d).getByRole('button', { name: /support/i })).toBeInTheDocument();
  });

  it("one advance proved by two sends from the same end is said once", async () => {
    const { router } = await renderPage(page, { state: 'extend-funded', path: PATH, rules: apiRules() });
    const d = await dlg();
    await press(d);
    await within(d).findByText(ext['ext.unknown'], undefined, T);
    const first = body(0).expected_rental_end;
    landLate();
    api.getDelay = 1200;
    await releaseElsewhere();
    await wait(100);
    otherHold(90, first);
    await poke(router);
    await waitFor(() => expect(radio(d, 90)?.checked).toBe(true), T);
    await wait(1800);
    api.getDelay = 0;
    await waitFor(() => expect(extendedToasts()).toHaveLength(1), T);
    // The other tab's send, from the same end, is freed: the same new end proves it too, and it is the same extension.
    ctl.hold = null;
    await poke(router);
    await closed();
    await wait(500);
    expect(extendedToasts()).toHaveLength(1);
    expect(extendSent).toHaveLength(1);
  });
});

describe("Extend rental: a retry only repeats the person's own send", { timeout: 90_000 }, () => {
  const choose = () => fill(ext['ext.notYetChoose'], { server: 'Swift Otter', date: day(Date.parse(api.end)) });
  async function chooseLine(d: HTMLElement) {
    await within(d).findByText(choose(), undefined, T);
    expect(within(d).queryByText(/can't be charged twice/)).toBeNull();
  }

  for (const v of ['', '&days=30']) {
    it(`a dialog that showed nothing checked${v ? ' (the address asked for the month, no longer offered)' : ''}: another tab's quarter freed unchanged checks nothing`, async () => {
      api.status = 'hold';
      api.end = iso(-31);
      const { router } = await renderPage(page, { state: 'extend-hold-funded', path: `${PATH}${v}`, rules: apiRules() });
      const d = await dlg();
      await within(d).findByRole('radiogroup', undefined, T);
      await nothingPicked(d);
      otherHold(90, api.end);
      await poke(router);
      await waitFor(() => expect(radio(d, 90)?.checked).toBe(true), T);
      ctl.hold = null;
      await poke(router);
      await chooseLine(d);
      const b = await nothingPicked(d);
      await noSendThenPick(d, b, 0);
    });
  }

  it("opened on the address's month behind another tab's held quarter, freed unchanged: nothing checked", async () => {
    otherHold(90, api.end);
    const { router } = await renderPage(page, { state: 'extend-funded', path: `${PATH}&days=30`, rules: apiRules() });
    const d = await dlg();
    await waitFor(() => expect(checked(d)).toEqual([90]), T);
    ctl.hold = null;
    await poke(router);
    await chooseLine(d);
    const b = await noneChecked(d);
    await noSendThenPick(d, b, 0);
  });

  it("opened behind another tab's held quarter, freed unchanged: nothing checked and no retry", async () => {
    otherHold(90, api.end);
    const { router } = await renderPage(page, { state: 'extend-funded', path: PATH, rules: apiRules() });
    const d = await dlg();
    await waitFor(() => expect(checked(d)).toEqual([90]), T);
    ctl.hold = null;
    await poke(router);
    await chooseLine(d);
    const b = await noneChecked(d);
    await noSendThenPick(d, b, 0);
  });

  it("this dialog's own quarter, held, opened again on an address asking for the month, freed unchanged: nothing checked", async () => {
    const { router } = await renderPage(page, { state: 'extend-funded', path: PATH, rules: apiRules() });
    let d = await dlg();
    await within(d).findByRole('radiogroup', undefined, T);
    await userEvent.click(radio(d, 90)!);
    await press(d);
    await within(d).findByText(ext['ext.unknown'], undefined, T);
    await act(async () => {
      await router.navigate({ href: '/billing?view=wallet' });
    });
    await closed();
    await act(async () => {
      await router.navigate({ href: `${PATH}&days=30` });
    });
    d = await dlg();
    await waitFor(() => expect(checked(d)).toEqual([90]), T);
    await stopTracking(d);
    await chooseLine(d);
    const b = await noneChecked(d);
    await noSendThenPick(d, b, 1);
  });

  it("opened on the address's quarter behind another tab's held quarter, freed unchanged: nothing checked and no retry", async () => {
    otherHold(90, api.end);
    const { router } = await renderPage(page, { state: 'extend-funded', path: `${PATH}&days=90`, rules: apiRules() });
    const d = await dlg();
    await waitFor(() => expect(checked(d)).toEqual([90]), T);
    ctl.hold = null;
    await poke(router);
    await chooseLine(d);
    const b = await noneChecked(d);
    await noSendThenPick(d, b, 0);
  });

  it("opened on the address's quarter, another tab's quarter held before the rental is first read, freed unchanged: nothing checked", async () => {
    api.getDelay = 1500;
    const { router } = await renderPage(page, { state: 'extend-funded', path: `${PATH}&days=90`, rules: apiRules() });
    // The dialog is drawn with its read still out (it is named once the rental is read): the hold arrives first.
    expect(screen.queryByRole('dialog', { name: NAME })).toBeNull();
    otherHold(90, api.end);
    await poke(router);
    const d = await dlg();
    await waitFor(() => expect(checked(d)).toEqual([90]), T);
    api.getDelay = 0;
    ctl.hold = null;
    await poke(router);
    await chooseLine(d);
    const b = await noneChecked(d);
    await noSendThenPick(d, b, 0);
  });

  it("the one-file Hub's link to the served Hub carries the dialog's own length, never another tab's held one", async () => {
    hub.standalone = true;
    const { router } = await renderPage(page, { state: 'extend-funded', path: PATH, rules: apiRules() });
    const d = await dlg();
    const link = () => within(d).getByRole('link', { name: pageStrings['co.standaloneOpen'] });
    await waitFor(() => expect(link().getAttribute('href')).toMatch(/days=30/), T);
    otherHold(90, api.end);
    await poke(router);
    await waitFor(() => expect(radio(d, 90)?.checked).toBe(true), T);
    expect(link().getAttribute('href')).not.toMatch(/days=/);
  });

  it("the address's length is taken once: the address drops it, and opening that address again checks the month", async () => {
    const { router, unmount } = await renderPage(page, { state: 'extend-funded', path: `${PATH}&days=90`, rules: apiRules() });
    const d = await dlg();
    await waitFor(() => expect(checked(d)).toEqual([90]), T);
    await waitFor(() => expect(router.state.location.search).not.toHaveProperty('days'), T);
    expect(router.state.location.search).toMatchObject({ view: 'wallet', extend: EXT_N12 });
    const href = router.state.location.href;
    unmount();
    resetChanges();
    await renderPage(page, { state: 'extend-funded', path: href, rules: apiRules() });
    const d2 = await dlg();
    await waitFor(() => expect(checked(d2)).toEqual([30]), T);
  });

  it('a retry line whose length the clock takes says that length is no longer offered', async () => {
    const { router, d } = await heldMonth();
    await waitFor(() => expect(radio(d, 30)?.checked).toBe(true), T);
    await toNotYet(d);
    await within(d).findByText(/can't be charged twice/, undefined, T);
    later(29);
    await poke(router);
    await within(d).findByText(fill(ext['ext.notYetPick'], { server: 'Swift Otter', date: day(Date.parse(api.end)) }), undefined, T);
    expect(within(d).queryByText(/can't be charged twice/)).toBeNull();
    const b = await nothingPicked(d);
    await noSendThenPick(d, b, 1);
  });
});
