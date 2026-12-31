// What every Domains screen shares: the view switch between the lists, the words for each status the API sends,
// the refusal sentences, the "not available yet" rule for a value the API has not got, and the band of a write that
// may have gone through (Check again only reads; Stop tracking is warned).
import { hostEnv, useCan, type HeldRow } from '@core';
import { Band, Button, HeldBand, PageLinkTo, StatusPill, byLocale, formatDate, useGo, useStrings, type PageViews, type Tone } from '@kit';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { links as accountLinks } from '../../account/links';
import { links as supportLinks } from '../../support/links';
import { useAddressesShown } from '../addresses/limits';
import addressStrings from '../addresses/strings.en.json';
import { useBuyable } from '../buying';
import { unprovableHold, type Write, type WriteResult } from '../data';
import { cents, confirmingAt, daysUntil, pillOf, renewJumps, stillConfirming, type CheckStatus, type Domain, type DomainStatus, type VerificationStatus } from '../logic';
import strings from '../strings.en.json';

export type T = ReturnType<typeof useStrings<typeof strings>>;

/** An acceptance of the registration agreement belongs to one owner and one agreement. Another owner, or a read that names
 *  another address (or none any more), takes it back, for good: the first one chosen again is asked again. A read again
 *  that names the same address changes nothing.
 *  `owner`: who is shown, down to the revision or the typed details (null: nobody yet). `url`: null: the read names no
 *  agreement; undefined: not read yet. `settled`: the last read of it is in and did not fail; until then the box can't be
 *  ticked. `kept`: a send is held with what it was sent with, so nothing is taken back meanwhile. */
export function useAcceptance({ owner, url, settled, kept = false }: { owner: string | null; url: string | null | undefined; settled: boolean; kept?: boolean }) {
  const [given, setGiven] = useState<{ owner: string; url: string | null } | null>(null);
  const gone = given !== null && !kept && (given.owner !== owner || (url !== undefined && given.url !== url));
  if (gone) setGiven(null);
  const can = settled && owner !== null && url !== undefined;
  return { agreed: given !== null && !gone, can, accept: (on: boolean) => setGiven(on && can ? { owner, url } : null) };
}

/** For a button that goes away with what it was about (Check again, once the answer is in): its ref. When it goes while it
 *  has the focus, `to` places the focus on; a person who has moved on keeps theirs. Web only: a terminal moves the focus
 *  itself. */
export function useFocusHandOff(to: () => void): (el: HTMLButtonElement | null) => void {
  const button = useRef<HTMLButtonElement | null>(null);
  const had = useRef(false);
  const ref = useCallback((el: HTMLButtonElement | null) => {
    // Taken off (null) just before the button leaves the page, so it still has the focus here; a ref only set anew
    // gives the button back at once.
    had.current = el === null && button.current !== null && hostEnv().browserPage === true && document.activeElement === button.current;
    button.current = el;
  }, []);
  // After every render, before the page is drawn: nothing else takes the focus in between.
  useLayoutEffect(() => {
    if (!had.current) return;
    had.current = false;
    to();
  });
  return ref;
}

/** The longest delay a timer takes (a longer one fires at once). */
export const MAX_TIMER_MS = 2_147_483_647;
/**
 * Whether a registration or renewal placed at `since`, still `open`, has gone past CONFIRMING_AFTER_MS (`stillConfirming`).
 * No clock ticks: while it is open and short of that time, one timer wakes the screen when the time comes (and calls
 * `onWake`, which reads the record again, as nothing else may be polling it by then); past it, or once it is no longer
 * open, no timer is left. The wait is held to the longest a timer can take (a clock far behind waits in steps, never in a
 * loop), a timer that fires before the time only sets the next one, and a time that passed between the render and the
 * timer being set wakes the screen at once. A time the screen saw ahead is owed exactly one `onWake` once it is crossed,
 * whichever render first shows it crossed (the timer's own, or any other render that came first and cleared the timer),
 * and never again for that time while the record stays open (a clock moved back and forward again included).
 */
