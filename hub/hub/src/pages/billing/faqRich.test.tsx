// The full answers of Servers: which figures they say, and what they say without figures.
import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { FaqRich } from '@kit';
import type { RawPlan } from './types';
import english from './faqRich.strings.en.json';

const at = vi.hoisted(() => ({ plans: [] as unknown[], isError: false, cards: [] as unknown[], here: { pathname: '/billing', searchStr: '' } }));
vi.mock('@kit', async (real) => ({ ...(await real<typeof import('@kit')>()), useLiveLocation: () => () => at.here }));
vi.mock('./data', async (real) => ({ ...(await real<typeof import('./data')>()), usePlans: () => ({ data: at.plans, isError: at.isError }) }));
vi.mock('./lineup/offers.data', () => ({ useOffers: () => ({ cards: at.cards, shared: [], machines: [] }) }));
const { rich } = await import('./faqRich');

const plan = (name: string, cents: number, more: Partial<RawPlan> = {}): RawPlan =>
  ({ id: `p-${name}`, family_id: `f-${name}`, text: { title: name }, price_cents_per_month: cents, hold_days: 7, resources: {}, ...more }) as unknown as RawPlan;
const read = (use: () => FaqRich): FaqRich => renderHook(() => use()).result.current;

beforeEach(() => {
  at.plans = [];
  at.isError = false;
  at.cards = [];
  at.here = { pathname: '/billing', searchStr: '' };
});

describe('what an upgrade costs', () => {
  it('says the normal prices, never those of a discount code', () => {
    const sale = (list: number) => ({ code: 'HALF', listCentsPerMonth: list, listTerms: [] }) as unknown as RawPlan['sale'];
    at.plans = [plan('Plus', 500, { sale: sale(1000) }), plan('Pro', 1250, { sale: sale(2500) })];
    const { text } = read(rich.upgrade);
    expect(text).toContain('Plus costs **$10**, Pro **$25** a month');
    expect(text).toContain("can't be undone");
  });

  it('names no price while the plans are unread, unreadable or not two', () => {
    expect(read(rich.upgrade).text).toBe(english['up.text']);
    at.plans = [plan('Plus', 1000), plan('Pro', 2500), plan('Max', 5000)];
    expect(read(rich.upgrade).text).toBe(english['up.text']);
    at.plans = at.plans.slice(0, 2);
    at.isError = true;
    expect(read(rich.upgrade).text).toBe(english['up.text']);
  });
});

it.each(['wallet', 'documents', 'plans'])('Add funds opens over the view it is read on: %s', (view) => {
  at.here = { pathname: '/billing', searchStr: `?view=${view}` };
  const url = new URL(read(rich.planPay).act!.href as string, 'http://hub');
  expect(url.searchParams.get('view')).toBe(view);
  expect(url.searchParams.get('sheet')).toBe('funds');
  expect(url.searchParams.get('from')).toBe(`/billing?view=${view}`);
});

it('the AI allowance names a multiple from 2 on, and no table without one', () => {
  at.cards = [{ title: 'Plus', mult: 1 }, { title: 'Pro', mult: 5 }];
  expect(read(rich.aiAllowance).table!.head).toEqual(['Server', 'Free', 'Pro', 'Bare metal']);
  at.cards = [{ title: 'Plus', mult: null }];
  expect(read(rich.aiAllowance).table).toBeUndefined();
});

it('the days a plan is held are said only where both plans have the same', () => {
  at.cards = [{ title: 'Plus', holdDays: 7 }, { title: 'Pro', holdDays: 7 }];
  expect(read(rich.autoRenew).text).toContain('Plus and Pro bought today are held for **7\u00a0days**');
  at.cards = [{ title: 'Plus', holdDays: 7 }, { title: 'Pro', holdDays: 14 }];
  expect(read(rich.autoRenew).text).toBe(english['renew.text']);
});

it('the warnings stand in the full answers too', () => {
  expect(english['free.text']).toMatch(/No backups/);
  expect(english['free.text']).toMatch(/end it after notice and delete its storage/);
  expect(english['pay.text']).toMatch(/never charges your card/);
  expect(english['pay.text']).toContain('billing@hoody.com');
  for (const key of ['up.text', 'up.priced'] as const) expect(english[key]).toMatch(/can't be undone/);
  for (const key of ['renew.text', 'renew.days'] as const) expect(english[key]).toMatch(/deleted for good\*\*, snapshots too/);
});
