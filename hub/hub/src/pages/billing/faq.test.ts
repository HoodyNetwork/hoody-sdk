// Vitest: the billing page's questions. The builder is the one list the page's Questions section and the single-answer
// links (wallet lines, AI usage, subscriptions, Add funds, upgrade) read: paying, then plans, then AI and
// data, in a fixed order, each answered from its own strings; Plans shows its own nine of them. The answers carry
// the one-line rules the decision text shares, so a change to a rule is made in both places or fails here.
import { said } from '@kit/layouts/faq.testing';
import { describe, expect, it } from 'vitest';
import { planQuestions, walletQuestions } from './logic';
import { documentQuestions, documentsFaq, pageFaq } from './faq';
import strings from './strings.en.json';

const PAY = ['planPay', 'addFunds', 'autoRenew', 'retrySafe', 'walletCredit'] as const;
const PLANS = ['planShared', 'planRun', 'planFree', 'freeServer', 'upgrade'] as const;
const TRUST = ['aiAllowance', 'planData'] as const;
const IDS = [...PAY, ...PLANS, ...TRUST] as const;
const t = (k: keyof typeof strings) => strings[k] as string;

describe('billing pageFaq', () => {
  const { items, byId } = pageFaq(t as never, true);
  const plans = planQuestions.map(id => byId[id]);

  it('lists the twelve questions in order under their three headings, each id once, each read from its own strings', () => {
    expect(items.map((i) => i.id)).toEqual([...IDS]);
    for (const [ids, key] of [[PAY, 'faq.group.pay'], [PLANS, 'faq.group.plans'], [TRUST, 'faq.group.trust']] as const) {
      for (const id of ids) expect(byId[id].group, id).toBe(strings[key]);
    }
    for (const i of items) {
      expect(i.q).toBe(strings[`faq.${i.id}.q` as keyof typeof strings]);
      expect(i.a).toBe(strings[`faq.${i.id}.a` as keyof typeof strings]);
    }
  });

  it('answers the AI allowance for shared plans on the new API; every other answer is the same there', () => {
    const shared = pageFaq(t as never);
    expect(shared.byId.aiAllowance.a).toBe(strings['faq.aiAllowance.a.shared']);
    expect(shared.byId.aiAllowance.a).not.toBe(byId.aiAllowance.a);
    expect(shared.items.filter((i) => i.id !== 'aiAllowance')).toEqual(items.filter((i) => i.id !== 'aiAllowance'));
  });

  it('byId names the same item objects the list holds', () => {
    for (const id of IDS) expect(byId[id]).toBe(items.find((i) => i.id === id));
  });

  it('Plans lists its own nine: choosing, what runs, Free, the free server, upgrading, paying, cancelling, the AI allowance, trust', () => {
    expect(plans.map((i) => i.id)).toEqual(['planShared', 'planRun', 'planFree', 'freeServer', 'upgrade', 'planPay', 'autoRenew', 'aiAllowance', 'planData']);
    for (const i of plans) expect(i).toBe(items.find((x) => x.id === i.id));
  });

  it('Wallet & usage lists every question but the two about choosing a plan', () => {
    expect([...walletQuestions]).toEqual(IDS.filter((id) => id !== 'planShared' && id !== 'planRun'));
  });

  it('Documents asks its own three before the one about paying, and none of them is on another view', () => {
    const own = documentsFaq(t as never);
    expect([...own.map((i) => i.id), 'planPay']).toEqual([...documentQuestions]);
    for (const i of own) {
      expect(items.find((x) => x.id === i.id)).toBeUndefined();
      expect(i.q).toBe(strings[`faq.${i.id}.q` as keyof typeof strings]);
      expect(i.a).toBe(strings[`faq.${i.id}.a` as keyof typeof strings]);
    }
    // The words name buttons and headings the view really has.
    expect(strings['faq.docDetails.a']).toContain(strings['doc.reissue.action']);
    expect(strings['faq.docMissing.a']).toContain(strings['doc.buy.title']);
  });

  it('every question is a question and every answer is short and plain: paragraphs of one line, or lists', () => {
    for (const i of [...items, ...documentsFaq(t as never)]) {
      expect(i.q.endsWith('?')).toBe(true);
      expect(i.a.length, i.id).toBeGreaterThan(30);
      expect(i.a.length, i.id).toBeLessThanOrEqual(350);
      expect(i.a).not.toMatch(/<|\{\{/);
      for (const block of i.a.split('\n\n')) {
        const lines = block.split('\n');
        expect(lines.length === 1 || lines.every((l) => l.startsWith('- ')), i.id).toBe(true);
      }
    }
    expect(byId.planFree.a.split('\n\n')[1]!.split('\n').every((l) => l.startsWith('- '))).toBe(true);
  });

  it('the plan answers keep the facts: Free is $0 with no card and its limits, the billing contact, who runs the hardware, what Hoody can reach', () => {
    expect(byId.planFree.a).toMatch(/One server per person/);
    expect(byId.planFree.a).toMatch(/\$0, no card/);
    expect(byId.planFree.a).toMatch(/No backups: keep your own copies/);
    expect(byId.planFree.a).toMatch(/Hoody can end it after notice and delete its storage/);
    // Only direct sending is closed (ports 25, 26, 366, 2525); a mail provider's ports are open on purpose.
    expect(byId.planFree.a).toMatch(/Port 25 is blocked on every plan/);
    expect(byId.planFree.a).toMatch(/AI use and process count are limited/);
    // No text promises days to export after closing an account: nothing in the terms or the API gives them.
    for (const text of Object.values(strings)) expect(text).not.toMatch(/\d+ days to export|\(SMTP\) is blocked/i);
    expect(byId.planPay.a).toContain('billing@hoody.com');
    expect(byId.planPay.a).toMatch(/In advance, in USD, from your wallet/);
    expect(byId.planData.a).toMatch(/Disks are always encrypted, but Hoody's platform services can reach a running host/);
    // Who runs the hardware, and that bare metal is a whole machine: the plan itself says both.
    expect(strings['plans.dedicatedTip']).toMatch(/run by Hoody/);
    expect(strings['plans.bareMetalBody']).toMatch(/A whole machine for you alone/);
    expect(byId.planShared.a).toMatch(/on a machine others also use/);
  });

  it('the answers keep the risk the decision text states: trying again may charge twice, an upgrade cannot be undone', () => {
    expect(said(byId.retrySafe.a)).toMatch(/Anything new can charge twice/);
    expect(said(byId.addFunds.a)).toMatch(/Check again never starts a second payment/);
    expect(byId.upgrade.a).toMatch(/can't be undone/);
    expect(byId.upgrade.a).toMatch(/you pay the difference/);
  });

  it('retrySafe promises no double charge for Send the same request again only: a new purchase can charge twice, and the same server is not rented twice at once (mkt.rentAgainBody)', () => {
    expect(said(byId.retrySafe.a)).toMatch(/^Not with Send the same request again\./);
    expect(said(byId.retrySafe.a)).toMatch(/Anything new can charge twice: first check Your servers, Your reservations and your balance/);
    expect(strings['mkt.rentAgainBody']).toMatch(/can't be rented twice at the same time\. If the earlier rent went through and is still running, nothing new is charged/);
    expect(byId.retrySafe.a).not.toMatch(/restart/);
  });

  it('how to cancel names the switch and its place, that paying brings the server back only for a while, and that a card is never charged', () => {
    expect(byId.autoRenew.q).toMatch(/cancel a server/);
    expect(byId.autoRenew.q).toMatch(/renewal isn't paid/);
    expect(byId.autoRenew.a).toMatch(/^Turn off \*\*Auto-renew\*\* before the renewal date, in Your servers under Wallet & usage\./);
    // A bare-metal server that renews shows the day of the wallet payment, so no "date shown" as the end.
    expect(byId.autoRenew.a).not.toMatch(/date shown/);
    expect(byId.autoRenew.a).toMatch(/A plan's computers stop one day later, and their files are out of reach\n- You can still pay for a while, unless the plan's hold is one day\n/);
    expect(byId.autoRenew.a).toMatch(/Then \*\*everything is deleted for good\*\*, snapshots too/);
    expect(byId.planPay.a).toMatch(/a renewal never charges your card/);
  });

  it('the paying question is about servers only, and no answer speaks of an AI Balance (nobody can buy one)', () => {
    expect(byId.planPay.q).toBe('How do I pay for a server?');
    for (const f of [pageFaq(t as never), pageFaq(t as never, true)]) for (const i of f.items) expect(i.a).not.toMatch(/AI Balance/);
  });

  it('the hints above the servers keep what decides about money: never the card, and what happens without auto-renew or enough balance', () => {
    for (const hint of [strings['servers.planHint'], strings['servers.renewHint']]) {
      expect(hint).toMatch(/never your card/);
      expect(hint).toMatch(/If it is off or the balance is too low, (a paid plan's server stops|the rental ends)/);
    }
    expect(strings['servers.planHint']).toMatch(/^Auto-renew is free to turn on\./);
    // A row that renews shows the day of the wallet payment, up to a day before the rental ends: no "date shown" here.
    expect(strings['servers.renewHint']).not.toMatch(/date shown/);
  });

  it('the day count of the hold is not written into the answer (it is data)', () => {
    expect(byId.autoRenew.a).not.toMatch(/\d+ days/);
  });
});
