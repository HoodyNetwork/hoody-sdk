// Sample answers for Wallet > Codes: one code that works, one used, one ended.
import type { PlanCode, RawPlan } from '../types';

const CODE = 'NEXT-7KQ4-M9XR';
const PCT = 30;

export const CODES: PlanCode[] = [
  { code: 'HELLO-2C8D-W4TN', state: 'used', usedAt: '2026-10-14T09:12:00Z' },
  { code: CODE, state: 'usable', usedAt: null },
  { code: 'SPRING-9FJ3-K2LB', state: 'ended', usedAt: null },
];

/** The plans as an account with that code reads them: the lower price, and the normal one beside it. */
export const lowered = (plans: readonly RawPlan[]): RawPlan[] => plans.map((p) => {
  const list = p.price_cents_per_month ?? 0;
  return { ...p, price_cents_per_month: Math.round((list * (100 - PCT)) / 100), sale: { percentOff: PCT, listCentsPerMonth: list, listTerms: p.terms ?? [], code: CODE } };
});
/** An account without a code, on an API that knows codes. */
export const plain = (plans: readonly RawPlan[]): RawPlan[] => plans.map((p) => ({ ...p, sale: null }));
