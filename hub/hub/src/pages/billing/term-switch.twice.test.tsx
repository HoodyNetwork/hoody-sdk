// Vitest: Change billing term ('subs-terms', n12 on yearly billing, Monthly picked) when sends overlap or the read before
// the send cannot finish. One press is one send: a second press while the first is out does nothing. A read before the
// send that waits offline (paused) ends as a failed read: nothing is sent, then or when the connection comes back.
// (The BUSY and held-wins cases went with the lock rework to the held-change design: money/deferred/.)
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { useMemo, useSyncExternalStore } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type * as Data from './data';
import page from './page';
import strings from './strings.en.json';

const N12 = 'a1b2c3d4e5f60718293a4b01';
type Answer = { outcome: 'done' | 'pending' | 'failed' | 'not_sent'; code?: string };
const ctl = vi.hoisted(() => {
  const subs = new Set<() => void>();
  const c = {
    hold: false,
    paused: false,
    held: false,
    answer: null as Answer | null,
    runs: 0,
    reads: 0,
    version: 0,
    release: null as null | (() => void),
  };
  return {
    c,
    bump() {
      c.version++;
      for (const f of subs) f();
    },
    subscribe(f: () => void) {
      subs.add(f);
      return () => subs.delete(f);
    },
  };
});
vi.mock('./data', async (orig) => {
  const real = await orig<typeof Data>();
  return {
    ...real,
    useSubs: () => {
      const q = real.useSubs();
      const version = useSyncExternalStore(ctl.subscribe, () => ctl.c.version);
      const { refetch } = q;
      return useMemo(
        () => ({
          ...q,
          // Offline: the read waits for the connection (TanStack's paused fetch).
          fetchStatus: ctl.c.paused ? ('paused' as const) : q.fetchStatus,
          // While held (or paused), the read before the send waits until the test releases it.
          refetch: (...a: Parameters<typeof refetch>) => {
            if (!ctl.c.hold && !ctl.c.paused) return refetch(...a);
            ctl.c.reads++;
            const wait = new Promise<void>((done) => {
              const before = ctl.c.release;
              ctl.c.release = () => {
                before?.();
                done();
              };
            }).then(() => refetch(...a));
            if (ctl.c.paused) queueMicrotask(() => ctl.bump());
            return wait;
          },
        }),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [q, refetch, version],
      );
    },
    useBillingTerm: () => {
      const b = real.useBillingTerm();
      const version = useSyncExternalStore(ctl.subscribe, () => ctl.c.version);
      return useMemo(
        () => ({
          ...b,
          run: (...a: Parameters<typeof b.run>) => {
            ctl.c.runs++;
            return ctl.c.answer ? Promise.resolve(ctl.c.answer as Awaited<ReturnType<typeof b.run>>) : b.run(...a);
          },
          // held: core keeps an unread term change of this subscription (another dialog's send lost its answer).
          ...(ctl.c.held ? { rowHeld: () => true, holds: async () => [{ vars: { id: N12, term_months: 1 }, hold: 'h-term' }] } : {}),
        }),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [b, version],
      );
    },
  };
});

afterEach(() => {
  Object.assign(ctl.c, { hold: false, paused: false, held: false, answer: null, runs: 0, reads: 0, release: null });
});

const radio = (dialog: HTMLElement, name: string) => within(within(dialog).getByRole('radiogroup', { name: strings['term.label'] })).getByRole('radio', { name: new RegExp(`^${name}`) }) as HTMLInputElement;

/** The dialog on n12, Monthly picked, Confirm enabled. */
async function ready() {
  const r = await renderPage(page, { state: 'subs-terms', path: `/billing?view=wallet&termSwitch=${N12}` });
  const dialog = await screen.findByRole('dialog', { name: strings['switch.title'] }, { timeout: 20000 });
  await waitFor(() => expect(radio(dialog, 'Yearly').checked).toBe(true), { timeout: 20000 });
  await userEvent.click(radio(dialog, 'Monthly'));
  const send = await within(dialog).findByRole('button', { name: strings['switch.confirm'] }, { timeout: 20000 });
  await waitFor(() => expect(send).not.toHaveAttribute('aria-disabled', 'true'), { timeout: 20000 });
  return { r, dialog, send };
}

