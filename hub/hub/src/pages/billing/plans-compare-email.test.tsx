// Compare plans has an Email row, first under "Email and addresses": each column's email in the plan cards' own words (mailboxes and
// sending, own domains on the line under it, the cards' tip), from GET /mail/plans for the kind of purchase the column
// buys (a plan on sale = a subserver plan, Bare metal = a rented server; Free is no column). No number is the Hub's own;
// the words are the cards' helpers' (emailValue, emailTip), so the row never words a plan otherwise than its card. While the read is on its way or when it failed, each cell says "Not listed" and nothing is raised.
import { renderPage, screen, userEvent, within } from '@app/testing';
import { makeT } from '@kit/strings';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MAIL_PLANS } from './fixtures';
import { askHref } from './getserver/offers.pure';
import { comparison } from './logic';
import { MAIL_DOMAIN, emailTip, emailValue, parseMailPlans, type MailPlanLimits, type MailPlans } from './mail-plans';
import page from './page';
import { compareTable } from './plans-compare-logic';
import strings from './strings.en.json';

const fx = vi.hoisted(() => ({ mail: null as { data: unknown } | null }));
vi.mock('./data', async (orig) => {
  const o = await orig<Record<string, unknown>>();
  const real = o.useMailPlans as () => unknown;
  return { ...o, useMailPlans: () => (fx.mail ? { ...fx.mail, isPending: false, isError: false, refetch: () => undefined } : real()) };
});

beforeEach(() => {
  fx.mail = null;
});

/** The "Get a server" window's step with every detail: where this table is drawn on the web. */
const TABLE = askHref({ need: 'servers', from: null, sub: null, step: 'details', pick: null, city: null, months: null, days: null });
const table = async () => within(await screen.findByRole('dialog', {}, { timeout: 15_000 })).findByRole('table', {}, { timeout: 15_000 });
/** A cell as read: its text, or for the no-value dash the name it carries. */
const said = (c: Element) => ((c.textContent ?? '').trim() === '' && c.querySelector('[role="img"]') ? (c.querySelector('[role="img"]')?.getAttribute('aria-label') ?? '') : (c.textContent ?? ''));
const grid = (tb: HTMLElement) => [...tb.querySelectorAll('tbody tr')].map((tr) => [...tr.querySelectorAll('th, td')].map(said));
const emailRow = (tb: HTMLElement) => grid(tb).find((r) => r[0] === strings['plans.email']) ?? [];
/** Each value cell of the Email row as its lines (the kit CellLines): the mailboxes, the sending, the own domains. */
const emailLines = (tb: HTMLElement) => {
  const tr = [...tb.querySelectorAll('tbody tr')].find((r) => r.querySelector('th, td')?.textContent === strings['plans.email']);
  return [...(tr?.querySelectorAll('th, td') ?? [])].slice(1).map((c) => [...c.querySelectorAll('.lines > .line')].map((l) => l.textContent ?? ''));
};
/** A value's mailboxes and sending put back into the cards' one line (`plans.emailValue`). */
const asCardLine = ([mailboxes = '', sending = '']: string[]) => T('plans.emailValue', { mailboxes, domain: MAIL_DOMAIN, sending });
/** The own-domain email note for a count of `n` (the address form is the cards' line, not the table's). */
const domains = (n: string) => `Own domain email: up to ${n}`;
const DOMAINS_ANY = 'Own domain email: no limit';
const DOMAINS_NONE = 'Own domain email: not included';
const alertTexts = () => screen.queryAllByRole('alert').map((a) => a.textContent ?? '').sort();
const T = makeT(strings);
const SUB = MAIL_PLANS.subserver_plan as MailPlanLimits;
const RENT = MAIL_PLANS.server_rental as MailPlanLimits;
const PLUS = MAIL_PLANS.paid_plans?.plus as MailPlanLimits;
const PRO = MAIL_PLANS.paid_plans?.pro as MailPlanLimits;

