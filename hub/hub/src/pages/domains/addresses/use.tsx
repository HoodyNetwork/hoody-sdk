// What every place that changes an address shares: the four changes, the ones that may have gone through (each place draws
// them as HeldBands), and the last refusal, shown where the action was.
import type { HeldRow } from '@core';
import { Band, PageLinkTo, useStrings } from '@kit';
import { useCallback, useState } from 'react';
import { links as billingLinks } from '../../billing/links';
import type { WriteResult } from '../data';
import { readAgain, useAddresses, useWrite, type CancelVars, type CreateVars, type Ident, type RemoveVars, type UpdateVars, type Write } from './data';
import strings from './strings.en.json';
import { refusalText, type T } from './words';

export interface HeldEntry {
  readonly key: string;
  /** The address it is about; null: a create. */
  readonly address: string | null;
  readonly text: string;
  readonly check: () => Promise<boolean>;
  readonly stop: () => unknown;
  /** Being read again, or a create being sent again: nothing can be done with it until that answers. */
  readonly checking: boolean;
}

const identOf = (h: HeldRow): Ident | null => (h.identity && typeof h.identity === 'object' ? (h.identity as Ident) : null);
const hostOf = (i: Ident): string => (i.op === 'add' ? `${i.l}.${i.d}` : i.h);

function entries(t: T, writes: readonly Pick<Write<never>, 'held' | 'check' | 'stop' | 'checking' | 'running'>[]): HeldEntry[] {
  return writes.flatMap((w) => w.held.flatMap((row) => {
    const i = identOf(row);
    if (!i) return [];
    return [{ key: row.hold, address: i.op === 'add' ? null : i.a, text: t(`held.${i.op}`, { host: hostOf(i) }), check: () => w.check(row), stop: () => w.stop(row), checking: w.checking || (i.op === 'add' && w.running) }];
  }));
}

export function useAddressChanges() {
  const t = useStrings(strings);
  const create = useWrite<CreateVars>('create');
  const update = useWrite<UpdateVars>('update');
  const cancelMove = useWrite<CancelVars>('cancelMove');
  const remove = useWrite<RemoveVars>('remove');
  const held = entries(t, [create, update, cancelMove, remove]);
  // A held change is proved by the account's whole list: it is read while one waits, wherever this shows.
  useAddresses(null, held.length > 0);
  return { create, update, cancelMove, remove, held, heldOn: (id: string) => held.some((h) => h.address === id), running: update.running || cancelMove.running || remove.running };
}
export type AddressChanges = ReturnType<typeof useAddressChanges>;

/** A change's answer, kept where the action was until dismissed or replaced. */
export interface Refused { readonly title: string; readonly r: WriteResult }
export function useRefused() {
  const [shown, setShown] = useState<Refused | null>(null);
  const clear = useCallback(() => setShown(null), []);
  /** True only when it was done. May have gone through: false, and its held band says so. */
  const settle = useCallback((title: string, r: WriteResult): boolean => {
    if (r.outcome === 'done') {
      setShown(null);
      return true;
    }
    if (!r.cancelled && (r.outcome === 'failed' || (r.outcome === 'not_sent' && r.code !== undefined))) {
      setShown({ title, r });
      // A refusal knows more than what is shown: the numbers, or that the address is gone.
      if (r.outcome === 'failed') readAgain();
    }
    return false;
  }, []);
  return { shown, clear, settle };
}
export type Refusals = ReturnType<typeof useRefused>;

const PLAN_REFUSALS: ReadonlySet<string> = new Set(['ADDRESS_LIMIT_REACHED', 'ADDRESS_PLAN_REQUIRED']);
export function RefusedBand({ refused, onDismiss }: { refused: Refused | null; onDismiss: () => void }) {
  const t = useStrings(strings);
  if (!refused) return null;
  return (
    <Band
      tone="warn"
      icon="warn"
      error={refused.r}
      onDismiss={onDismiss}
      actions={refused.r.code && PLAN_REFUSALS.has(refused.r.code) ? <PageLinkTo href={billingLinks.plans}>{t('limit.plans')}</PageLinkTo> : undefined}
    >
      {refusalText(t, refused.r) ?? refused.title}
    </Band>
  );
}
