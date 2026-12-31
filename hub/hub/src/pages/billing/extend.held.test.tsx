// Vitest: Extend rental after an answer that did not come back (fixtures.ts extendRules: n12 at $35.00 a month and
// $99.00 a quarter). A send a read proves went through ends as a done one does: one toast, the dialog closes, and no
// press, Check again or Stop tracking sends it a second time. A hold freed elsewhere claims nothing the read does not
// show. A held send reopens on the length and price it sent. A length whose new end has passed is never offered or
// sent. The charge line is a ceiling; the done toast says what the API charged. A done extension reads the servers
// list again.
import { act, fireEvent, isOff, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, commerce, queryClient, reply } from '@core';
import { holdOfLock, lockBase, pendingOf, release, resetChanges } from '@core/changes';
import type * as ToastModule from '@kit/states/Toast';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EXTEND_LOCK, extendHolds } from './extend.data';
import { EXT_N12, extendSent, landLastExtend, resetExtendFixture } from './fixtures';
import page from './page';
import lost from '@kit/states/lostAnswer.strings.en.json';
import ext from './parts/ExtendDialog.strings.en.json';
import extJa from './parts/ExtendDialog.strings.ja.json';

const T = { timeout: 20000 };
const PATH = `/billing?view=wallet&extend=${EXT_N12}`;
const fill = (s: string, v: Record<string, string>) => s.replace(/\{\{(\w+)\}\}/g, (_, k: string) => v[k] ?? '');
const NAME = fill(ext['ext.titleOf'], { server: 'Swift Otter' });

const toasts = vi.hoisted(() => ({ shown: [] as Array<{ title: string; tone?: string }> }));
vi.mock('@kit/states/Toast', async (orig) => ({
  ...(await orig<typeof ToastModule>()),
  showToast: (c: { title: string; tone?: string }) => {
    toasts.shown.push(c);
    return `t${toasts.shown.length}`;
  },
}));
const titles = () => toasts.shown.map((x) => x.title);
const extendedToasts = () => titles().filter((x) => /^Extended\./.test(x));

beforeEach(() => {
  resetChanges();
  resetExtendFixture();
  toasts.shown.length = 0;
});
afterEach(() => {
  vi.restoreAllMocks();
  resetExtendFixture();
});

const dlg = () => screen.findByRole('dialog', { name: NAME }, T);
const closed = () => waitFor(() => expect(screen.queryByRole('dialog', { name: NAME })).toBeNull(), T);
const confirm = (d: HTMLElement) => within(d).findByRole('button', { name: ext['ext.confirm'] }, T);
const enabled = (b: HTMLElement) => waitFor(() => expect(b).not.toHaveAttribute('aria-disabled', 'true'), T);
const group = (d: HTMLElement) => within(d).getByRole('radiogroup', { name: ext['ext.lengthLabel'] });
const radio = (d: HTMLElement, days: number) => within(group(d)).queryByRole('radio', { name: new RegExp(`^${days} days`) }) as HTMLInputElement | null;
const body = (i: number) => extendSent[i] as { additional_days: number; expected_rental_end: string; max_charge_cents: number };
const day = (iso: string) => new Date(Date.parse(iso)).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
const settle = () => act(async () => new Promise((r) => setTimeout(r, 300)));

async function press(d: HTMLElement) {
  const b = await confirm(d);
  await enabled(b);
  await userEvent.click(b);
}

