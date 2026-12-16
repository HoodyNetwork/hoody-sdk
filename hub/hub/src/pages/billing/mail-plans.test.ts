// The Email row's words and the read of GET /mail/plans (mail-plans.ts): the value is short ("3 mailboxes · 5 emails a day")
// and says what the plan may send by the API's sending mode (a day's limit of 0 is receive only; "none" is no limit);
// the tip starts with the ramp when the plan starts new accounts lower, then says storage, own domains, forwarding and how
// long mail is kept, within the kit's 200-character tip in English at the API's largest values (the other languages'
// lengths are reported); an answer of another shape is never guessed at.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { type MailPlanLimits, emailTip, emailValue, ownDomainsIncluded, paidPlanLimits, parseMailPlans } from './mail-plans';
import strings from './strings.en.json';

/** A table's strings, with its plurals picked the simple way (one / other), as the page's translate fills them. */
const translate = (table: Record<string, string>) =>
  ((k: string, v: Record<string, unknown> = {}) => {
    const s = (typeof v.count === 'number' ? table[`${k}_${v.count === 1 ? 'one' : 'other'}`] ?? table[`${k}_other`] : undefined) ?? table[k] ?? k;
    return s.replace(/\{\{(\w+)\}\}/g, (_, n: string) => String(v[n]));
  }) as Parameters<typeof emailValue>[1];
const t = translate(strings as Record<string, string>);
/** The longest text the kit's InfoTip takes (its INFO_TIP_MAX, InfoTip.tsx:40; a longer one throws while drawing, in a
 *  dev build and in the source language only, InfoTip.tsx:65). */
const TIP_MAX = 200;
// The storage, domains, forwarding and kept part of the base fixture's tip.
const STORE = 'Storage: 100 MB per mailbox. Own domains: not included. Forwarding: no. Mail kept: 30 days.';

const base: MailPlanLimits = {
  max_mailboxes: 2, custom_domains_allowed: false, max_custom_domains: 0, sending_mode: 'full', sends_per_account_per_day: 40,
  storage_per_mailbox_mb: 100, retention_days_max: 30, forwarding_allowed: false, send_ramp_start: null,
};

describe('the Email row\'s value', () => {
  it('says what the plan may send, by the API\'s sending mode', () => {
    expect(emailValue({ ...base, sending_mode: 'none' }, t)).toBe('2 mailboxes · receive only');
    expect(emailValue({ ...base, sending_mode: 'internal_only' }, t)).toBe('2 mailboxes · to Hoody addresses only');
    expect(emailValue({ ...base, sending_mode: 'reply_only' }, t)).toBe('2 mailboxes · replies only');
    expect(emailValue(base, t)).toBe('2 mailboxes · 40 emails a day');
  });

  it('never names the ramp (that is the tip\'s); "none" is no limit; numbers in the kit\'s format; one mailbox is singular', () => {
    expect(emailValue({ ...base, send_ramp_start: 10 }, t)).toBe('2 mailboxes · 40 emails a day');
    expect(emailValue({ ...base, sends_per_account_per_day: 2000 }, t)).toBe('2 mailboxes · 2,000 emails a day');
    expect(emailValue({ ...base, max_mailboxes: 'none', sends_per_account_per_day: 'none', send_ramp_start: 10 }, t)).toBe('Any number of mailboxes · no daily sending limit');
    expect(emailValue({ ...base, max_mailboxes: 1, sends_per_account_per_day: 1 }, t)).toBe('1 mailbox · 1 email a day');
  });

  it('a day\'s limit of 0 is receive only, whatever the mode says', () => {
    expect(emailValue({ ...base, sends_per_account_per_day: 0 }, t)).toBe('2 mailboxes · receive only');
    expect(emailValue({ ...base, sending_mode: 'internal_only', sends_per_account_per_day: 0, send_ramp_start: 0 }, t)).toBe('2 mailboxes · receive only');
  });
});