describe('Change billing term, sends that overlap', () => {
  it('a second press while the first one\'s read is out sends nothing and says nothing; the first one sends once', async () => {
    const { dialog, send } = await ready();
    ctl.c.hold = true;
    await userEvent.click(send);
    // The first press's read is out: the dialog says it is working, and a second press reads and sends nothing.
    await waitFor(() => expect(ctl.c.reads).toBe(1));
    await userEvent.click(send);
    expect(ctl.c.reads).toBe(1);
    expect(send).toHaveAccessibleName(strings['switch.working']);
    expect(within(dialog).queryByText(strings['switch.failed'])).toBeNull();
    act(() => ctl.c.release?.());
    // The first press sends once and its answer (done) closes the dialog.
    await waitFor(() => expect(screen.queryByRole('dialog', { name: strings['switch.title'] })).toBeNull(), { timeout: 20000 });
    expect(ctl.c.runs).toBe(1);
  });

  it('another view asked for while it is sending: the dialog stays until its answer, then closes', async () => {
    const { r, send } = await ready();
    let answer = () => {};
    ctl.c.answer = new Promise((done) => { answer = () => done({ outcome: 'done' }); }) as never;
    await userEvent.click(send);
    await waitFor(() => expect(ctl.c.runs).toBe(1));
    await act(async () => { void r.router.navigate({ href: '/billing?view=documents' } as never); await new Promise((done) => setTimeout(done, 200)); });
    expect(screen.getByRole('dialog', { name: strings['switch.title'] })).toBeInTheDocument();
    await act(async () => { answer(); });
    await waitFor(() => expect(screen.queryByRole('dialog', { name: strings['switch.title'] })).toBeNull(), { timeout: 20000 });
    expect(ctl.c.runs).toBe(1);
  });

  it('left while the read before the send is out: nothing is sent, and nothing leads back', async () => {
    const { r, send } = await ready();
    ctl.c.hold = true;
    ctl.c.answer = { outcome: 'done' };
    await userEvent.click(send);
    await waitFor(() => expect(ctl.c.reads).toBe(1));
    await act(async () => { await r.router.navigate({ href: '/billing?view=documents' } as never); });
    await waitFor(() => expect(screen.queryByRole('dialog', { name: strings['switch.title'] })).toBeNull(), { timeout: 20000 });
    act(() => ctl.c.release?.());
    await act(async () => { await new Promise((done) => setTimeout(done, 400)); });
    expect(ctl.c.runs).toBe(0);
    expect(r.router.state.location.search).toMatchObject({ view: 'documents' });
  });

  it('a change that is not confirmed yet (sent in another tab) wins over this dialog\'s own "nothing was sent"', async () => {
    const { dialog, send } = await ready();
    ctl.c.paused = true;
    await userEvent.click(send);
    expect(await within(dialog).findByText(strings['subs.loadErr'])).toBeInTheDocument();
    act(() => {
      ctl.c.paused = false;
      ctl.c.held = true;
      ctl.bump();
    });
    expect(await within(dialog).findByText(strings['switch.unknownBody'])).toBeInTheDocument();
    expect(within(dialog).queryByText(strings['subs.loadErr'])).toBeNull();
    expect(within(dialog).queryByRole('button', { name: strings['switch.confirm'] })).toBeNull();
    // Settled there: the old "nothing was sent" does not come back over a change that may have gone through.
    act(() => {
      ctl.c.held = false;
      ctl.bump();
    });
    await waitFor(() => expect(within(dialog).queryByText(strings['switch.unknownBody'])).toBeNull());
    expect(within(dialog).queryByText(strings['subs.loadErr'])).toBeNull();
    expect(ctl.c.runs).toBe(0);
  });
});

describe('Change billing term, offline', () => {
  it('the read before the send waits offline: a failed read at once, nothing sent, not when the connection comes back either', async () => {
    const { dialog, send } = await ready();
    ctl.c.paused = true;
    await userEvent.click(send);
    expect(await within(dialog).findByText(strings['subs.loadErr'])).toBeInTheDocument();
    await waitFor(() => expect(within(dialog).getByRole('button', { name: strings['switch.confirm'] })).toBeInTheDocument());
    // The connection comes back: the paused read finishes, and still nothing is sent.
    act(() => {
      ctl.c.paused = false;
      ctl.bump();
      ctl.c.release?.();
    });
    await new Promise((r) => setTimeout(r, 300));
    expect(ctl.c.runs).toBe(0);
    expect(screen.getByRole('dialog', { name: strings['switch.title'] })).toBeInTheDocument();
  });
});
