import { useStrings } from '@kit';
import type { PaidWait } from '../../logic';
import strings from '../../strings.en.json';

// Keep the short footer, the reason and the actual next step together. Some paid states have
// no action in Billing.
const paid = {
  settingUp: ['create.sum.shortSettingUp', 'create.paidSettingUp', 'create.paidCheckLater'],
  busy: ['create.sum.shortBusy', 'create.paidBusy', 'create.paidCheckLater'],
  stuck: ['create.sum.shortStuck', 'create.paidStuck', 'create.sum.fixPaidStuck'],
  ended: ['create.sum.shortEnded', 'create.paidEnded', 'create.sum.fixPaidEnded'],
  held: ['create.sum.shortHeld', 'create.paidHeld', 'create.sum.fixPaidBilling'],
  pastDue: ['create.sum.shortPastDue', 'create.paidPastDue', 'create.sum.fixPaidPay'],
} as const satisfies Record<PaidWait, readonly [string, string, string]>;

type Translate = ReturnType<typeof useStrings<typeof strings>>;

export function paidReason(t: Translate, wait: PaidWait) {
  return t(paid[wait][0]);
}

// Standalone Copy and Snapshots have a plain-text Server description.
export function paidWaitWords(t: Translate, wait: PaidWait) {
  const [, why, step] = paid[wait];
  return [t(why), t(step)].join(' ');
}

export function usePaidWaitWords(wait: PaidWait | null) {
  const t = useStrings(strings);
  return wait ? paidWaitWords(t, wait) : undefined;
}

/** The reason and the next step of a paid state (the notice beside the server: PaidNotice.tsx), and whether that step
 *  is done in Billing (a payment due, a plan on hold to start again, or funds to add once the paid period is over). */
export function paidNotice(t: Translate, wait: PaidWait): { why: string; step: string; billing: boolean } {
  const [, why, step] = paid[wait];
  return { why: t(why), step: t(step), billing: wait === 'held' || wait === 'pastDue' || wait === 'ended' };
}
