// Vitest: the Referrals page's questions. The builder is the one list the page's "Questions"
// section, the not-eligible line, the Join confirm and the Withdraw explainer read: twelve questions in a fixed order (they
// include who may withdraw and how Creator is counted), each answered from its own strings, each short enough to stay a
// quick answer. The share is never a number here: the level card and the Join confirm show the API's rate_percent.
import { said } from '@kit/layouts/faq.testing';
import { describe, expect, it } from 'vitest';
import { pageFaq } from './faq';
import strings from './strings.en.json';

const EARN = ['rate', 'window', 'notCounted', 'eligible', 'creator', 'privacy'] as const;
const CREDIT = ['hold', 'spend', 'withdraw', 'expires'] as const;
const LINK = ['ownCode', 'whoCounts'] as const;
const IDS = [...EARN, ...CREDIT, ...LINK] as const;
const t = (k: keyof typeof strings) => strings[k] as string;

describe('referrals pageFaq', () => {
  const { items, byId } = pageFaq(t as never);

  it('lists the twelve questions in order under their three headings, each id once, each read from its own strings', () => {
    expect(items.map((i) => i.id)).toEqual([...IDS]);
    for (const id of EARN) expect(byId[id].group, id).toBe(strings['faq.group.earn']);
    for (const id of CREDIT) expect(byId[id].group, id).toBe(strings['faq.group.credit']);
    for (const id of LINK) expect(byId[id].group, id).toBe(strings['faq.group.link']);
    for (const i of items) {
      expect(i.id).toMatch(/^[a-z][a-zA-Z0-9]*$/);
      expect(i.q).toBe(strings[`faq.${i.id}.q` as keyof typeof strings]);
      expect(i.a).toBe(strings[`faq.${i.id}.a` as keyof typeof strings]);
    }
  });

  it('byId names the same item objects the list holds', () => {
    for (const id of IDS) expect(byId[id]).toBe(items.find((i) => i.id === id));
  });

  it('every question is a short question and every answer short and plain (paragraphs of one line, or lists) with no number for the share', () => {
    for (const i of items) {
      expect(i.q.endsWith('?')).toBe(true);
      expect(i.q.length).toBeLessThanOrEqual(80);
      expect(i.a.length, i.id).toBeGreaterThan(30);
      expect(i.a.length, i.id).toBeLessThanOrEqual(330);
      expect(i.a).not.toMatch(/<|\{\{|%/);
      for (const block of i.a.split('\n\n')) {
        const lines = block.split('\n');
        expect(lines.length === 1 || lines.every((l) => l.startsWith('- ')), i.id).toBe(true);
      }
    }
  });

  it('the answers keep every limit the program sets, and the not-eligible rule', () => {
    const say = (id: (typeof IDS)[number]) => said(byId[id].a);
    expect(say('rate')).toBe('A share of what each person you invite pays for servers by card or crypto, without tax and after refunds. Renewals count too.');
    expect(say('window')).toMatch(/12 months/);
    expect(say('window')).toMatch(/within 90 days of signing up/);
    expect(say('window')).toMatch(/Bare metal: three calendar months from their first bare-metal start/);
    expect(say('window')).toMatch(/Prepaid: only the part inside that time/);
    expect(say('hold')).toMatch(/^60 days after the purchase activates, from the start of the next day \(UTC\)/);
    expect(say('hold')).toMatch(/What you owe is taken from it first/);
    expect(say('notCounted')).toBe("Only servers count. These don't: Setup fees Hoody AI and domains Any part paid with promotional, bonus or Referral credit");
    expect(say('withdraw')).toBe('Only Creators can ask for it: write to Hoody support.');
    expect(byId.creator.a).toContain("A person counts if that credit was active before the month began and wasn't fully taken back.");
    // The level is fixed when the month's first qualifying purchase is processed, not at its start: Where you stand says it
    expect(strings['stand.note']).toContain("This month's level can still change until its first qualifying purchase is processed.");
    expect(say('privacy')).toBe('No. You see totals only, never who signed up.');
    expect(byId.creator.a).not.toMatch(/at the start of that month/);
    expect(say('eligible')).toBe("Any delivered server purchase, if part of what you paid by card or crypto was not refunded. Credits and promotions don't count.");
  });
});