describe('the Email row\'s tip: the daily sending limit first', () => {
  it('starts with the ramp only when the plan sends and starts new accounts below its day\'s limit', () => {
    expect(emailTip({ ...base, send_ramp_start: 10 }, t)).toBe(`Each account can send up to 40 emails a day, starting at 10 for new accounts. ${STORE}`);
    expect(emailTip({ ...base, send_ramp_start: 40 }, t)).toBe(`Each account can send up to 40 emails a day. ${STORE}`);
    expect(emailTip(base, t)).toBe(`Each account can send up to 40 emails a day. ${STORE}`);
    expect(emailTip({ ...base, sending_mode: 'none', send_ramp_start: 10 }, t)).toBe(emailTip({ ...base, sending_mode: 'none' }, t));
    expect(emailTip({ ...base, sends_per_account_per_day: 'none', send_ramp_start: 10 }, t)).toBe(STORE);
  });

  // The longest tip the API can make: each key at the wording that reads longest within the API's own bounds for these
  // keys (sends_per_account_per_day at most 100,000, max_custom_domains at most 1,000, storage_per_mailbox_mb at most
  // 1,048,576, retention_days_max at most 36,500 or "none"), the ramp one below the day's limit.
  const worst = (tl: Parameters<typeof emailTip>[1]): number => {
    let longest = 0;
    for (const domains of [{ custom_domains_allowed: false, max_custom_domains: 0 }, { custom_domains_allowed: true, max_custom_domains: 1_000 }] as const)
      for (const retention_days_max of ['none', 36_500] as const)
        for (const storage_per_mailbox_mb of [1_048_000, 1_048_576])
          longest = Math.max(longest, emailTip({ ...base, ...domains, sending_mode: 'full', sends_per_account_per_day: 100_000, send_ramp_start: 99_999, forwarding_allowed: true, storage_per_mailbox_mb, retention_days_max }, tl).length);
    return longest;
  };

  it('in English, the language the kit enforces it for, the longest tip the API can make fits the kit\'s 200 characters', () => {
    expect(worst(t)).toBeLessThanOrEqual(TIP_MAX);
  });

  it('reports the other languages\' longest tips (the kit checks only the source language, so this never fails)', () => {
    const files = readdirSync(__dirname).filter((f) => /^strings\.[A-Za-z-]+\.json$/.test(f) && f !== 'strings.en.json');
    expect(files).toHaveLength(11);
    const lengths = Object.fromEntries(files.map((f) => [f, worst(translate(JSON.parse(readFileSync(join(__dirname, f), 'utf8')) as Record<string, string>))]));
    // console.error is the one console method the Hub's lint allows; this is a report, not a failure.
    console.error(`longest Email tip per language (the kit's limit is ${TIP_MAX}, checked in English only): ${JSON.stringify(lengths)}`);
  });
});

describe('the Email row\'s tip: the day\'s limit in each language\'s plural form', () => {
  /** A language's strings, with plurals picked by that language's own categories (as the page's translate does). */
  const translateIn = (lang: string) => {
    const table = JSON.parse(readFileSync(join(__dirname, `strings.${lang}.json`), 'utf8')) as Record<string, string>;
    const rules = new Intl.PluralRules(lang);
    return ((k: string, v: Record<string, unknown> = {}) => {
      const s = (typeof v.count === 'number' ? table[`${k}_${rules.select(v.count)}`] ?? table[`${k}_other`] : undefined) ?? table[k] ?? k;
      return s.replace(/\{\{(\w+)\}\}/g, (_, n: string) => String(v[n]));
    }) as Parameters<typeof emailTip>[1];
  };

  it('in English, a limit of 1 is singular and 5 is plural, with and without the ramp', () => {
    expect(emailTip({ ...base, sends_per_account_per_day: 1 }, t)).toBe(`Each account can send up to 1 email a day. ${STORE}`);
    expect(emailTip({ ...base, sends_per_account_per_day: 1, send_ramp_start: 0 }, t)).toBe(`Each account can send up to 1 email a day, starting at 0 for new accounts. ${STORE}`);
    expect(emailTip({ ...base, sends_per_account_per_day: 5 }, t)).toBe(`Each account can send up to 5 emails a day. ${STORE}`);
    expect(emailTip({ ...base, sends_per_account_per_day: 5, send_ramp_start: 2 }, t)).toBe(`Each account can send up to 5 emails a day, starting at 2 for new accounts. ${STORE}`);
  });

  it('in Arabic, 3 to 10 (the Free plan\'s 5) take رسائل and 11 takes رسالة, with and without the ramp', () => {
    const ar = translateIn('ar');
    expect(emailTip({ ...base, sends_per_account_per_day: 5 }, ar)).toContain('حتى 5 رسائل يوميا');
    expect(emailTip({ ...base, sends_per_account_per_day: 5, send_ramp_start: 2 }, ar)).toContain('حتى 5 رسائل يوميا');
    expect(emailTip({ ...base, sends_per_account_per_day: 1 }, ar)).toContain('حتى 1 رسالة يوميا');
    expect(emailTip({ ...base, sends_per_account_per_day: 11 }, ar)).toContain('حتى 11 رسالة يوميا');
  });

  it('in every language, both tip keys are plural families in the same categories as the mailboxes count', () => {
    const files = readdirSync(__dirname).filter((f) => /^strings\.[A-Za-z-]+\.json$/.test(f));
    expect(files).toHaveLength(12);
    for (const f of files) {
      const keys = Object.keys(JSON.parse(readFileSync(join(__dirname, f), 'utf8')) as Record<string, string>);
      const forms = (family: string) => keys.filter((k) => k.startsWith(`${family}_`)).map((k) => k.slice(family.length + 1)).sort();
      const mailboxes = forms('plans.emailMailboxes');
      expect(mailboxes.length, f).toBeGreaterThan(0);
      expect(forms('plans.emailTipRamp'), f).toEqual(mailboxes);
      expect(forms('plans.emailTipSends'), f).toEqual(mailboxes);
      expect(keys, f).not.toContain('plans.emailTipRamp');
      expect(keys, f).not.toContain('plans.emailTipSends');
    }
  });
});