export function useStillConfirming(since: string | null | undefined, open: boolean, onWake?: () => void): boolean {
  const [woke, setWoke] = useState(0);
  const wake = useRef(onWake);
  useEffect(() => {
    wake.current = onWake;
  });
  // The time this screen saw ahead and still owes its one refresh (null: none owed), and the time whose refresh was
  // delivered (kept until the record closes or its time changes, so a clock moved back never delivers it twice).
  const owed = useRef<number | null>(null);
  const delivered = useRef<number | null>(null);
  const at = open ? confirmingAt(since) : null;
  const late = open && stillConfirming(since, Date.now());
  useEffect(() => {
    if (at === null) {
      owed.current = null;
      delivered.current = null;
      return undefined;
    }
    if (delivered.current !== at) delivered.current = null;
    if (late) {
      // Crossed: the refresh owed for this time, once (none for a record already past it when first shown).
      if (owed.current === at) {
        owed.current = null;
        delivered.current = at;
        wake.current?.();
      }
      return undefined;
    }
    if (delivered.current !== at) owed.current = at;
    // Already due (the time passed since the render): wake at once.
    const left = Math.max(0, at - Date.now());
    // The timer only renders again: a render that shows the time crossed pays the refresh (above); one still short of it
    // (a step of a long wait, a timer a moment early) sets the next timer (`woke` changed).
    const timer = setTimeout(() => setWoke((n) => n + 1), Math.min(left, MAX_TIMER_MS));
    return () => clearTimeout(timer);
  }, [at, late, woke]);
  return late;
}

/** The price of every year after the first, next to a first-year price: said louder when it is at least twice the first
 *  year's (a cheap first year that renews dear is never a surprise). */
export function ThenPrice({ first, renew }: { first: number | null | undefined; renew: number | null | undefined }) {
  const t = useStrings(strings);
  const p = cents(renew);
  if (!p) return <>{t('notYet')}</>;
  return renewJumps(first, renew) ? <StatusPill plain icon="warn" tone="warn" tip={t('price.renewJumpTip')}>{p}</StatusPill> : <>{p}</>;
}

/** The lists of the page, as one view switch: Free addresses only while the API has them. */
export type View = 'list' | 'addresses' | 'find' | 'prices' | 'contacts';
const VIEW_PATH: Readonly<Record<View, string>> = { list: '/domains', addresses: '/domains/addresses', find: '/domains/new', prices: '/domains/tlds', contacts: '/domains/contacts' };
export function useViews(value: View): PageViews<View> {
  const buyable = useBuyable();
  const t = useStrings(strings);
  const a = useStrings(addressStrings);
  const go = useGo();
  const { shown: addresses } = useAddressesShown();
  const items: PageViews<View>['items'] = [
    { id: 'list', label: t('view.list') },
    ...(addresses ? [{ id: 'addresses' as const, label: a('title') }] : []),
    ...(['find', 'prices', 'contacts'] as const).map((id) => ({ id, label: t(id === 'find' && buyable ? 'buy.domain' : `view.${id}`) })),
  ];
  return { label: t('views'), value, items, onChange: (id) => go(VIEW_PATH[id]) };
}

/** Domains are the account's own: a session on an access key does not reach them. */
export const useIsAccount = (): boolean => useCan('account');

export const DOMAIN_TONE: Readonly<Record<DomainStatus | 'other', Tone>> = {
  pending: 'info', active: 'ok', expired: 'warn', redemption: 'danger', pending_delete: 'danger', deleted: 'neutral', failed: 'danger', transferred_out: 'neutral', other: 'neutral',
};
export const CHECK_TONE: Readonly<Record<CheckStatus | 'other', Tone>> = {
  available: 'ok', taken: 'neutral', premium: 'neutral', unsupported_tld: 'neutral', invalid: 'warn', review_required: 'info', temporarily_unavailable: 'warn', unchecked: 'neutral', other: 'neutral',
};
export const VERIFY_TONE: Readonly<Record<VerificationStatus | 'other', Tone>> = {
  unverified: 'warn', pending: 'warn', verifying: 'info', verified: 'ok', suspended: 'danger', manual_review: 'info', not_required: 'neutral', not_reported: 'neutral', other: 'neutral',
};

/** A value the API has not got yet reads "Not available yet", never a guess. */
export const orNotYet = (t: T, v: string | null | undefined): string => (v === null || v === undefined || v === '' ? t('notYet') : v);
/** A day the API stamped (added to the account), as the other domain days are said: the UTC day, the same everywhere. */
export const dateOrNotYet = (t: T, iso: string | null | undefined): string => (iso ? formatDay(iso) : t('notYet'));
const dayFmt = byLocale((l) => new Intl.DateTimeFormat(l, { dateStyle: 'medium', timeZone: 'UTC' }));
/** A registry calendar day (an expiry, a renewal date): the day as the registry keeps it (UTC), the same everywhere, never
 *  the day before west of UTC. */