describe('the Email row of Compare plans', () => {
  it('is labelled Email, as the cards name their line, the first row under its heading', async () => {
    await renderPage(page, { path: TABLE });
    const labels = grid(await table()).map((r) => r[0]);
    expect(labels.indexOf(strings['plans.cmp.group.email'])).toBeGreaterThan(0);
    expect(labels.indexOf(strings['plans.email'])).toBe(labels.indexOf(strings['plans.cmp.group.email']) + 1);
    expect(strings['plans.email']).toBe('Email');
  });

  it('the fixture answer: each plan its own email (paid_plans), Bare metal a rented server\'s, in the cards\' words', async () => {
    await renderPage(page, { path: TABLE });
    const tb = await table();
    // The fixture: Plus 5 mailboxes, 50 a day, 1 own domain; Pro 10, 250 and 3; server_rental 100, 2,000 and 50. Each
    // value is three lines: the cards' mailboxes and sending (together the cards' own line) and the own domains.
    const [plus, pro, metal] = emailLines(tb);
    expect(plus).toHaveLength(3);
    expect(plus![0]).toBe(T('plans.emailMailboxes', { count: 5, n: '5' }));
    expect(asCardLine(plus!)).toBe(emailValue(PLUS, T));
    expect(plus![1]).toBe(T('plans.emailSendsShort', { count: 50, n: '50' }));
    expect(plus![2]).toBe(domains('1'));
    expect(asCardLine(pro!)).toBe(emailValue(PRO, T));
    expect(pro![1]).toBe(T('plans.emailSendsShort', { count: 250, n: '250' }));
    expect(pro![2]).toBe(domains('3'));
    expect(metal![0]).toBe(T('plans.emailMailboxes', { count: 100, n: '100' }));
    expect(asCardLine(metal!)).toBe(emailValue(RENT, T));
    expect(metal![1]).toContain('2,000');
    expect(metal![2]).toBe(domains('50'));
  });

  it('another answer gives other words: every value is the API\'s, and a kind it does not name is a dash', async () => {
    const answer = {
      tiers: {
        paid: { max_mailboxes: 'none', custom_domains_allowed: true, max_custom_domains: 'none', sending_mode: 'reply_only', sends_per_account_per_day: 40, storage_per_mailbox_mb: 100, retention_days_max: 7, forwarding_allowed: false, send_ramp_start: null },
      },
      plans: [{ kind: 'subserver_plan', tier: 'paid' }],
    };
    const parsed = parseMailPlans(answer);
    fx.mail = { data: parsed };
    await renderPage(page, { path: TABLE });
    const tb = await table();
    const own = [strings['plans.emailMailboxesAny'], strings['plans.emailReplyOnly'], DOMAINS_ANY];
    expect(asCardLine(own)).toBe(emailValue(parsed.subserver_plan as MailPlanLimits, T));
    expect(emailLines(tb).slice(0, 2)).toEqual([own, own]);
    expect(emailRow(tb).at(-1)).toBe(strings['plans.notListed']);
  });

  it('own domains not allowed reads "not included", the cards\' word', async () => {
    fx.mail = { data: { ...MAIL_PLANS, paid_plans: undefined, subserver_plan: { ...SUB, custom_domains_allowed: false } } satisfies MailPlans };
    await renderPage(page, { path: TABLE });
    expect(emailRow(await table())[1]).toContain(DOMAINS_NONE);
  });

  it('the own-domain note says it plainly: up to the API\'s count, no limit, or not included', async () => {
    // Allowed with a count of 0 is not included as well; the count is the API's, in the kit's number format.
    fx.mail = { data: { ...MAIL_PLANS, paid_plans: undefined, subserver_plan: { ...SUB, custom_domains_allowed: true, max_custom_domains: 0 }, server_rental: { ...RENT, max_custom_domains: 1000 } } satisfies MailPlans };
    await renderPage(page, { path: TABLE });
    const [plus, pro, metal] = emailLines(await table());
    expect(plus![2]).toBe(DOMAINS_NONE);
    expect(pro![2]).toBe(DOMAINS_NONE);
    expect(metal![2]).toBe(domains('1,000'));
    // The English words, as the notes above read them.
    expect(strings['plans.cmp.emailDomainsUpTo'].replace('{{n}}', '5')).toBe(domains('5'));
    expect(strings['plans.cmp.emailDomainsAny']).toBe(DOMAINS_ANY);
    expect(strings['plans.cmp.emailDomainsNone']).toBe(DOMAINS_NONE);
  });

  it('the mailboxes are the cards\' tip trigger (sending, storage, own domains, forwarding, mail kept); no link in the table', async () => {
    await renderPage(page, { path: TABLE });
    const tb = await table();
    const [plus] = within(tb).getAllByRole('button', { name: T('plans.emailMailboxes', { count: 5, n: '5' }) });
    await userEvent.click(plus!);
    for (const r of emailTip(PLUS, T)) {
      const label = await screen.findByText(r.label, { selector: 'dt' });
      expect(label).toBeVisible();
      expect(label.nextElementSibling?.textContent).toBe(`${r.value}${r.note ?? ''}`);
    }
    expect(emailTip(PLUS, T)).toContainEqual({ label: 'Own domains', value: '1' });
    expect(within(tb).queryAllByRole('link')).toEqual([]);
  });

  for (const state of ['plans-email-pending', 'plans-email-error']) {
    it(`${state}: Not listed in words in every column, the rest of the table drawn, and nothing raised`, async () => {
      const def = await renderPage(page, { path: TABLE });
      await table();
      const baseline = alertTexts();
      def.unmount();
      await renderPage(page, { state, path: TABLE });
      const tb = await table();
      expect(emailRow(tb).slice(1)).toEqual([strings['plans.notListed'], strings['plans.notListed'], strings['plans.notListed']]);
      expect(tb.querySelectorAll('tr[data-row-id="email"] [role="img"]')).toHaveLength(0);
      // The heads hold the prices: every plan's and Bare metal's.
      expect([...tb.querySelectorAll('thead th')].slice(1).map((h) => /\$\d/.test(h.textContent ?? ''))).toEqual([true, true, true]);
      expect(alertTexts()).toEqual(baseline);
    });
  }
});