describe('the Email row\'s tip', () => {
  it('says storage per mailbox, own domains, forwarding and how long mail is kept', () => {
    expect(emailTip({ ...base, sending_mode: 'none' }, t)).toBe(STORE);
    expect(emailTip({ ...base, sending_mode: 'none', storage_per_mailbox_mb: 2048, custom_domains_allowed: true, max_custom_domains: 5, forwarding_allowed: true, retention_days_max: 'none' }, t))
      .toBe('Storage: 2 GB per mailbox. Own domains: 5. Forwarding: yes. Mail kept: until you delete it.');
  });

  it('own domains: not included when not allowed or 0; "none" is no limit; "none" storage is no limit; one day is singular', () => {
    expect(emailTip({ ...base, custom_domains_allowed: false, max_custom_domains: 3 }, t)).toContain('Own domains: not included.');
    expect(emailTip({ ...base, custom_domains_allowed: true, max_custom_domains: 0 }, t)).toContain('Own domains: not included.');
    expect(emailTip({ ...base, custom_domains_allowed: true, max_custom_domains: 'none' }, t)).toContain('Own domains: no limit.');
    expect(emailTip({ ...base, storage_per_mailbox_mb: 'none' }, t)).toContain('Storage: no limit per mailbox.');
    expect(emailTip({ ...base, retention_days_max: 1 }, t)).toContain('Mail kept: 1 day.');
  });
});

describe('email on the account\'s own domains', () => {
  it('is included only when allowed with a count above 0 or no limit, the same rule as the tip\'s "not included"', () => {
    expect(ownDomainsIncluded(base)).toBe(false);
    expect(ownDomainsIncluded({ ...base, custom_domains_allowed: false, max_custom_domains: 3 })).toBe(false);
    expect(ownDomainsIncluded({ ...base, custom_domains_allowed: false, max_custom_domains: 'none' })).toBe(false);
    expect(ownDomainsIncluded({ ...base, custom_domains_allowed: true, max_custom_domains: 0 })).toBe(false);
    expect(ownDomainsIncluded({ ...base, custom_domains_allowed: true, max_custom_domains: 1 })).toBe(true);
    expect(ownDomainsIncluded({ ...base, custom_domains_allowed: true, max_custom_domains: 'none' })).toBe(true);
  });

  it('every language words the card line with the address form you@yourdomain.com as is, and the compare notes', () => {
    const files = readdirSync(__dirname).filter((f) => /^strings\.[A-Za-z-]+\.json$/.test(f));
    expect(files).toHaveLength(12);
    for (const f of files) {
      const table = JSON.parse(readFileSync(join(__dirname, f), 'utf8')) as Record<string, string>;
      expect(table['plans.emailOwnDomain'], f).toContain('you@yourdomain.com');
      expect(table['plans.cmp.emailDomainsUpTo'], f).toContain('{{n}}');
      for (const k of ['plans.cmp.emailDomainsUpTo', 'plans.cmp.emailDomainsAny', 'plans.cmp.emailDomainsNone']) {
        expect(table[k], `${f} ${k}`).toBeTruthy();
        // The table's note stays short: the address form is the cards' line.
        expect(table[k], `${f} ${k}`).not.toContain('you@yourdomain.com');
      }
      expect(table['plans.cmp.emailDomains'], f).toBeUndefined();
    }
  });
});

