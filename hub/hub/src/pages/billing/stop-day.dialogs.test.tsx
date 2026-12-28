// Vitest: Wallet & usage on the day between an unpaid renewal and the stop of its computers (fixture 'subs-stop-soon').
// The header says the balance is low and the renewal due, turning auto-renew off names the time the computers stop (never
// "keeps running until"), a plan held for one day says it is deleted at the stop, and Change billing term says when the
// choice is charged instead of "Charged now $0.00".
// drawn: which sentence stands in the opened dialog after the press on auto-renew or Change billing term only shows on the drawn page
/* eslint-disable @typescript-eslint/no-explicit-any */
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { useMemo } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type * as Data from './data';
import page from './page';
import strings from './strings.en.json';

const N12 = 'a1b2c3d4e5f60718293a4b01';
const T = 60_000;
const WAIT = { timeout: 20_000 };
const ctl = vi.hoisted(() => ({ oneDay: false, renewOff: false }));
vi.mock('./data', async (orig) => {
  const real = await orig<typeof Data>();
  return {
    ...real,
    useSubs: () => {
      const q = real.useSubs();
      const data = useMemo(() => {
        if (!q.data || (!ctl.oneDay && !ctl.renewOff)) return q.data;
        return {
          ...q.data,
          subs: q.data.subs.map((s: any) => (s.id === N12 ? { ...s, ...(ctl.oneDay ? { delete_at: s.hold_stop_at, plan: { ...s.plan, hold_days: 1 } } : {}), ...(ctl.renewOff ? { auto_renew: false } : {}) } : s)),
        };
      }, [q.data]);
      return { ...q, data } as typeof q;
    },
  };
});
afterEach(() => {
  ctl.oneDay = false;
  ctl.renewOff = false;
});

/** The words of a string before its first {{value}}. */
const lead = (s: string) => s.split('{{')[0] as string;
const UTC = /[A-Z][a-z]{2} \d{1,2}, \d{4}, \d{2}:\d{2} UTC/;

async function offDialog() {
  await renderPage(page, { state: 'subs-stop-soon', path: '/billing?view=wallet' });
  const list = await screen.findByRole('table', { name: strings['subs.heading'] }, WAIT);
  // The unpaid row whose auto-renew is still on.
  const row = await waitFor(() => {
    const r = within(list).getAllByRole('row').find((x) => x.textContent?.includes('Swift Otter'));
    expect(r).toBeDefined();
    return r as HTMLElement;
  }, WAIT);
  await waitFor(() => expect(within(row).getByRole('switch')).toBeChecked(), WAIT);
  // The renewal is past, so what the missing money has to beat is the stop.
  expect(row).toHaveTextContent(/Add \$[\d.]+ before its computers stop\./);
  expect(row).not.toHaveTextContent('before this renewal');
  await userEvent.click(within(row).getByRole('switch'));
  return screen.findByRole('alertdialog', { name: strings['subs.offTitle'] }, WAIT);
}

describe('the day before the computers of an unpaid subscription stop', () => {
  it('turning auto-renew off: the time they stop, not a period still running', async () => {
    const d = await offDialog();
    expect(d).toHaveTextContent('has not been renewed');
    expect(d).toHaveTextContent(UTC);
    expect(d).not.toHaveTextContent('keeps running until');
    expect(d).not.toHaveTextContent(strings['subs.offHoldDay']);
  }, T);

  it('a plan held for one day: deleted when its computers stop, and no payment promised after that', async () => {
    ctl.oneDay = true;
    const d = await offDialog();
    expect(d).toHaveTextContent(strings['subs.offHoldDay']);
    expect(d).not.toHaveTextContent('Until then you can pay to resume it');
  }, T);

  it('Change billing term: when the choice is charged and "Renewal due now", no "Charged now"', async () => {
    ctl.renewOff = true;
    await renderPage(page, { state: 'subs-stop-soon', path: `/billing?view=wallet&termSwitch=${N12}` });
    const d = await screen.findByRole('dialog', { name: strings['switch.title'] }, WAIT);
    // On its yearly term: a wallet that covers one month only renews for one month. Said for a longer term alone.
    await waitFor(() => expect(d).toHaveTextContent(strings['switch.whenDueLonger']), WAIT);
    expect(d).not.toHaveTextContent(strings['switch.whenDue']);
    expect(d).not.toHaveTextContent(strings['switch.when']);
    // Auto-renew has to be on before the stop, not before a date that has passed.
    expect(d.textContent).toMatch(new RegExp(`${lead(strings['switch.autoRenewOff'])}${UTC.source}`));
    const other = within(d).getAllByRole('radio').find((r) => !(r as HTMLInputElement).checked) as HTMLElement;
    await userEvent.click(other);
    await waitFor(() => expect(d).toHaveTextContent(strings['switch.renewalDue']), WAIT);
    expect(d).not.toHaveTextContent(strings['switch.chargedNow']);
    expect(d).toHaveTextContent(strings['switch.whenDue']);
    expect(d).not.toHaveTextContent(strings['switch.whenDueLonger']);
    // Nothing is scheduled for later: the button says what it does.
    expect(within(d).queryByRole('button', { name: strings['switch.confirm'] })).toBeNull();
    expect(within(d).getByRole('button', { name: strings['switch.title'] })).toBeInTheDocument();
  }, T);
});