describe('the Email row (pure)', () => {
  const plan = (id: string, title: string, sort: number, cents: number, tier = 'plus') => ({
    id: `${id}-v1`, family_id: id, price_cents_per_month: cents, hold_days: 7, ai_tier: tier, sort_order: sort, max_proxy_aliases: 6, max_bot_urls: 3,
    text: { title, type_label: 'Shared server' },
    resources: { cpu_cores: 2, ram_gb: 4, disk_limit_gb: 60, network_limit_mbps: 500, max_computers: 7, ai_multiplier: 4 },
  });
  const cells = (mail: MailPlans | null, plans = [plan('fam-a', 'Alpha', 1, 1000)]) =>
    compareTable({ cmp: comparison(plans as never), bare: null, regions: {}, mail }).rows.find((r) => r.id === 'email')?.cells;

  it('a plan column holds its own plan\'s limits (paid_plans by ai_tier), Bare metal the rented server\'s', () => {
    expect(cells(MAIL_PLANS, [plan('fam-a', 'Alpha', 1, 1000, 'plus'), plan('fam-b', 'Beta', 2, 2500, 'pro')])).toEqual([
      { kind: 'email', limits: PLUS },
      { kind: 'email', limits: PRO },
      { kind: 'email', limits: MAIL_PLANS.server_rental },
    ]);
  });

  it('a plan paid_plans does not name (or an answer without paid_plans) holds the subserver plan\'s limits', () => {
    const only = { ...MAIL_PLANS, paid_plans: { pro: PRO } } satisfies MailPlans;
    expect(cells(only, [plan('fam-a', 'Alpha', 1, 1000, 'plus'), plan('fam-b', 'Beta', 2, 2500, 'pro')])).toEqual([
      { kind: 'email', limits: MAIL_PLANS.subserver_plan },
      { kind: 'email', limits: PRO },
      { kind: 'email', limits: MAIL_PLANS.server_rental },
    ]);
    expect(cells({ ...MAIL_PLANS, paid_plans: undefined }, [plan('fam-b', 'Beta', 2, 2500, 'pro')])).toEqual([
      { kind: 'email', limits: MAIL_PLANS.subserver_plan },
      { kind: 'email', limits: MAIL_PLANS.server_rental },
    ]);
  });

  it('Free is no column: a plan that costs nothing draws none, and no cell holds the free server\'s limits', () => {
    expect(cells(MAIL_PLANS, [plan('fam-z', 'Zero', 0, 0), plan('fam-a', 'Alpha', 1, 1000)])).toEqual([
      { kind: 'email', limits: MAIL_PLANS.subserver_plan },
      { kind: 'email', limits: MAIL_PLANS.server_rental },
    ]);
  });

  it('no answer (unread or failed): a dash in every column, and the row is still drawn', () => {
    expect(cells(null)).toEqual([{ kind: 'none', why: 'notListed' }, { kind: 'none', why: 'notListed' }]);
    expect(compareTable({ cmp: null, bare: null, regions: {} }).rows.map((r) => r.id)).toContain('email');
  });
});
