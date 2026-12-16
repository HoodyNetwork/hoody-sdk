// Vitest: auto-renew recovery and the turn-off dialog, at the page's data seam (core's hook faked as core behaves).
// - One row's Check again reads back that row's own holds only: with two rows unknown and a read that proves A alone,
//   A's warning clears and B's stays (the setting-wide read-back answers false while B is held).
// - The turn-off dialog is bound to the row as it is now: terms that moved while it was open are shown again and need
//   a second press; a suspension that arrives closes it; nothing is sent from stale terms.
import { useEffect, useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, isOff, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import page from './page';
import strings from './strings.en.json';

const fake = vi.hoisted(() => ({
  run: vi.fn(),
  readBackRow: vi.fn(),
  autoRenew: false,
  /** Days added to every row's paid-through date (the terms the dialog shows). */
  shift: 0,
  banned: false,
  /** The latest subscriptions read failed: the earlier rows stay cached beside the error. */
  subsFailed: false,
  bump: () => undefined as void,
  /** The rows carry no plan terms of their own: title, price and hold period come from the plan catalogue. */
  catalogueOnly: false,
  /** The latest plans read failed: the earlier catalogue stays cached beside the error. */
  plansFailed: false,
  /** Plans reads asked by the page (refetch); a read asked clears the failure. */
  plansReads: 0,
  /** The rows core holds a change of: kept outside the section, as core keeps them across a remount. */
  held: new Set<string>(),
}));

/* eslint-disable @typescript-eslint/no-explicit-any */
vi.mock('./data', async (orig) => {
  const a: Record<string, any> = await orig();
  const useTick = () => {
    const [n, setN] = useState(0);
    useEffect(() => {
      fake.bump = () => setN((x) => x + 1);
    }, []);
    return n;
  };
  return {
    ...a,
    useAutoRenew: () => {
      // Like core: each unknown answer holds its own row until that row is proved, and the hold outlives the section.
      const [, setN] = useState(0);
      const held = fake.held;
      const setHeld = (f: (h: ReadonlySet<string>) => ReadonlySet<string>) => {
        fake.held = new Set(f(fake.held));
        setN((x) => x + 1);
      };
      return {
        running: false,
        pending: held.size > 0,
        run: async (v: unknown) => {
          const r = await fake.run(v);
          if (r?.outcome === 'pending') setHeld((h) => new Set(h).add((v as { id: string }).id));
          return r;
        },
        // The setting-wide read-back: false while any row stays held.
        readBack: async () => false,
        readBackRow: async (id: string) => {
          const ok = await fake.readBackRow(id);
          if (ok) setHeld((h) => new Set([...h].filter((x) => x !== id)));
          return ok;
        },
        rowHeld: (id: string) => held.has(id),
        heldIds: [...held].sort(),
        heldAll: false,
        settle: vi.fn(),
        discard: vi.fn(),
        holds: async () => [],
        dismissHeld: async () => false,
      };
    },
    useSubs: () => {
      useTick();
      const r = a.useSubs();
      const day = 86_400_000;
      const data = r.data
        ? { ...r.data, subs: r.data.subs.map((s: any) => ({ ...s, ...(fake.catalogueOnly ? { plan: null } : {}), auto_renew: fake.autoRenew, paid_through: typeof s.paid_through === 'string' ? new Date(Date.parse(s.paid_through) + fake.shift * day).toISOString() : s.paid_through })) }
        : r.data;
      return fake.subsFailed ? { ...r, data, isError: true, error: new Error('read failed') } : { ...r, data };
    },
    usePlans: () => {
      useTick();
      const r = a.usePlans();
      const refetch = async () => {
        fake.plansReads++;
        fake.plansFailed = false;
        fake.bump();
        return r.refetch();
      };
      return fake.plansFailed ? { ...r, isError: true, error: new Error('read failed'), refetch } : { ...r, refetch };
    },
    useIdentity: () => {
      useTick();
      const r = a.useIdentity();
      return fake.banned ? { ...r, data: { banned: true } } : r;
    },
  };
});

beforeEach(() => {
  fake.run.mockReset();
  fake.readBackRow.mockReset();
  fake.autoRenew = false;
  fake.shift = 0;
  fake.banned = false;
  fake.subsFailed = false;
  fake.held = new Set();
  fake.catalogueOnly = false;
  fake.plansReads = 0;
  fake.plansFailed = false;
});

/** Renewable subscription rows in the list: every row carrying a ⋯ menu button (held/ended rows have none). */
async function actionRows() {
  const table = await screen.findByRole('table', { name: strings['subs.heading'] });
  return within(table).getAllByRole('row').filter((r) => within(r).queryByRole('button', { name: /row actions/i }) !== null);
}
async function clickRenew(row: HTMLElement, on: boolean) {
  await userEvent.click(within(row).getByRole('button', { name: /row actions/i }));
  const menu = await screen.findByRole('menu');
  const item = within(menu).getByRole('menuitem', { name: new RegExp(on ? strings['subs.renewOn'] : strings['subs.offConfirm'], 'i') });
  await userEvent.click(item);
}
async function renewDisabled(row: HTMLElement, on: boolean) {
  await userEvent.click(within(row).getByRole('button', { name: /row actions/i }));
  const menu = await screen.findByRole('menu');
  const item = within(menu).getByRole('menuitem', { name: new RegExp(on ? strings['subs.renewOn'] : strings['subs.offConfirm'], 'i') });
  const off = item.getAttribute('aria-disabled') === 'true' || isOff(item);
  await userEvent.keyboard('{Escape}');
  await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
  return off;
}
const unknownBands = () => [...document.querySelectorAll<HTMLElement>('[data-band="renew-unknown"]')];

describe("one row's Check again", () => {
  it('two rows unknown, a read that proves A alone: A clears, B stays', async () => {
    // Both sent before either answered (the lock is busy, not held, while a send is out), then both answers lost.
    const answers: Array<(r: unknown) => void> = [];
    fake.run.mockImplementation(() => new Promise((res) => answers.push(res)));
    await renderPage(page, { path: '/billing?view=wallet' });
    const [a, b] = await actionRows();
    await clickRenew(a as HTMLElement, true);
    await clickRenew(b as HTMLElement, true);
    await waitFor(() => expect(answers).toHaveLength(2));
    await act(async () => {
      for (const res of answers) res({ outcome: 'pending' });
    });
    await waitFor(() => expect(unknownBands()).toHaveLength(2));
    const ids = fake.run.mock.calls.map((c) => (c[0] as { id: string }).id);
    fake.readBackRow.mockImplementation(async (id: string) => id === ids[0]);
    await userEvent.click(within(unknownBands()[0] as HTMLElement).getByRole('button', { name: strings['buy.checkAgain'] }));
    await waitFor(() => expect(unknownBands()).toHaveLength(1));
    expect(fake.readBackRow).toHaveBeenCalledWith(ids[0]);
    expect(fake.readBackRow).not.toHaveBeenCalledWith(ids[1]);
    // A's renew action is usable again while B's change keeps B locked: a row is locked by its own holds only.
    const [a2, b2] = await actionRows();
    expect(await renewDisabled(a2 as HTMLElement, true)).toBe(false);
    expect(await renewDisabled(b2 as HTMLElement, true)).toBe(true);
  });
});

describe('a restored hold keeps its recovery beside a new unknown on another row', () => {
  it('B held from an earlier visit, then A unknown: both A and B have a Check again, and B\'s reads back B', async () => {
    fake.run.mockResolvedValue({ outcome: 'pending' });
    const { router } = await renderPage(page, { path: '/billing?view=wallet' });
    const [, b] = await actionRows();
    await clickRenew(b as HTMLElement, true);
    await waitFor(() => expect(unknownBands()).toHaveLength(1));
    const idB = (fake.run.mock.calls[0]?.[0] as { id: string }).id;
    // Leave the Wallet and come back: this visit's bands are gone, core still holds B.
    await act(async () => {
      await router.navigate({ href: '/billing?view=plans' });
    });
    await waitFor(() => expect(unknownBands()).toHaveLength(0));
    await act(async () => {
      await router.navigate({ href: '/billing?view=wallet' });
    });
    await waitFor(() => expect(unknownBands()).toHaveLength(1));
    const [a] = await actionRows();
    await clickRenew(a as HTMLElement, true);
    await waitFor(() => expect(fake.run).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(unknownBands()).toHaveLength(2));
    fake.readBackRow.mockResolvedValue(false);
    const idA = (fake.run.mock.calls[1]?.[0] as { id: string }).id;
    // The restored band comes first, above this visit's row bands.
    const restored = unknownBands()[0] as HTMLElement;
    await userEvent.click(within(restored).getByRole('button', { name: strings['buy.checkAgain'] }));
    await waitFor(() => expect(fake.readBackRow).toHaveBeenCalled());
    expect(fake.readBackRow.mock.calls.map((c) => c[0])).toContain(idB);
    expect(fake.readBackRow.mock.calls.map((c) => c[0])).not.toContain(idA);
  });
});

describe('the turn-off dialog is bound to the row as it is now', () => {
  it('terms that moved while it was open are shown again; only a second press sends', async () => {
    fake.autoRenew = true;
    fake.run.mockResolvedValue({ outcome: 'done' });
    await renderPage(page, { path: '/billing?view=wallet' });
    const [first] = await actionRows();
    await clickRenew(first as HTMLElement, false);
    const dialog = await screen.findByRole('alertdialog').catch(() => screen.findByRole('dialog'));
    const before = dialog.textContent;
    act(() => {
      fake.shift = 40;
      fake.bump();
    });
    await userEvent.click(within(dialog).getByRole('button', { name: strings['subs.offConfirm'] }));
    expect(fake.run).not.toHaveBeenCalled();
    await waitFor(() => expect(dialog.textContent).not.toBe(before));
    await userEvent.click(within(dialog).getByRole('button', { name: strings['subs.offConfirm'] }));
    await waitFor(() => expect(fake.run).toHaveBeenCalledTimes(1));
    expect(fake.run.mock.calls[0]?.[0]).toMatchObject({ auto_renew: false });
  });

  it('a hold period from the plan catalogue after a failed plans refresh: Confirm sends nothing until the plans read again', async () => {
    fake.autoRenew = true;
    fake.catalogueOnly = true;
    fake.run.mockResolvedValue({ outcome: 'done' });
    await renderPage(page, { path: '/billing?view=wallet' });
    const [first] = await actionRows();
    await clickRenew(first as HTMLElement, false);
    const dialog = await screen.findByRole('alertdialog').catch(() => screen.findByRole('dialog'));
    act(() => {
      fake.plansFailed = true;
      fake.bump();
    });
    await waitFor(() => expect(dialog.textContent).toContain(strings['subs.offUnread']));
    await userEvent.click(within(dialog).getByRole('button', { name: strings['subs.offConfirm'] }));
    expect(fake.run).not.toHaveBeenCalled();
    act(() => {
      fake.plansFailed = false;
      fake.bump();
    });
    await waitFor(() => expect(dialog.textContent).not.toContain(strings['subs.offUnread']));
    await userEvent.click(within(dialog).getByRole('button', { name: strings['subs.offConfirm'] }));
    await waitFor(() => expect(fake.run).toHaveBeenCalledTimes(1));
  });

  it('the table\'s Refresh reads the plans again after a failed plans read, so the turn-off Confirm can come back', async () => {
    fake.autoRenew = true;
    fake.catalogueOnly = true;
    fake.plansFailed = true;
    fake.run.mockResolvedValue({ outcome: 'done' });
    await renderPage(page, { path: '/billing?view=wallet' });
    const table = await screen.findByRole('table', { name: strings['subs.heading'] });
    let box: HTMLElement | null = table;
    while (box && !within(box).queryByRole('button', { name: 'Refresh' })) box = box.parentElement;
    await userEvent.click(within(box as HTMLElement).getByRole('button', { name: 'Refresh' }));
    expect(fake.plansReads).toBe(1);
    const [first] = await actionRows();
    await clickRenew(first as HTMLElement, false);
    const dialog = await screen.findByRole('alertdialog').catch(() => screen.findByRole('dialog'));
    expect(dialog.textContent).not.toContain(strings['subs.offUnread']);
    await userEvent.click(within(dialog).getByRole('button', { name: strings['subs.offConfirm'] }));
    await waitFor(() => expect(fake.run).toHaveBeenCalledTimes(1));
  });

  it('own plan terms on the row: a failed plans refresh does not block Confirm', async () => {
    fake.autoRenew = true;
    fake.plansFailed = true;
    fake.run.mockResolvedValue({ outcome: 'done' });
    await renderPage(page, { path: '/billing?view=wallet' });
    const [first] = await actionRows();
    await clickRenew(first as HTMLElement, false);
    const dialog = await screen.findByRole('alertdialog').catch(() => screen.findByRole('dialog'));
    expect(dialog.textContent).not.toContain(strings['subs.offUnread']);
    await userEvent.click(within(dialog).getByRole('button', { name: strings['subs.offConfirm'] }));
    await waitFor(() => expect(fake.run).toHaveBeenCalledTimes(1));
  });

  it('a refresh that failed while it was open (the cached rows still shown): Confirm sends nothing until a read succeeds', async () => {
    fake.autoRenew = true;
    fake.run.mockResolvedValue({ outcome: 'done' });
    await renderPage(page, { path: '/billing?view=wallet' });
    const [first] = await actionRows();
    await clickRenew(first as HTMLElement, false);
    const dialog = await screen.findByRole('alertdialog').catch(() => screen.findByRole('dialog'));
    act(() => {
      fake.subsFailed = true;
      fake.bump();
    });
    await waitFor(() => expect(dialog.textContent).toContain(strings['subs.offUnread']));
    await userEvent.click(within(dialog).getByRole('button', { name: strings['subs.offConfirm'] }));
    expect(fake.run).not.toHaveBeenCalled();
    act(() => {
      fake.subsFailed = false;
      fake.bump();
    });
    await waitFor(() => expect(dialog.textContent).not.toContain(strings['subs.offUnread']));
    await userEvent.click(within(dialog).getByRole('button', { name: strings['subs.offConfirm'] }));
    await waitFor(() => expect(fake.run).toHaveBeenCalledTimes(1));
  });

  it('a suspension that arrives closes it and sends nothing', async () => {
    fake.autoRenew = true;
    await renderPage(page, { path: '/billing?view=wallet' });
    const [first] = await actionRows();
    await clickRenew(first as HTMLElement, false);
    await screen.findByText(strings['subs.offTitle']);
    act(() => {
      fake.banned = true;
      fake.bump();
    });
    await waitFor(() => expect(screen.queryByText(strings['subs.offTitle'])).toBeNull());
    expect(fake.run).not.toHaveBeenCalled();
  });
});