export function formatDay(iso: string): string {
  const at = new Date(iso);
  return Number.isNaN(at.getTime()) ? formatDate(iso) : dayFmt().format(at);
}
export const yesNo = (t: T, v: boolean | null | undefined): string => (v === null || v === undefined ? t('notYet') : t(v ? 'yes' : 'no'));
export const onOff = (t: T, v: boolean | null | undefined): string => (v === null || v === undefined ? t('notYet') : t(v ? 'on' : 'off'));

/** The refusal codes this page has its own sentence for (refusal.<CODE>). */
const REFUSALS = new Set([
  'DOMAIN_NOT_FOUND', 'DOMAINS_TEMPORARILY_UNAVAILABLE', 'DOMAIN_NAME_INVALID', 'DOMAIN_TLD_NOT_SUPPORTED', 'DOMAIN_TERM_TOO_SHORT', 'DOMAIN_RENEW_TOO_LONG',
  'DOMAIN_NAME_REVIEW_REQUIRED', 'REGISTRATION_MODE_UNAVAILABLE', 'DOMAIN_LIMIT_REACHED', 'DOMAIN_OPERATION_IN_PROGRESS', 'DOMAIN_NOT_RENEWABLE',
  'DNS_RECORD_TYPE_UNSUPPORTED', 'DNS_RECORD_INVALID', 'DNS_TTL_NOT_SUPPORTED', 'DNS_MX_TTL_FIXED', 'DNS_RECORD_MANAGED', 'DNS_RECORD_CONFLICT', 'DNS_RECORD_LIMIT_REACHED',
  'DNS_ZONE_INACTIVE', 'DOMAIN_HOLD_ACTIVE', 'PRECONDITION_FAILED', 'PRECONDITION_REQUIRED', 'DNS_RECORD_NOT_FOUND', 'DOMAIN_POINT_CONFLICT', 'DOMAIN_APEX_REDIRECT_UNAVAILABLE', 'PORT_REQUIRED',
  'DOMAIN_CONTACT_INVALID', 'DOMAIN_CONTACT_NOT_FOUND', 'RATE_LIMIT_EXCEEDED', 'IDEMPOTENCY_KEY_REUSED',
  // Buying and renewing, before any charge.
  'INSUFFICIENT_BALANCE', 'CHARGE_EXCEEDS_MAX', 'CHARGE_CONFIRMATION_REQUIRED', 'IDEMPOTENCY_INTENT_MISMATCH', 'ACCOUNT_DELETION_IN_PROGRESS', 'DOMAIN_NOT_AVAILABLE',
  'DOMAIN_PREMIUM_UNSUPPORTED', 'DOMAIN_PAYMENT_DISPUTE_OPEN', 'DOMAIN_CONTACT_REQUIRED', 'REGISTRATION_AGREEMENT_REQUIRED', 'DOMAIN_EXPIRY_CHANGED', 'DOMAIN_ORDER_NOT_FOUND',
  // The owner, the owner email, moving away.
  'DOMAIN_TRANSFER_PROHIBITED', 'REGISTRANT_CHANGE_UNAVAILABLE', 'VERIFICATION_NOT_REQUIRED', 'CURRENT_PASSWORD_INCORRECT', 'DOMAIN_TWO_FACTOR_REQUIRED',
  // A change this domain does not offer (its lock kept by Hoody, its code got on request, no WHOIS privacy).
  'DOMAIN_ACTION_NOT_OFFERED',
  // An account whose domain purchases are blocked: no new purchase, no auto-renew turned on (support can help).
  'DOMAIN_PURCHASES_BLOCKED',
  // Core's own refusals before a send (an earlier change of the same thing may have gone through).
  'READ_BACK_FIRST', 'HELD_BY_OTHER', 'BUSY',
]);

/** The API's precondition answers, by STATUS or by code: 412/428 carry PRECONDITION_FAILED / PRECONDITION_REQUIRED (an
 *  older API sent the status text only, "Precondition Failed"). */
export const changedElsewhere = (r: { outcome: string; status?: number; code?: string }): boolean =>
  r.outcome === 'failed' && (r.status === 412 || r.status === 428 || r.code === 'PRECONDITION_FAILED' || r.code === 'PRECONDITION_REQUIRED');

/** The words of a domain's state pill (the list sizes its column by them). An active domain that is paused reads
 *  "Paused" (never "Active, paused"); other states keep their word ("Expired, paused"). */