describe('Extend rental: a lost answer and a held send', { timeout: 90_000 }, () => {
  it('a lost answer the read then proves went through: one done toast with the new end, the dialog closes, one send', async () => {
    await renderPage(page, { state: 'extend-lost', path: PATH });
    const d = await dlg();
    await press(d);
    await waitFor(() => expect(extendedToasts()).toHaveLength(1), T);
    const moved = new Date(Date.parse(body(0).expected_rental_end));
    moved.setUTCDate(moved.getUTCDate() + 30);
    expect(extendedToasts()[0]).toContain(day(moved.toISOString()));
    await closed();
    expect(extendHolds(EXT_N12)).toHaveLength(0);
    await settle();
    expect(extendSent).toHaveLength(1);
  });

  it('Stop tracking a send that went through late says it went through and never offers a second paid send', async () => {
    await renderPage(page, { state: 'extend-unknown', path: PATH });
    const d = await dlg();
    await press(d);
    await within(d).findByText(ext['ext.unknown'], undefined, T);
    await waitFor(() => expect(extendHolds(EXT_N12)).toHaveLength(1), T);
    // The lost send lands after the read that followed it.
    landLastExtend();
    await userEvent.click(within(d).getByRole('button', { name: lost.more }));
    await userEvent.click(await screen.findByRole('menuitem', { name: /Stop tracking/ }));
    const warn = await screen.findByRole('alertdialog', undefined, T);
    await userEvent.click(within(warn).getByRole('button', { name: /Stop tracking it/ }));
    await waitFor(() => expect(extendedToasts()).toHaveLength(1), T);
    await closed();
    await settle();
    expect(extendSent).toHaveLength(1);
  });

  it('a hold freed elsewhere with the end unchanged: the dialog says it is not extended yet and toasts nothing', async () => {
    await renderPage(page, { state: 'extend-unknown', path: PATH });
    const d = await dlg();
    await press(d);
    await within(d).findByText(ext['ext.unknown'], undefined, T);
    const sentEnd = body(0).expected_rental_end;
    // Another tab frees the hold (its own warned Stop tracking).
    const c = pendingOf(lockBase(EXTEND_LOCK))[0]!;
    await act(async () => {
      await release(c.scope, c.digest, holdOfLock(c.scope, c.digest)!, { warned: true });
    });
    await waitFor(() => expect(extendHolds(EXT_N12)).toHaveLength(0), T);
    // Check again, where it is still offered, reads the same rental.
    const again = within(d).queryByRole('button', { name: /Check again/ });
    if (again) await userEvent.click(again);
    await within(d).findByText(fill(ext['ext.notYet'], { server: 'Swift Otter', date: day(sentEnd) }), undefined, T);
    await settle();
    expect(extendedToasts()).toHaveLength(0);
    expect(screen.getByRole('dialog', { name: NAME })).toBeInTheDocument();
    expect(extendSent).toHaveLength(1);
  });

  it('a held quarter, the dialog closed and opened again: it shows 90 days at $99.00 beside the unknown outcome', async () => {
    const { router } = await renderPage(page, {
      state: 'extend-funded',
      path: PATH,
      rules: [
        reply(commerce.commerceRoutes.extendRoute, (req) => {
          extendSent.push(req.body);
          return answers.pending5xx();
        }),
      ],
    });
    let d = await dlg();
    await within(d).findByRole('radiogroup', { name: ext['ext.lengthLabel'] }, T);
    await userEvent.click(radio(d, 90)!);
    await press(d);
    await within(d).findByText(ext['ext.unknown'], undefined, T);
    expect(body(0).additional_days).toBe(90);
    await act(async () => {
      await router.navigate({ href: '/billing?view=wallet' });
    });
    await closed();
    await act(async () => {
      await router.navigate({ href: PATH });
    });
    d = await dlg();
    await within(d).findByText(ext['ext.unknown'], undefined, T);
    await waitFor(() => expect(radio(d, 90)?.checked).toBe(true), T);
    expect(radio(d, 30)?.checked).toBe(false);
    expect(within(d).getAllByText('$99.00')).toHaveLength(1);
    expect(within(d).queryByText('$35.00')).toBeNull();
    expect(extendSent).toHaveLength(1);
  });
});