describe('the read of GET /mail/plans', () => {
  it('reads only an answer of the API\'s shape: a kind with a bad tier is left out, a bad answer throws', () => {
    const ok = parseMailPlans({
      tiers: { a: { ...base, max_mailboxes: 'none' }, b: { ...base, sending_mode: 'loud' } },
      plans: [{ kind: 'free_server', tier: 'a' }, { kind: 'subserver_plan', tier: 'b' }, { kind: 'odd', tier: 'a' }, { kind: 'no_server', tier: 'gone' }],
    });
    expect(Object.keys(ok)).toEqual(['free_server']);
    expect(ok.free_server?.max_mailboxes).toBe('none');
    expect(() => parseMailPlans({ tiers: {} })).toThrow();
    expect(() => parseMailPlans(null)).toThrow();
  });

  const answer = { tiers: { paid: { ...base, sends_per_account_per_day: 50 } }, plans: [{ kind: 'subserver_plan', tier: 'paid' }] };
  const plus: MailPlanLimits = { ...base, custom_domains_allowed: true, max_custom_domains: 1, sends_per_account_per_day: 50 };
  const pro: MailPlanLimits = { ...base, custom_domains_allowed: true, max_custom_domains: 3, sends_per_account_per_day: 250, send_ramp_start: 50 };

  it('reads each paid plan\'s own limits (paid_plans), of the tiers\' shape', () => {
    const got = parseMailPlans({ ...answer, paid_plans: { plus, pro } });
    expect(got.paid_plans).toEqual({ plus, pro });
    expect(got.subserver_plan?.sends_per_account_per_day).toBe(50);
  });

  it('without paid_plans, or with one of another shape, reads the rest as ever and leaves paid_plans out', () => {
    for (const paid_plans of [undefined, null, 'pro', 7, [plus, pro], {}, { plus: 'x', pro: null }, { gold: plus }]) {
      const got = parseMailPlans({ ...answer, paid_plans });
      expect(got.paid_plans, JSON.stringify(paid_plans)).toBeUndefined();
      expect(got.subserver_plan?.sends_per_account_per_day).toBe(50);
    }
  });

  it('a plan of another shape inside paid_plans is left out; the other is kept', () => {
    const got = parseMailPlans({ ...answer, paid_plans: { plus: { ...plus, sending_mode: 'loud' }, pro } });
    expect(got.paid_plans).toEqual({ pro });
  });
});

describe('a paid plan\'s email', () => {
  const sub: MailPlanLimits = { ...base, sends_per_account_per_day: 50 };
  const plus: MailPlanLimits = { ...base, sends_per_account_per_day: 50, max_custom_domains: 1 };
  const pro: MailPlanLimits = { ...base, sends_per_account_per_day: 250, max_custom_domains: 3 };

  it('is the plan\'s own limits by its ai_tier, else the subserver plan\'s', () => {
    const mail = { subserver_plan: sub, paid_plans: { plus, pro } };
    expect(paidPlanLimits(mail, 'plus')).toBe(plus);
    expect(paidPlanLimits(mail, 'pro')).toBe(pro);
    // A tier paid_plans does not name (or no tier) reads the subserver plan's.
    for (const tier of ['free', 'bare_metal', 'gold', null]) expect(paidPlanLimits(mail, tier), String(tier)).toBe(sub);
    expect(paidPlanLimits({ subserver_plan: sub, paid_plans: { pro } }, 'plus')).toBe(sub);
    expect(paidPlanLimits({ subserver_plan: sub }, 'pro')).toBe(sub);
  });

  it('is nothing without an answer, or without either limits', () => {
    expect(paidPlanLimits(null, 'plus')).toBeUndefined();
    expect(paidPlanLimits(undefined, 'pro')).toBeUndefined();
    expect(paidPlanLimits({}, 'plus')).toBeUndefined();
  });
});