export function domainPillWords(t: T, d: Pick<Domain, 'status' | 'holds'>): string {
  const p = pillOf(d);
  if (p.key === 'paused') return d.status === 'active' ? t('pause.paused') : t('list.paused', { state: t(`status.${d.status}`) });
  if (p.key === 'restricted') return t('list.restricted', { state: t(`status.${d.status}`) });
  return t(`status.${d.status}`);
}

/** The domain's state in one pill, the same in the list and the header: a pause wins over the state. */
export function DomainPill({ d }: { d: Pick<Domain, 'status' | 'holds'> }) {
  const t = useStrings(strings);
  const p = pillOf(d);
  const tone = p.key === 'status' ? DOMAIN_TONE[d.status] : 'warn';
  // On the web 'accent' draws the Hub's "!" (needs you), as the list and the menu do.
  return <StatusPill plain tone={tone === 'warn' && hostEnv().browserPage === true ? 'accent' : tone} dot>{domainPillWords(t, d)}</StatusPill>;
}

/** The page's sentence for a refusal, or null (the kit's words then). */
export function refusalText(t: T, code: string | undefined | null): string | null {
  return code && REFUSALS.has(code) ? t(`refusal.${code}` as never) : null;
}

/** A write the API refused, kept to show where the action was: what was tried (its title) and the answer. */
export interface Refused {
  readonly title: string;
  readonly r: WriteResult;
  /** The page's own sentence for this refusal, when its code's shared one does not fit (said instead of it). */
  readonly text?: string;
  /** Where to go from it. */
  readonly go?: { readonly label: string; readonly onPress: () => void };
}

/** The last refusal of a screen or a form, shown in place by RefusalBand until dismissed or replaced. */
export function useRefusal() {
  const [shown, setShown] = useState<Refused | null>(null);
  const clear = useCallback(() => setShown(null), []);
  /**
   * What a write answered, shown in place (never a toast: each result has a place on screen). Done: true. Refused: kept
   * for the band. May have gone through: false, and the held band shows it with Check again (only reads). Cancelled by
   * the person (the second-factor prompt closed): false, and nothing is said. Not sent because an earlier change of the
   * same thing may have gone through (core's READ_BACK_FIRST, HELD_BY_OTHER, BUSY): kept for the band, which says so.
   */
  const settle = useCallback((title: string, r: WriteResult): boolean => {
    if (r.outcome === 'done') {
      setShown(null);
      return true;
    }
    if ((r.outcome === 'failed' && !r.cancelled) || (r.outcome === 'not_sent' && r.code !== undefined && !r.cancelled)) setShown({ title, r });
    return false;
  }, []);
  return { shown, settle, clear, show: setShown };
}

/** A refusal in place: the page's sentence for its code (else what was tried), with the kit's Details. */
/** Refusals only support can lift: their band leads there. */
const ASKS_SUPPORT: ReadonlySet<string> = new Set(['DOMAIN_PURCHASES_BLOCKED']);
export function RefusalBand({ refused, onDismiss }: { refused: Refused | null; onDismiss: () => void }) {
  const t = useStrings(strings);
  if (!refused) return null;
  // A wait the API named (Retry-After): said in minutes, as its own sentence after the refusal's.
  const wait = typeof refused.r.retryAfter === 'number' && refused.r.retryAfter > 0 ? Math.max(1, Math.ceil(refused.r.retryAfter / 60)) : null;
  const said = refused.text ?? refusalText(t, refused.r.code) ?? refused.title;
  // Refusals whose own sentence already says "try again": with a wait, one sentence says when instead.
  const code = refused.text === undefined ? refused.r.code : undefined;
  const waitKey = code === 'RATE_LIMIT_EXCEEDED' ? 'refusal.RATE_LIMIT_EXCEEDED_wait' : code === 'DOMAIN_OPERATION_IN_PROGRESS' ? 'refusal.DOMAIN_OPERATION_IN_PROGRESS_wait' : null;
  return (
    <Band
      tone="warn"
      icon="warn"
      error={refused.r}
      onDismiss={onDismiss}
      actions={refused.go ? <Button literal variant="secondary" size="sm" onPress={refused.go.onPress}>{refused.go.label}</Button> : code && ASKS_SUPPORT.has(code) ? <PageLinkTo href={supportLinks.newTicket}>{t('contactSupport')}</PageLinkTo>
        // Asks for a password or two-step sign-in, whichever words say it: both are set in Account.
        : refused.r.code === 'DOMAIN_TWO_FACTOR_REQUIRED' ? <PageLinkTo href={accountLinks.account}>{t('refusal.openAccount')}</PageLinkTo> : undefined}
    >
      {wait === null ? said : waitKey ? t(waitKey, { count: wait }) : t('refusal.withWait', { text: said, count: wait })}
    </Band>
  );
}