describe('Extend rental: lengths against the clock', { timeout: 90_000 }, () => {
  it('a month whose new end passes while the dialog is open is no longer offered, and the quarter is what is sent', async () => {
    await renderPage(page, { state: 'extend-hold-funded', path: PATH });
    const d = await dlg();
    await waitFor(() => expect(radio(d, 30)?.checked).toBe(true), T);
    // 29 days on: the end (2 days ago) plus a month is past; plus a quarter is still ahead.
    const real = Date.now();
    vi.spyOn(Date, 'now').mockImplementation(() => real + 29 * 86_400_000);
    await userEvent.click(radio(d, 90)!);
    await waitFor(() => expect(radio(d, 30)).toBeNull(), T);
    await press(d);
    await waitFor(() => expect(extendSent).toHaveLength(1), T);
    expect(body(0).additional_days).toBe(90);
  });

  it('a press after the month has passed, before the dialog has drawn again, sends nothing and says the length is gone', async () => {
    await renderPage(page, { state: 'extend-hold', path: PATH });
    const d = await dlg();
    await waitFor(() => expect(radio(d, 30)?.checked).toBe(true), T);
    const b = await confirm(d);
    await enabled(b);
    const real = Date.now();
    vi.spyOn(Date, 'now').mockImplementation(() => real + 29 * 86_400_000);
    fireEvent.click(b);
    await within(d).findByText(ext['ext.refused.lengthGone'], undefined, T);
    await settle();
    expect(extendSent).toHaveLength(0);
  });

  it('on hold long enough that a month from the old end has passed: only the quarter is offered, and nothing is checked', async () => {
    await renderPage(page, { state: 'extend-hold-late', path: PATH });
    const d = await dlg();
    await waitFor(() => expect(radio(d, 90)).not.toBeNull(), T);
    expect(radio(d, 30)).toBeNull();
    expect(radio(d, 90)?.checked).toBe(false);
    const b = await confirm(d);
    expect(isOff(b)).toBe(true);
    expect(b).toHaveAccessibleDescription(ext['ext.whyPick']);
    // Picked, the confirm is held back by the wallet only (the quarter is more than this balance).
    await userEvent.click(radio(d, 90)!);
    await waitFor(() => expect(b).toHaveAccessibleDescription(ext['ext.whyShort']), T);
  });
});

describe('Extend rental: the charge', { timeout: 90_000 }, () => {
  it('back from Add funds with a quarter picked, the dialog opens on the quarter', async () => {
    await renderPage(page, { state: 'extend-short', path: `${PATH}&days=90` });
    const d = await dlg();
    await waitFor(() => expect(radio(d, 90)?.checked).toBe(true), T);
    expect(within(d).getAllByText('$99.00')).toHaveLength(1);
  });

  it('while the balance is still loading the confirm waits, and nothing is sent', async () => {
    await renderPage(page, { state: 'extend-balance-loading', path: PATH });
    const d = await dlg();
    const b = await confirm(d);
    await waitFor(() => expect(isOff(b)).toBe(true), T);
    fireEvent.click(b);
    await settle();
    expect(extendSent).toHaveLength(0);
  });

  it('the total is a ceiling, and the done toast shows the lower amount the API charged', async () => {
    await renderPage(page, {
      state: 'extend-funded',
      path: PATH,
      rules: [
        reply(commerce.commerceRoutes.extendRoute, (req) => {
          extendSent.push(req.body);
          return answers.ok({
            statusCode: 200,
            data: { rental: { id: EXT_N12, rental_end: new Date(Date.now() + 31 * 86_400_000).toISOString(), status: 'active' }, transaction: { id: '7e00000000000000000000ab', amount: 30, currency: 'USD' } },
          });
        }),
      ],
    });
    const d = await dlg();
    expect(await within(d).findByText(ext['ext.chargeNow'], undefined, T)).toBeInTheDocument();
    expect(ext['ext.chargeNow']).toBe('Charged now, at most');
    expect(ext['ext.priceRule']).toMatch(/you pay the lower price\. The confirmation shows the exact amount when it arrives\.$/);
    // Japanese too: the amount comes with the payment's confirmation, not with a notice that it is finished.
    expect(extJa['ext.priceRule']).toMatch(/正確な金額は、確認が届いたときに表示されます。$/);
    await press(d);
    await waitFor(() => expect(extendedToasts()).toHaveLength(1), T);
    expect(extendedToasts()[0]).toMatch(/and \$30\.00 was charged\.$/);
    expect(body(0).max_charge_cents).toBe(3500);
  });

  it('a done extension reads the servers list again, so the server panel shows the new end', async () => {
    await renderPage(page, { state: 'extend-funded', path: PATH });
    const key = ['hub', 'test', 'test', 'test', 'src', 'computers', 'servers'];
    queryClient.setQueryData(key, []);
    const d = await dlg();
    await press(d);
    await waitFor(() => expect(extendedToasts()).toHaveLength(1), T);
    await waitFor(() => expect(queryClient.getQueryState(key)?.isInvalidated).toBe(true), T);
    queryClient.removeQueries({ queryKey: key, exact: true });
  });
});
