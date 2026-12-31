// The sample world's money, in this tab: what was renewed or upgraded stays so until the page is loaded anew.
// Samples only (fixtures.ts here and on the Computers page read it, so that every page says the same after a payment).
// As the API does it: on the first unpaid day a server takes no payment by hand; turning auto-renew on renews it by itself,
// for one month from the end of its paid time. An upgrade costs the difference for the rest of the paid time and keeps its end.
import { hostEnv } from '@core';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const WALLET = 4250;
/** The dates stand still while the page is open: a window that reads its server again must find the same one. */
const OPENED = Date.now();

/** Bright Lynx's and Calm Falcon's subscriptions. */
export const LYNX_SUB = 'a1b2c3d4e5f60718293a4b02';
export const FALCON_SUB = 'a1b2c3d4e5f60718293a4b21';
export const FALCON_DAYS = 21;
/** 21 of 30 days of the $15.00 between Plus and Pro. */
export const UPGRADE_CENTS = 1050;
const RENEWAL_CENTS = 1000;

const start = () => ({ renewed: false, upgraded: false, nextTerm: {} as Record<string, number | null>, autoRenew: { [LYNX_SUB]: false, [FALCON_SUB]: true } as Record<string, boolean> });
let kept = start();

/** Bright Lynx's dates: paid until six hours ago; its computers stop a day after that and it is deleted after seven days (the
 *  plan's hold), both null once it is renewed. */
export function lynxDates(now = OPENED): { paid: string; stops: string | null; deleted: string | null } {
  const ended = now - 6 * HOUR;
  if (!kept.renewed) return { paid: new Date(ended).toISOString(), stops: new Date(ended + DAY).toISOString(), deleted: new Date(ended + 7 * DAY).toISOString() };
  const next = new Date(ended);
  next.setUTCMonth(next.getUTCMonth() + 1);
  return { paid: next.toISOString(), stops: null, deleted: null };
}
export const autoRenews = (sub: string): boolean => kept.autoRenew[sub] ?? false;
export const falconUpgraded = (): boolean => kept.upgraded;
export const falconPaidUntil = (): string => new Date(OPENED + FALCON_DAYS * DAY).toISOString();
/** What the wallet holds now, in cents. */
export const walletCents = (): number => WALLET - (kept.renewed ? RENEWAL_CENTS : 0) - (kept.upgraded ? UPGRADE_CENTS : 0);

/** The payment window that is open now upgrades Calm Falcon: its own address says it (a terminal has none). */
export function upgrading(hash: string = hostEnv().pageRoute ?? ''): boolean {
  const q = new URLSearchParams(hash.split('?')[1] ?? '');
  return q.get('checkout') === 'upgrade' && q.get('sub') === FALCON_SUB;
}
export function upgraded(): void {
  kept.upgraded = true;
}

/** Auto-renew was turned on or off for one server. true: it is one of these two. */
export function setAutoRenew(sub: unknown, on: unknown): boolean {
  if (typeof sub !== 'string' || typeof on !== 'boolean' || !(sub in kept.autoRenew)) return false;
  kept.autoRenew[sub] = on;
  // The wallet does not cover a longer term, so the API renews it for one month and the change of term is over.
  if (sub === LYNX_SUB && on && !kept.renewed) { kept.renewed = true; kept.nextTerm[sub] = null; }
  return true;
}

/** The billing term from the next renewal on, in months; null: both stay monthly. Naming the running term takes a change back. */
export const nextTerm = (sub: string): number | null => kept.nextTerm[sub] ?? null;
export function setNextTerm(sub: unknown, months: unknown): boolean {
  if (typeof sub !== 'string' || typeof months !== 'number' || !(sub in kept.autoRenew)) return false;
  kept.nextTerm[sub] = months === 1 ? null : months;
  return true;
}

export function resetWorldMoney(): void {
  kept = start();
}
