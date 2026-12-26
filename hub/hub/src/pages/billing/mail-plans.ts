// The email each plan includes, as the Plans cards say it: read from GET /mail/plans (the API's own answer; no limit is
// written here), parsed at the boundary, and put into the card's "Email" row and its tip. Each kind of purchase gets
// the plan the answer names for it (`plans`): Free = a free server, the paid cards = a subserver plan, the Bare metal
// band = a rented server, and the line under the grid = no server.
import { formatBinaryBytes, formatNumber, hubLanguage, type InfoTipProps } from '@kit';
import type { T } from './parts/Bits.pure';

/** A limit the API may answer as `"none"`: no limit. */
export type Limit = number | 'none';

/** One plan's email limits, the keys the Plans cards read. */
export interface MailPlanLimits {
  max_mailboxes: Limit;
  custom_domains_allowed: boolean;
  max_custom_domains: Limit;
  sending_mode: 'none' | 'internal_only' | 'reply_only' | 'full';
  sends_per_account_per_day: Limit;
  storage_per_mailbox_mb: Limit;
  retention_days_max: Limit;
  forwarding_allowed: boolean;
  /** Sends a day a new account starts at, growing to sends_per_account_per_day; null: no ramp. */
  send_ramp_start: number | null;
}

/** The kinds of purchase GET /mail/plans names a plan for. */
export type PurchaseKind = 'no_server' | 'free_server' | 'subserver_plan' | 'server_rental';

/** The paid plans whose email limits the answer may give one by one (a subserver plan's ai_tier). */
export type PaidPlanTier = 'plus' | 'pro';

/** What the Plans cards read of GET /mail/plans: each kind of purchase's limits, and each paid plan's own limits
 *  (`paid_plans`) when the answer gives them. A kind or plan the answer does not name is absent. */
export type MailPlans = Partial<Record<PurchaseKind, MailPlanLimits>> & { paid_plans?: Partial<Record<PaidPlanTier, MailPlanLimits>> };

const PAID: readonly PaidPlanTier[] = ['plus', 'pro'];

const KINDS: readonly PurchaseKind[] = ['no_server', 'free_server', 'subserver_plan', 'server_rental'];
const MODES: readonly MailPlanLimits['sending_mode'][] = ['none', 'internal_only', 'reply_only', 'full'];

const rec = (x: unknown): Record<string, unknown> | null => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Record<string, unknown>) : null);
const limit = (v: unknown): Limit | undefined => (v === 'none' ? 'none' : typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : undefined);

/** One tier of the answer, or null when a key the cards read is missing or of another type. */
function limitsOf(x: unknown): MailPlanLimits | null {
  const t = rec(x);
  if (!t) return null;
  const n = {
    max_mailboxes: limit(t.max_mailboxes),
    max_custom_domains: limit(t.max_custom_domains),
    sends_per_account_per_day: limit(t.sends_per_account_per_day),
    storage_per_mailbox_mb: limit(t.storage_per_mailbox_mb),
    retention_days_max: limit(t.retention_days_max),
  };
  if (Object.values(n).some((v) => v === undefined)) return null;
  if (typeof t.custom_domains_allowed !== 'boolean' || typeof t.forwarding_allowed !== 'boolean') return null;
  if (!MODES.includes(t.sending_mode as MailPlanLimits['sending_mode'])) return null;
  const ramp = t.send_ramp_start;
  if (ramp !== null && !(typeof ramp === 'number' && Number.isFinite(ramp) && ramp >= 0)) return null;
  return {
    ...(n as Record<keyof typeof n, Limit>),
    custom_domains_allowed: t.custom_domains_allowed,
    forwarding_allowed: t.forwarding_allowed,
    sending_mode: t.sending_mode as MailPlanLimits['sending_mode'],
    send_ramp_start: ramp as number | null,
  };
}

/** GET /mail/plans `data` as the cards read it; throws on an answer that is not that shape (the row then shows a dash). */
export function parseMailPlans(data: unknown): MailPlans {
  const d = rec(data);
  const tiers = rec(d?.tiers);
  if (!d || !tiers || !Array.isArray(d.plans)) throw new Error('BAD_MAIL_PLANS');
  const out: MailPlans = {};
  for (const p of d.plans) {
    const r = rec(p);
    const kind = r?.kind as PurchaseKind;
    if (!r || !KINDS.includes(kind) || typeof r.tier !== 'string' || !Object.hasOwn(tiers, r.tier)) continue;
    const l = limitsOf(tiers[r.tier]);
    if (l) out[kind] = l;
  }
  // Each paid plan's own limits: read when they are of the tiers' shape; a plan without them (or with an answer of
  // another shape) reads the subserver plan's limits instead (paidPlanLimits).
  const paid = rec(d.paid_plans);
  for (const p of PAID) {
    const l = paid ? limitsOf(paid[p]) : null;
    if (l) out.paid_plans = { ...out.paid_plans, [p]: l };
  }
  return out;
}

