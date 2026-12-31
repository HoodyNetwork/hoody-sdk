// Turning a plan's auto-renew on asks first: a server whose paid time is over is charged within a minute. So what is paid now,
// what is paid later and from where stand here before anything is sent.
import { useState } from 'react';
import { Button, ConfirmDialog, Row, useStrings, type Translate } from '@kit';
import type { PlanRow } from '../inventory';
import { cents, day, turnOnTerms } from '../logic';
import type { RawSub } from '../types';
import { say, type T } from './Bits';
import strings from './turnOn.strings.en.json';

/** The words of the question. `price` and `money`: what the person agrees to (the price and its day; what is paid now or missing). The price is the price;
 *  what the wallet lacks is a line of its own, because it counts what else is paid until then (as the row says it). */
function saysOf(t: T, w: Translate<typeof strings>, row: PlanRow, sub: RawSub, name: string, now: number, wallet: number | null, priceCents: number) {
  const { due, dates, longer, monthCents } = turnOnTerms(sub, now);
  const price = cents(priceCents), rate = row.price ? say(t, row.price) : price;
  const date = day(row.paidThrough), amount = cents(row.short), short = row.short > 0;
  // The wallet pays this one alone; null: not read. One it can't pay may still be charged for one month of a longer term.
  const covers = wallet === null ? null : wallet >= priceCents;
  const month = longer && (short || (due && covers !== true)) ? [t('switch.whenDueLonger')] : [];
  // More is missing than this one alone lacks: another payment is due too and may go out first, so none is surely paid now.
  const others = wallet !== null && row.short > Math.max(0, priceCents - wallet), sure = covers === true && !others;
  // Due, and the wallet only covers one month of a longer term: that month is paid now, and it goes on monthly.
  const one = due && covers === false && !others && monthCents !== null && wallet! >= monthCents ? cents(monthCents) : null;
  return {
    price: JSON.stringify([priceCents, rate, date]),
    money: JSON.stringify([due, covers, sure, one, row.short]),
    // Money is missing: its lines ask for it, so Add funds stands under them.
    short,
    // What to say when only the money moved; null: nothing is missing and nothing is paid now.
    note: short ? t('subs.payShort', { amount }) : due ? t('switch.whenDue') : null,
    ...(one
      ? {
          body: w('nowMonth', { name, price, month: one }),
          more: [w('keepTerm', { amount })],
          confirm: w('payNow', { price: one }),
        }
      : due
      ? {
          body: w(covers === false ? 'nowDue' : sure ? 'now' : 'nowUnread', { name, price }),
          more: [
            ...(short ? [w(covers === false ? 'nowShort' : 'othersShort', { amount })] : []),
            ...month,
            ...(covers !== true && row.stopSoon && dates ? [say(t, dates)] : [w('after', { rate })]),
          ],
          confirm: sure ? w('payNow', { price }) : w('on'),
        }
      : {
          body: date ? w('later', { name, date, rate }) : w('laterNoDate', { name, rate }),
          more: short ? [w('laterShort', { amount }), ...month] : [w('neverCard')],
          confirm: w('on'),
        }),
  };
}

export interface TurnOnDialogProps {
  t: T;
  /** The server as the list shows it now (its `short` counts the other payments), and the time; null: none is asked about. */
  row: PlanRow | null;
  sub: RawSub | undefined;
  name: string;
  now: number;
  /** What the wallet holds; null: not read. */
  wallet: number | null;
  /** The last read failed, so its terms are an older answer: read again before anything is agreed to. */
  stale: boolean;
  onClose: () => void;
  onConfirm: (row: PlanRow) => void;
  onRetry: () => Promise<unknown>;
  /** Leaves the question for Add funds. */
  onAddFunds: () => void;
}

export function TurnOnDialog({ t, row, sub, name, now, wallet, stale, onClose, onConfirm, onRetry, onAddFunds }: TurnOnDialogProps) {
  const w = useStrings(strings);
  const says = row && sub && row.priceCents !== null && !stale ? saysOf(t, w, row, sub, name, now, wallet, row.priceCents) : null;
  // What stood here when it opened. Terms that moved since are shown, and only a second press sends.
  const [agreed, setAgreed] = useState<{ id: string; price: string; money: string; moved: 'price' | 'money' | null } | null>(null);
  const [reading, setReading] = useState(false);
  if (row && says && agreed?.id !== row.id) setAgreed({ id: row.id, price: says.price, money: says.money, moved: null });
  if (!row && agreed) setAgreed(null);
  const moved = !says ? null : agreed?.price !== says.price ? 'price' : agreed.money !== says.money && says.note ? 'money' : null;
  const note = !says || !agreed?.moved ? null : agreed.moved === 'price' ? t('servers.renewPriceMoved') : says.note;
  return (
    <ConfirmDialog
      sign="clock"
      overlayId="billing-subscription-on"
      isOpen={!!row}
      onOpenChange={(open) => { if (!open) onClose(); }}
      title={t('servers.renewOnTitle')}
      body={says ? says.body : w('noPrice', { name })}
      consequences={says?.more}
      confirmLabel={says ? says.confirm : t('action.tryAgain')}
      busy={!says && reading}
      outcome={note ? { kind: 'failed', message: note } : undefined}
      onConfirm={() => {
        if (!row) return;
        if (!says) {
          setReading(true);
          void onRetry().finally(() => setReading(false));
        } else if (moved) setAgreed({ id: row.id, price: says.price, money: says.money, moved });
        else onConfirm(row);
      }}
    >
      {says?.short ? <Row><Button variant="secondary" size="sm" icon="plus" onPress={onAddFunds}>{t('addFunds')}</Button></Row> : null}
    </ConfirmDialog>
  );
}
