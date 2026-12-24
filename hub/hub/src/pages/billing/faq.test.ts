// Vitest: the billing page's questions. The builder is the one list the page's Questions section and the single-answer
// links (wallet lines, AI usage, subscriptions, Add funds, upgrade) read: the eight wallet questions, then the five plan
// questions, in a fixed order, each answered from its own strings; Plans shows its own eight of them. The answers carry
// the one-line rules the decision text shares, so a change to a rule is made in both places or fails here.
import { describe, expect, it } from 'vitest';
import { planQuestions } from './logic';
import { pageFaq } from './faq';
import strings from './strings.en.json';

const IDS = ['addFunds', 'stopTracking', 'autoRenew', 'retrySafe', 'upgrade', 'freeServer', 'aiAllowance', 'walletCredit'] as const;
const PLAN_IDS = ['planShared', 'planFree', 'planRun', 'planPay', 'planData'] as const;
const t = (k: keyof typeof strings) => strings[k] as string;

describe('billing pageFaq', () => {
  const { items, byId } = pageFaq(t as never, true);
  const plans = planQuestions.map(id => byId[id]);
  const wallet = items.filter((i) => (IDS as readonly string[]).includes(i.id));
  const planOnly = items.filter((i) => (PLAN_IDS as readonly string[]).includes(i.id));

  it('lists the thirteen questions in order, each id once, each read from its own strings', () => {
    expect(items.map((i) => i.id)).toEqual([...IDS, ...PLAN_IDS]);
    for (const i of items) {
      expect(i.q).toBe(strings[`faq.${i.id}.q` as keyof typeof strings]);
      expect(i.a).toBe(strings[`faq.${i.id}.a` as keyof typeof strings]);
    }
  });

  it('uses the shared plan answers on the new API', () => {
    const shared = pageFaq(t as never).byId;
    for (const id of ['aiAllowance', 'planRun', 'planPay'] as const) {
      expect(shared[id].a).toBe(strings['faq.' + id + '.a.shared' as keyof typeof strings]);
      expect(shared[id].a).not.toBe(byId[id].a);
    }
  });

  it('byId names the same item objects the list holds', () => {
    for (const id of IDS) expect(byId[id]).toBe(items.find((i) => i.id === id));
  });

  it('Plans lists its own eight: choosing, Free, the free server, what runs, upgrading, paying, the AI allowance, trust', () => {
    expect(plans.map((i) => i.id)).toEqual(['planShared', 'planFree', 'freeServer', 'planRun', 'upgrade', 'planPay', 'aiAllowance', 'planData']);
    for (const i of plans) expect(i).toBe(items.find((x) => x.id === i.id));
  });

  it('every question is a question and every wallet answer is a short plain paragraph', () => {
    for (const i of items) expect(i.q.endsWith('?')).toBe(true);
    for (const i of wallet) {
      expect(i.a.length).toBeGreaterThan(40);
      expect(i.a.length).toBeLessThanOrEqual(600);
      expect(i.a).not.toMatch(/\n|<|\{\{/);
    }
  });

  it('every plan answer is plain text in short paragraphs and lists, with no markup and no placeholder', () => {
    expect(planOnly).toHaveLength(5);
    for (const i of planOnly) {
      expect(i.a.length).toBeGreaterThan(40);
      expect(i.a).not.toMatch(/<|\{\{/);
      for (const para of i.a.split('\n\n')) expect(para.length).toBeLessThanOrEqual(600);
    }
  });

  it('the plan answers keep the facts: Free is $0 with no card, the billing contact, who runs the hardware, disk encryption', () => {
    const at = (id: (typeof PLAN_IDS)[number]) => items.find((i) => i.id === id)!.a;
    expect(at('planFree')).toMatch(/costs \$0 with no card and no trial period/);
    expect(at('planPay')).toContain('billing@hoody.com');
    expect(at('planPay')).toMatch(/prepaid in USD/);
    expect(at('planData')).toMatch(/Hoody runs the hardware/);
    expect(at('planData')).toMatch(/Full-disk encryption \(LUKS\)/);
    expect(at('planShared')).toMatch(/Bare metal is a whole physical machine/);
    expect(at('planRun')).toMatch(/full Linux computers/);
  });

  it('the answers keep the risk the decision text states: trying again may apply a change twice, an upgrade cannot be undone', () => {
    expect(byId.stopTracking.a).toMatch(/could apply it a second time/);
    expect(byId.stopTracking.a).toMatch(/for a payment it sends nothing/);
    expect(byId.upgrade.a).toMatch(/can't be undone/);
    expect(byId.autoRenew.a).toMatch(/permanently deleted/);
  });

  it('retrySafe does not promise the same-request guarantee for a rental: renewing a rental anyway can charge twice (mkt.rentAgainBody)', () => {
    expect(byId.retrySafe.a).toMatch(/A rental is different/);
    expect(byId.retrySafe.a).toMatch(/Check again on an unconfirmed rental only reads it back/);
    expect(byId.retrySafe.a).toMatch(/two servers and two charges/);
    expect(byId.retrySafe.a).not.toMatch(/restart/);
  });

  it('retrySafe scopes the same-request guarantee to Send the same request again, and names Start a new purchase on a reservation as a second charge', () => {
    expect(byId.retrySafe.a).toMatch(/Send the same request again repeats that request, so it is never charged twice/);
    expect(byId.retrySafe.a).toMatch(/Start a new purchase on an unconfirmed reservation can charge twice too/);
    expect(byId.retrySafe.a).toMatch(/confirm both first/);
  });

  it('how to cancel names the switch and its place, that paying brings the server back only for a while, and that a card is never charged', () => {
    expect(byId.autoRenew.q).toMatch(/cancel a server/);
    expect(byId.autoRenew.q).toMatch(/renewal isn't paid/);
    expect(byId.autoRenew.a).toMatch(/^Before the renewal date, turn off Auto-renew for it in Your servers, under Wallet & usage\. What you have paid for keeps running, then it stops\./);
    // A bare-metal server that renews shows the day of the wallet payment, so no "date shown" as the end.
    expect(byId.autoRenew.a).not.toMatch(/date shown/);
    expect(byId.autoRenew.a).toMatch(/For a while after that you can still pay to bring it back; then it is permanently deleted/);
    expect(byId.autoRenew.a).toMatch(/never your card/);
  });

  it('the paying question is about servers only, and no answer speaks of an AI Balance (nobody can buy one)', () => {
    expect(byId.planPay.q).toBe('How do I pay for a server?');
    for (const f of [pageFaq(t as never), pageFaq(t as never, true)]) for (const i of f.items) expect(i.a).not.toMatch(/AI Balance/);
  });

  it('the hints above the servers keep what decides about money: never the card, and what happens without auto-renew or enough balance', () => {
    for (const hint of [strings['servers.planHint'], strings['servers.renewHint']]) {
      expect(hint).toMatch(/never your card/);
      expect(hint).toMatch(/If it is off or the balance is too low, the (server stops|rental ends)/);
    }
    expect(strings['servers.planHint']).toMatch(/^Auto-renew is free to turn on\./);
    // A row that renews shows the day of the wallet payment, up to a day before the rental ends: no "date shown" here.
    expect(strings['servers.renewHint']).not.toMatch(/date shown/);
  });

  it('the day count of the hold is not written into the answer (it is data)', () => {
    expect(byId.autoRenew.a).not.toMatch(/\d+ days/);
  });
});