/** The held sends of a write that belong to one thing (a domain, a contact): its identity names it. */
export function heldFor(write: Write<never>, match?: (identity: unknown) => boolean): readonly HeldRow[] {
  return match ? write.held.filter((h) => match(h.identity)) : write.held;
}
/** A held send's identity names this domain (the DNS and point writes key their locks by it). */
export const ofDomain = (name: string) => (identity: unknown): boolean => (identity as { d?: unknown } | null)?.d === name;

/** One held send, as a band in a notices slot shows it. */
export interface HeldEntry {
  readonly key: string;
  readonly text: string;
  /** No read can prove it: the band offers only the warned Stop tracking. */
  readonly only: boolean;
  /** Check again: true only when the read proved this send went through (its hold is freed). */
  readonly check: () => Promise<boolean>;
  readonly stop: () => unknown;
  readonly checking: boolean;
}
/** Every held send of these writes (each write's own, oldest first), for the bands a notices slot draws itself: a slot reads
 *  its bands only when they are written in it (`Array.from(entries).map((h) => <HeldBand …/>)`), never through a wrapper.
 *  A group's `text` is one sentence for every send, or made from each send's identity (a record change names its record). */
export function heldEntries(groups: readonly { readonly write: Write<never>; readonly text: string | ((identity: unknown) => string); readonly match?: (identity: unknown) => boolean; readonly unprovable?: string }[]): HeldEntry[] {
  return groups.flatMap((g) =>
    heldFor(g.write, g.match).map((row) => {
      const only = unprovableHold(row.identity);
      const text = typeof g.text === 'function' ? g.text(row.identity) : g.text;
      return { key: row.hold, text: only && g.unprovable ? g.unprovable : text, only, check: () => g.write.check(row), stop: () => g.write.stop(row), checking: g.write.checking };
    }),
  );
}

/** The bands of a write's sends whose answer never came (every one, oldest first): Check again reads only; Stop tracking
 *  is warned. With `match`, only the sends of that one thing. A send no read can prove (a new contact; a re-point a read
 *  cannot tell apart) offers only the warned Stop tracking, and its sentence says why (`unprovable`). */
export function HeldWrites({ write, text, match, unprovable, dismissBody }: { write: Write<never>; text: string; match?: (identity: unknown) => boolean; unprovable?: string; dismissBody?: string }) {
  const rows = heldFor(write, match);
  return (
    <>
      {rows.map((row) => (
        <HeldBand
          key={row.hold}
          text={unprovable && unprovableHold(row.identity) ? unprovable : text}
          readOnly={false}
          onCheck={() => write.check(row)}
          onDismiss={() => write.stop(row)}
          overlayId="domains-contact-held-stop"
          inFlight={write.checking}
          dismissOnly={unprovableHold(row.identity)}
          dismissBody={dismissBody}
          attempt={row.hold}
        />
      ))}
    </>
  );
}

/** The owner-email band: one band, also when the email check is what pauses the domain. A deadline under a day away, one
 *  passed and one not known each have their own sentence (never "0 days left"). */
export function verifyBand(t: T, d: Domain, now = Date.now()): string | null {
  const v = d.verification;
  // Only an active domain: an expired one, or one in redemption or about to be deleted, is stopped for that reason (its
  // own band), and confirming the email would not start it again.
  if (d.status !== 'active' || v === null) return null;
  const email = v.emailMasked;
  if (v.status === 'suspended') return email ? t('verify.band.suspended', { email }) : t('verify.band.suspendedNoEmail');
  if (v.status !== 'pending' && v.status !== 'unverified') return null;
  const at = v.deadlineAt ? Date.parse(v.deadlineAt) : Number.NaN;
  if (!v.deadlineAt || !Number.isFinite(at)) return email ? t('verify.band.pendingUndated', { email }) : t('verify.band.pendingUndatedNoEmail');
  if (at <= now) return email ? t('verify.band.overdue', { email }) : t('verify.band.overdueNoEmail');
  const vars = { date: formatDay(v.deadlineAt), count: daysUntil(v.deadlineAt, now) ?? 0 };
  if (vars.count === 0) return email ? t('verify.band.pendingToday', { ...vars, email }) : t('verify.band.pendingTodayNoEmail', vars);
  return email ? t('verify.band.pending', { ...vars, email }) : t('verify.band.pendingNoEmail', vars);
}