/** The email a paid plan's card and Compare column say: that plan's own limits (by its ai_tier) when the answer gives
 *  them, else the subserver plan's. */
export function paidPlanLimits(mail: MailPlans | null | undefined, tier: string | null): MailPlanLimits | undefined {
  const own = tier === 'plus' || tier === 'pro' ? mail?.paid_plans?.[tier] : undefined;
  return own ?? mail?.subserver_plan;
}

type Say = T;

/** Whether the plan's email may use the account's own domains (you@yourdomain.com): allowed, with a count above 0. */
export const ownDomainsIncluded = (l: MailPlanLimits): boolean => l.custom_domains_allowed && l.max_custom_domains !== 0;

/** A count in the kit's number format, with its plural count. */
const counted = (n: number) => ({ count: n, n: formatNumber(n) });

/** The shared email domain a mailbox of every plan can be on, Free and an account without a server too, as an address
 *  ends. GET /mail/plans does not name it, so it is written here. */
export const MAIL_DOMAIN = '@hoody.email';

/** An InfoTip's list of facts. */
type TipRows = Extract<InfoTipProps['text'], readonly { label: string }[]>;

/** The row's value, short enough for a narrow card on its label line: mailboxes and the domain they are on, then what
 *  the plan may send a day (the numbers from the API answer only). The ramp start is in the tip (emailTip). */
export function emailValue(l: MailPlanLimits, t: Say): string {
  const mailboxes = l.max_mailboxes === 'none' ? t('plans.emailMailboxesAny') : t('plans.emailMailboxes', counted(l.max_mailboxes));
  return t('plans.emailValue', { mailboxes, domain: MAIL_DOMAIN, sending: sendingOf(l, t) });
}

function sendingOf(l: MailPlanLimits, t: Say): string {
  const max = l.sends_per_account_per_day;
  // A day's limit of 0 sends nothing, whatever the mode says.
  if (l.sending_mode === 'none' || max === 0) return t('plans.emailReceiveOnly');
  if (l.sending_mode === 'internal_only') return t('plans.emailInternal');
  if (l.sending_mode === 'reply_only') return t('plans.emailReplyOnly');
  if (max === 'none') return t('plans.emailSendsAny');
  return t('plans.emailSendsShort', counted(max));
}

/** The row's tip, one fact a row: the address form (none for a plan with no mailbox), sending (where new accounts start
 *  lower, that as its second line), storage, own domains, forwarding, how long mail is kept. */
export function emailTip(l: MailPlanLimits, t: Say): TipRows {
  // The values stand alone in a list, so each starts with a capital; the card says the same words inside a line.
  const row = (label: string, value: string, note?: string) => ({
    label, value: value.charAt(0).toLocaleUpperCase(hubLanguage()) + value.slice(1), ...(note ? { note } : {}),
  });
  const max = l.sends_per_account_per_day;
  const ramp = l.send_ramp_start;
  const limited = l.sending_mode === 'full' && typeof max === 'number' && max > 0;
  const domains = !ownDomainsIncluded(l)
    ? t('plans.emailDomainsNone')
    : l.max_custom_domains === 'none' ? t('plans.emailNoLimit') : formatNumber(l.max_custom_domains);
  return [
    ...(l.max_mailboxes === 0 ? [] : [{ label: t('plans.emailTipAddresses'), value: `you${MAIL_DOMAIN}` }]),
    row(
      t('plans.emailTipSending'),
      limited ? t('plans.emailTipSends', counted(max)) : sendingOf(l, t),
      limited && ramp !== null && ramp < max ? t('plans.emailTipRamp', { start: formatNumber(ramp) }) : undefined,
    ),
    row(
      t('plans.emailTipStorage'),
      l.storage_per_mailbox_mb === 'none' ? t('plans.emailNoLimit') : t('plans.emailTipPerMailbox', { storage: formatBinaryBytes(l.storage_per_mailbox_mb * 1024 * 1024) }),
    ),
    row(t('plans.emailTipDomains'), domains),
    row(t('plans.emailTipForwarding'), t(l.forwarding_allowed ? 'plans.emailYes' : 'plans.emailNo')),
    row(t('plans.emailTipKept'), l.retention_days_max === 'none' ? t('plans.emailKeptAlways') : t('plans.emailKeptDays', counted(l.retention_days_max))),
  ];
}
