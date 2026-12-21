import { ReceiptHead } from '../concept/ReceiptHead';
// The Checkout drawer: the one place money leaves the wallet for a plan, a payment, an upgrade, a rental or a
// reservation. It is the only drawer that locks while a charge is in flight (x, Esc and the scrim do nothing), and
// an outcome that is unknown is "it may already have gone through": Check again only reads, and the kept request is
// sent again only through the separate, confirmed "Send the same request again" (never a new key). Review, consent
// and the shortfall step are all here; the state machine is
// checkout-logic.ts, the quotes and the send are hub-core's.
import { useFreePlanStatus, commerceRules, isStandalone, listingRules, servedHubUrl, useCore } from '@core';
import {
  Button,
  Checkbox,
  ChoiceCards,
  type ChoiceCard,
  ConfirmDialog,
  Disclosure,
  Drawer,
  DrawerCancel,
  EmptyState,
  ErrorDetails,
  ErrorState,
  Facts,
  FaqLink,
  Icon,
  IdChip,
  Ledger,
  type LedgerRow,
  Link,
  LinkButton,
  Notice,
  OutcomeBanner,
  PanelHint,
  ReasonButton,
  Row,
  RowNote,
  Select,
  Skeleton,
  Stack,
  StatusLine,
  TextButton,
  flagged,
  formatDate,
  formatDateTime,
  useFieldLock,
  useGo,
  usePathname,
  useSearch,
  useStringParts,
  useStrings,
} from '@kit';
import type { ShowReceipt } from './Receipt';
import { type MutableRefObject, type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import {
  type CheckoutTarget,
  checkHeldAttempt,
  heldMissing,
  checkHeldPurchase,
  type HeldResult,
  heldAttemptShown,
  heldMarketShown,
  type ResendShown,
  resendHeldAttempt,
  resendHeldPurchase,
  hasHeldPurchase,
  markResume,
  purchaseChanged,
  useBalance,
  useCheckout,
  useListing,
  usePlanRegions,
  resumeRegion,
  forgetResumeRegion,
  resumeTerm,
  forgetResumeTerm,
  usePlans,
  useServerKinds,
  useSubs,
  useUnknownCheckouts,
  useUsage,
} from '../data';
import { type CheckoutKind, type CheckoutQuote, type CheckoutState, type QuoteLine, canClose, confirmFooter, failedNext, planInSubtitle, shortfall } from '../checkout-logic';
import type { CheckoutRenew, Listing, ReserveNewShown } from '../data';
import { type SpecRow, cents, heldRef, pickHeld, refusedHere, subByWholeId, subHandleShared, subHandleShort, subPlaceName, freeName, hostLabel, planByHandle, planCard, planRows, subHandle, termName, upgradeAi, upgradeCandidates, validPlan } from '../logic';
import { type PaidPlace, type PaidRegion, placeName } from '../plans-regions';
import { carriedReturn, links, returnPath, viewOf } from '../links';
import { usePlace } from '../pagelinks';
import type { RawPlan, RawSub, Word } from '../types';
import { pageFaq } from '../faq';
import { Band, Money, type T, say } from './Bits';
import { fundsSubtitle } from './Bits.pure';
import { useFunds } from './Funds';
import { Resend, ResendHint, RetryIn } from './Resend';
import { ReserveNew } from './ReserveNew';
import { legalUrl } from './legal';
import { LOC_RADIO_MAX } from './locationPicker';
import { TermField } from './TermField';
import { MoneyHandoff, moneyInWebHub } from './moneyHandoff';
import strings from '../strings.en.json';
import { RaidValue } from '../servers/parts/Raid';
import { StorageTotal } from '../servers/parts/StorageTotal';
import serverStrings from '../servers/strings.en.json';
import s from './parts.module.css';

const KINDS = new Set<string>(['buy', 'pay', 'upgrade', 'rent', 'reserve']);
/** The steps a suspended rent or reserve does not show: each could lead to a send, and nothing has gone through. An
 *  unknown or not-found outcome keeps its body (it may already have gone through, and Check again only reads) without
 *  its send controls; a done one keeps its done line. */
const SUSPENDED_STOPS = new Set<string>(['quoting', 'quote_error', 'review', 'failed']);
const isKind = (v: string | undefined): v is CheckoutKind => !!v && KINDS.has(v);

/** Mounts the drawer when the URL asks for one (?checkout=buy|pay|upgrade|rent|reserve). */
export function CheckoutDrawer({ t, banned, onReceipt }: { t: T; banned: boolean; onReceipt?: ShowReceipt }) {
  const q = useSearch();
  const go = useGo();
  const kind = q.checkout;
  if (!isKind(kind)) return null;
  // Back to the link's own page, else to the view the drawer opened over (the link's view; none is Plans).
  const from = returnPath(q.from) ?? (q.view ? links.view(viewOf(q.view, '')) : links.billing);
  const close = () => go(from, { replace: true });
  return (
    <Resolver
      onReceipt={onReceipt}
      key={`${kind}:${q.plan ?? ''}:${q.exact === 'true' ? 'exact' : ''}:${q.sub ?? ''}:${q.item ?? ''}:${q.days ?? ''}:${q.held ?? ''}`}
      t={t}
      kind={kind}
      plan={q.plan ?? null}
      exact={q.exact === 'true'}
      sub={q.sub ?? null}
      item={q.item ?? null}
      days={Number(q.days) || null}
      check={q.check === 'true'}
      term={Number(q.term) || null}
      heldRef={q.held || null}
      banned={banned}
      onClose={close}
    />
  );
}

interface ResolverProps {
  onReceipt?: ShowReceipt;
  t: T;
  kind: CheckoutKind;
  plan: string | null;
  /** `plan` is a version id: that version or none, never an entry of a family of that name (a Plans column's link). */
  exact: boolean;
  sub: string | null;
  item: string | null;
  days: number | null;
  check: boolean;
  /** Buy a plan: the billing term (months) the link asks for; used while the plan sells it, else its first term. */
  term: number | null;
  /** A kept request's fingerprint (heldRef), from a kept-request band: the drawer is about that request only. */
  heldRef: string | null;
  banned: boolean;
  onClose: () => void;
}

const TITLE_KEY = {
  buy: 'co.title.buy',
  pay: 'co.title.pay',
  upgrade: 'co.title.upgrade',
  rent: 'co.title.rent',
  reserve: 'co.title.reserve',
} as const;

/** What one step of the drawer shows. One Drawer renders every step, so moving between steps never swaps drawers. */
interface Frame {
  title: string;
  subtitle?: ReactNode;
  body: ReactNode;
  /** A free-form footer (the outcome steps). */
  footer?: ReactNode;
  /** The kit Drawer's structured footer (the review steps): the reason line on its own row on a phone. */
  foot?: StructuredFoot;
  phase?: string;
  locked?: boolean;
  /** What the review's top says after a send that changed nothing (kit Drawer `topNote`). */
  topNote?: string | null;
  onOpenChange?: (open: boolean) => void;
  onBack?: () => void;
  backLabel?: string;
}

/**
 * Finds what is being bought (a plan that is gone or a server that left the account says so, with the way out), then
 * runs the checkout. Every hook runs on every render, with a null target until the purchase is known.
 */
function Resolver({ t, onReceipt, kind, plan, exact, sub, item, days, check, term: askedTerm, heldRef: ref, banned: pageBanned, onClose }: ResolverProps) {
  const marketPlace = usePlace('market');
  const computers = usePlace('computers');
  const support = usePlace('support');
  // Preserve this checkout, including the selected plan or listing, in the served Hub.
  const pathname = usePathname();
  const search = useSearch();
  // The account or realm changed under the open drawer: it closes (an unknown outcome stays in the page's band).
  const core = useCore();
  const receipt = useRef(onReceipt);
  const opened = useRef({ account: core.account, realm: core.realm });
  useEffect(() => {
    if (core.account !== opened.current.account || core.realm !== opened.current.realm) onClose();
  }, [core.account, core.realm, onClose]);
  const plans = usePlans();
  const subs = useSubs();
  const listing = useListing(kind === 'rent' || kind === 'reserve' ? kind : null, item);
  const market = kind === 'rent' || kind === 'reserve';
  const needPlans = kind === 'buy' || kind === 'upgrade';
  const needSub = kind === 'pay' || kind === 'upgrade';
  const loading = (needPlans && plans.isPending) || (needSub && subs.isPending) || (market && listing.isPending);
  const failed = (needPlans && plans.isError) || (needSub && subs.isError) || (market && listing.isError);

  // An exact link: that version or none; any other: the first entry whose id or family is the handle.
  const planRec = needPlans ? planByHandle(plans.data, plan, exact) : null;
  // The subscription by the link's whole id only: a later read never retargets this drawer, and a subscription that
  // leaves the list is gone.
  const subRec = needSub ? subByWholeId(subs.data?.subs, sub) : null;
  const upgradePlace = kind === 'upgrade' ? subPlaceName(subRec) : null;
  const lst = market ? (listing.data ?? null) : null;
  const [picked, setPicked] = useState<string | null>(null);
  const [sel, setSel] = useState<string | undefined>(undefined);
  const [funds, setFunds] = useState(false);
  // What the purchase was short by when Add funds was pressed: the top-up amount starts there.
  const [fundsNeed, setFundsNeed] = useState<number | null>(null);
  // What Check again found for a held purchase of a listing that left the market (recovery needs no catalogue).
  const [heldRes, setHeldRes] = useState<HeldResult | null>(null);
  const held = heldRes?.check ?? null;
  const [heldBusy, setHeldBusy] = useState(false);
  const unknowns = useUnknownCheckouts();
  // Named by fingerprint: only a plan or pay checkout's kept request; a market one is found by its listing.
  const byRef = ref && kind !== 'rent' && kind !== 'reserve' ? ref : null;
  const keysSig = unknowns.map((u) => u.key).join('\n');
  // `failed`: the digests could not be made here, so no fingerprint can be told apart.
  const [refs, setRefs] = useState<{ sig: string; map: ReadonlyMap<string, string>; failed?: true } | null>(null);
  useEffect(() => {
    if (!byRef) return;
    let live = true;
    const keys = keysSig ? keysSig.split('\n') : [];
    void Promise.all(keys.map(async (k) => [k, await heldRef(k)] as const)).then(
      (xs) => live && setRefs({ sig: keysSig, map: new Map(xs) }),
      () => live && setRefs({ sig: keysSig, map: new Map(), failed: true }),
    );
    return () => {
      live = false;
    };
  }, [byRef, keysSig]);
  const refsReady = !byRef || refs?.sig === keysSig;
  const named = byRef && refs ? pickHeld(unknowns, refs.map, kind, byRef) : null;
  // A pay or upgrade fingerprint names a kept request only together with that request's whole id in the link (the band
  // makes both from one record): another id, or an old short link, names none, like a shared fingerprint:
  // no recovery, no automatic Check again, no resend, the plain "can't tell" refusal.
  const namedOther = byRef !== null && needSub && !!named?.entry && named.entry.target.subId !== sub;
  const namedNone = !!named?.shared || namedOther;
  const balanceRead = useBalance();

  const title = t(TITLE_KEY[kind]);
  const resolvedPlan = !loading && !failed && needPlans && !validPlan(planRec) && !(kind === 'upgrade' && !plan) ? 'gone' : null;
  const missingSub = !loading && !failed && needSub && !subRec;
  const missingListing = !loading && !failed && market && !lst;
  const choosing = !loading && !failed && !resolvedPlan && !missingSub && kind === 'upgrade' && !!subRec && !planRec && !picked;
  const ready = !loading && !failed && !resolvedPlan && !missingSub && !missingListing && !choosing;

  const chosen = planRec ?? (picked ? (plans.data?.find((p) => p.id === picked) ?? null) : null);
  const subject = lst ? lst.name : chosen ? (chosen.text?.title ?? '') : subRec ? (subRec.plan?.title ?? hostLabel(subRec)) : '';
  // Buy a plan: where the new server goes. null is Automatic (the default); a choice is one location of the plan's own
  // list, kept with its name for the words about it. The list is read for the plan version this drawer buys.
  const [loc, setLoc] = useState<LocChoice | null>(null);
  // Why the field is back on Automatic without the person choosing it: the choice left the list ('dropped'), or the one
  // made before Add funds has no room any more ('reset'). The field says so.
  const [locNote, setLocNote] = useState<'dropped' | 'reset' | null>(null);
  // A page that sends no payment (the one-file Hub, the terminal) has no Confirm: the purchase is made in the web Hub,
  // and so is its location. No choice is offered here (it could not be carried there), and no list is read for one.
  const handsOff = isStandalone() || moneyInWebHub();
  const regionsRead = usePlanRegions(kind === 'buy' && ready && chosen && !handsOff ? chosen.id : null);
  // Buy a plan: the billing term. The plan's own terms (the API's billing_terms, parsed); the one picked while the plan
  // sells it, else the link's, else the plan's first (shortest). None read: monthly, and no term is sent.
  // Terms the API refused for this plan (409 BILLING_TERM_NOT_AVAILABLE, at a quote or a purchase) are no choice any
  // more, even while the plans read still lists them: the field leaves them out and the pick moves to the first term
  // still sold, never back to the refused one. Kept per plan family; an entry the fresh plans read no longer lists is
  // dropped (the read itself leaves it out then).
  const [refusedTerms, setRefusedTerms] = useState<{ family: string | null; terms: readonly number[] }>({ family: null, terms: [] });
  const family = chosen?.family_id ?? null;
  const refused = refusedTerms.family === family ? refusedTerms.terms : [];
  const listedTerms = kind === 'buy' && chosen?.terms ? chosen.terms : [];
  const planTerms = listedTerms.filter((x) => !refused.includes(x.termMonths));
  const sells = (m: number | null): m is number => m !== null && planTerms.some((x) => x.termMonths === m);
  const [termPick, setTermPick] = useState<number | null>(null);
  // Why the term field is back on another term without the person choosing it ('reset': the term asked for is no longer
  // sold, or the one chosen before Add funds is gone). The field says so.
  const [termNote, setTermNote] = useState<'reset' | null>(null);
  const termMonths = kind !== 'buy' ? null : sells(termPick) ? termPick : sells(askedTerm) ? askedTerm : (planTerms[0]?.termMonths ?? null);
  const target: CheckoutTarget | null = ready
    ? {
        ...(kind === 'buy' && loc ? { region: loc.code, regionName: loc.name } : {}),
        ...(kind === 'buy' && termMonths !== null && termMonths > 1 ? { termMonths } : {}),
        kind,
        item: market ? (lst?.id ?? item) : (chosen?.id ?? plan),
        sub: subRec ? subHandle(subRec.id) : null,
        subId: subRec?.id,
        familyId: chosen?.family_id,
        server: subRec ? hostLabel(subRec) : undefined,
        days: market ? (days ?? lst?.terms[0] ?? null) : null,
      }
    : null;

  const co = useCheckout(kind, target, subject || title);
  // A buy that adopted its family's kept request names that request's own plan (it may be another version or title
  // than the one opened), never the plan just clicked. A label only: what is held and sent is the adopted request.
  const heldTitle = kind === 'buy' ? co.heldTitle : null;
  const shownSubject = heldTitle ?? subject;
  const usage = useUsage();
  const kinds = useServerKinds();
  const { status } = useFreePlanStatus();
  const freeServer = status && (status.policy === 'legacy' || status.holding) && !usage.isError && !kinds.isError ? freeName(usage.data, kinds.data ?? {}, kinds.placements) : null;
  const { state } = co;
  const go = useGo();
  // An upgrade refused for its ended period goes on to that subscription's payment (its own review, nothing sent),
  // over the same view and closing to the same place as the upgrade would have.
  const onPay = kind === 'upgrade' && sub ? () => go(links.checkout('pay', { sub, ...carriedReturn(search) }), { replace: true }) : null;
  // An upgrade refusal only a fresh read can settle (not an upgrade, the plan gone): the subscriptions and plans are
  // read again, so the page behind says what is true now.
  const reread = state.phase === 'failed' && state.failure?.action === 'reread';
  const { refetch: refetchSubs } = subs;
  const { refetch: refetchPlans } = plans;
  useEffect(() => {
    if (!reread) return;
    void refetchSubs();
    void refetchPlans();
  }, [reread, refetchSubs, refetchPlans]);
  // Suspended: the page's one suspension, or one this drawer met itself (a read refused 403 ACCOUNT_BANNED). Either
  // stays for the drawer's life (the page's is latched here: its full clean recheck lifts the page, not this drawer),
  // so a later clean read never brings a send control back.
  const [pageSeen, setPageSeen] = useState(false);
  useEffect(() => {
    if (pageBanned) setPageSeen(true);
  }, [pageBanned]);
  const banned = pageBanned || pageSeen || state.suspended;
  const consented = state.consent;
  // A refused location (no room there now, or it left the list), at the purchase or at its quote: what has room has
  // changed, so the list is read again. The purchase was not made and its key is spent: the next Confirm is a new request.
  const locRefusal =
    state.notice && LOC_REFUSALS.has(state.notice.k)
      ? state.notice
      : state.phase === 'quote_error' && state.quoteError?.code === 'PAID_REGION_UNKNOWN'
        ? state.quoteError
        : null;
  const rereadRegions = regionsRead.refetch;
  // The refusal closed Confirm (the focus was on it): the focus goes to the Location choice (the refused place), so the
  // next key is on the control that answers it. A page with no choice (hand-off, a kept request) has none.
  const locFocus = useRef<(() => void) | null>(null);
  useEffect(() => {
    if (!locRefusal) return;
    void rereadRegions();
    locFocus.current?.();
  }, [locRefusal, rereadRegions]);
  // A refused billing term (the plan no longer sells it), at the purchase or at its quote: the plans are read again and
  // the field goes back to the plan's first term; at the quote the field says so, after a send the refusal's Band does.
  // The focus goes to the term choice, as a refused location's goes to the location.
  const termRefusal =
    state.notice?.k === 'buy.termGone'
      ? state.notice
      : state.phase === 'quote_error' && state.quoteError?.code === 'BILLING_TERM_NOT_AVAILABLE'
        ? state.quoteError
        : null;
  const termFocus = useRef<(() => void) | null>(null);
  useEffect(() => {
    if (!termRefusal) return;
    void refetchPlans();
    // The refused term (the one the quote or the purchase was for) is no choice any more for this plan.
    if (termMonths !== null) setRefusedTerms((r) => ({ family, terms: [...(r.family === family ? r.terms : []).filter((m) => m !== termMonths), termMonths] }));
    setTermPick(null);
    if (state.phase === 'quote_error') setTermNote('reset');
    termFocus.current?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [termRefusal, refetchPlans]);
  // A refused term the fresh plans read no longer lists needs no entry of its own: the read leaves it out.
  const listedSig = listedTerms.map((x) => x.termMonths).join(',');
  useEffect(() => {
    if (refused.length === 0 || plans.isFetching) return;
    const keep = refused.filter((m) => listedTerms.some((x) => x.termMonths === m));
    if (keep.length !== refused.length) setRefusedTerms({ family, terms: keep });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the listed terms by value (listedSig), not by array identity
  }, [listedSig, plans.isFetching, family]);
  // A choice the list (as read now) does not hold is not offered any more: back to Automatic, said in the field. Only a
  // whole, fresh list decides: a failed or running read drops nothing. And only while the choice can still be made: a
  // request on its way, or one whose outcome is unknown, keeps the location it was sent with.
  const choosingLoc = state.phase === 'review' || state.phase === 'quoting' || state.phase === 'quote_error';
  useEffect(() => {
    if (!loc || !choosingLoc || regionsRead.isFetching || regionsRead.isError || !regionsRead.data) return;
    if (!regionsRead.data.some((r) => r.region === loc.code)) {
      setLoc(null);
      setLocNote('dropped');
    }
  }, [loc, choosingLoc, regionsRead.isFetching, regionsRead.isError, regionsRead.data]);
  // Back from Add funds: the location chosen before leaving is offered again only when the plan's fresh list has room
  // there; else the field stays on Automatic and says the choice was reset. Asked once (the record forgets it).
  const resumeFamily = kind === 'buy' && !handsOff && !heldTitle ? (chosen?.family_id ?? null) : null;
  useEffect(() => {
    if (!resumeFamily || !choosingLoc || regionsRead.isFetching || regionsRead.isError || !regionsRead.data) return;
    const code = resumeRegion(resumeFamily);
    if (!code) return;
    forgetResumeRegion();
    if (loc) return;
    const r = regionsRead.data.find((x) => x.region === code && x.available);
    if (r) setLoc({ code, name: placeName(r), country: r.country });
    else setLocNote('reset');
  }, [resumeFamily, choosingLoc, loc, regionsRead.isFetching, regionsRead.isError, regionsRead.data]);
  // Back from Add funds: the billing term chosen before leaving is offered again while the plan still sells it; else the
  // field stays on the plan's first term and says the choice was reset. Asked once (the record forgets it).
  const termsKnown = planTerms.length > 0;
  useEffect(() => {
    if (!resumeFamily || !choosingLoc || !termsKnown) return;
    const m = resumeTerm(resumeFamily);
    if (m === null) return;
    forgetResumeTerm();
    if (termPick !== null) return;
    if (sells(m)) setTermPick(m);
    else setTermNote('reset');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resumeFamily, choosingLoc, termsKnown, termPick]);
  // A kept request's location in words (the list's name for its code; the code itself when the list no longer has it).
  const placeOfCode = (code: string | null | undefined): string | null =>
    code ? placeName(regionsRead.data?.find((r) => r.region === code) ?? { region: code, country: '', city: '' }) : null;
  const fundsUi = useFunds(t, () => setFunds(false), t('co.backToCheckout'), fundsNeed, banned, { subject: subject || undefined, subtitleShown: true, open: funds });

  // A held purchase of something that left the lists: Check again works from core's held record alone. A handle two
  // subscriptions share names neither, so no kept request is picked by it (its resend would go to whichever came first).
  // An old short link names no server either: every link the hub makes carries the whole id.
  const sharedSub = needSub && (subHandleShared(subs.data?.subs, sub) || subHandleShort(sub));
  // With a fingerprint the pick is by it alone: never the handle, never the server it resolves to.
  const heldEntry = byRef
    ? namedOther
      ? undefined
      : named?.entry
    : market || sharedSub
    ? undefined
    : unknowns.find(
        (u) =>
          u.target.kind === kind &&
          (kind === 'buy'
            ? u.target.item === plan || (!exact && u.target.familyId === plan)
            : // By the link's whole id only, listed or not: never a kept request whose ending matches.
              u.target.subId === sub &&
              (kind !== 'upgrade' || !plan || u.target.item === plan)),
      );
  // Named by fingerprint, the drawer never falls to another server's checkout: when the named kept request is gone
  // (settled since: Check again says so) or the handle resolves to a server other than the request's own, it stays on
  // that request. A request of the server the handle names keeps the ordinary drawer, which restores it by its key.
  // Only once the fingerprints are known: the band's automatic Check again must not run on no entry.
  // A plan in the link that is not the named request's own (a buy or upgrade) is a mismatch too, so the ordinary
  // drawer never opens another plan's checkout under the fingerprint.
  const refMismatch =
    byRef !== null &&
    refsReady &&
    !namedNone &&
    (!heldEntry ||
      (needSub && !!subRec && subRec.id !== heldEntry.target.subId) ||
      (needPlans && !!plan && heldEntry.target.item !== plan && (exact || heldEntry.target.familyId !== plan)));
  // A fingerprint that names no kept request of this kind, the digests made: core drops a kept request only on a
  // definite answer (or the account purge), so it was settled. 'none' is the band's link when its digest could not be
  // made, and a digest failure here leaves every fingerprint untold: no request can be told. Either way
  // nothing is read or offered: no Check again, no resend.
  const lostRef: 'settled' | 'unnamed' | null =
    byRef !== null && refsReady && !named?.entry && !named?.shared ? (byRef === 'none' || refs?.failed ? 'unnamed' : 'settled') : null;
  const heldView =
    held !== null ||
    refMismatch ||
    (missingListing && hasHeldPurchase(kind, item)) ||
    ((resolvedPlan !== null || missingSub) && heldEntry !== undefined);
  // Check again reads only; the confirmed resend is the one path that sends the kept request again.
  // `shown`: the kept request the resend dialog was opened for (undefined for Check again).
  const runHeld = (send: boolean, shown?: ResendShown | null) => {
    setHeldBusy(true);
    const run = market
      ? send
        ? resendHeldPurchase(kind, item, shown)
        : checkHeldPurchase(kind, item)
      : heldEntry
        ? send
          ? resendHeldAttempt(heldEntry, shown)
          : checkHeldAttempt(heldEntry)
        : Promise.resolve<HeldResult>(heldMissing());
    void run
      .then((r) => {
        // The browser explanation stays with this attempt while it is unknown, even once the held list no longer has it,
        // across Check again (a read). A confirmed resend's own answer replaces it: that answer may be a real send whose
        // outcome is unknown, or a refusal for another reason.
        // A kept buy, pay or upgrade can replay without Web Locks, so even then a plain unknown may have gone out
        // (no carry on a resend).
        setHeldRes((prev) => (!send && r.check === 'unknown' && !r.noLocks && prev?.check === 'unknown' && prev.noLocks ? { ...r, noLocks: true } : r));
        if (r.check === 'gone') void listing.refetch();
        // The same updates as the checkout's own completion (purchaseChanged).
        if (r.check === 'done') purchaseChanged(kind, balanceRead, subs);
      })
      .finally(() => setHeldBusy(false));
  };
  const runHeldCheck = () => runHeld(false);

  // A band's "Check again" lands here with ?check=true: one read (never a send), only when the outcome is unknown.
  const autoChecked = useRef(false);
  useEffect(() => {
    if (!check || autoChecked.current) return;
    // Named by fingerprint, the handle's own server is never read in its place: not before the fingerprints are known,
    // nor when the named request is another server's, shared or gone.
    if (state.phase === 'unknown' && !(byRef !== null && (!refsReady || refMismatch || namedNone))) {
      autoChecked.current = true;
      co.checkAgain();
    } else if (heldView && held === null && !heldBusy && !lostRef) {
      autoChecked.current = true;
      runHeldCheck();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [check, state.phase, co, heldView, held, heldBusy, lostRef, byRef, refsReady, refMismatch, namedNone]);

  const plansPlace = lst?.place ?? null;
  const monthlyOnly = planTerms.every((x) => x.termMonths === 1);
  const heading = useMemo(() => {
    const per = chosen ? t('buy.perMonth', { price: cents(chosen.price_cents_per_month) }) : null;
    switch (kind) {
      case 'buy':
        // The adopted request's plan, without the opened plan's price (not the held request's). The catalogue monthly
        // price shows only for a plan sold monthly alone: a plan selling any longer term (several terms, or one longer
        // term when monthly is off for new sales) shows none, every amount of the purchase is its quote's.
        return heldTitle ? { lead: heldTitle, tail: null } : { lead: chosen?.text?.title ?? subject, tail: monthlyOnly ? per : null };
      case 'pay':
        return {
          lead: subRec ? (subRec.plan?.title ?? '') : subject,
          tail: subRec ? hostLabel(subRec) : null,
        };
      case 'upgrade':
        return {
          lead: t('up.toPlan', {
            server: subRec ? hostLabel(subRec) : '',
            plan: chosen?.text?.title ?? '',
          }),
          tail: per,
        };
      default:
        return { lead: lst?.name ?? subject, tail: plansPlace };
    }
  }, [kind, chosen, subRec, lst, subject, plansPlace, heldTitle, monthlyOnly, t]);

  const frame = ((): Frame => {
    const plain = (body: ReactNode): Frame => ({
      title,
      body,
      footer: <Button variant="secondary" chip={false} onPress={onClose}>{t('action.close')}</Button>,
    });
    if (loading || !refsReady) return plain(<Stack gap={2}><StatusLine>{t('buy.checking')}</StatusLine><Skeleton variant="rows" rows={3} /></Stack>);
    if (failed) {
      return plain(
        <ErrorState
          size="sm"
          title={t('buy.loadErr')}
          // The first failed read's facts: its sentence and the Details fold.
          error={(needPlans && plans.isError ? plans.error : null) ?? (needSub && subs.isError ? subs.error : null) ?? listing.error}
          onRetry={() => {
            void plans.refetch();
            void subs.refetch();
            void listing.refetch();
          }}
        />,
      );
    }
    const heldGone = (
      <HeldGone
        t={t}
        kind={kind}
        result={heldRes}
        lost={lostRef}
        busy={heldBusy}
        computers={computers}
        market={marketPlace}
        onCheck={runHeldCheck}
        shownNow={market ? () => heldMarketShown(item) : () => (heldEntry ? heldAttemptShown(heldEntry) : null)}
        place={!market && kind === 'buy' ? placeOfCode(heldEntry?.target.region) : null}
        // Suspended: no resend (it is a send); Check again stays, it only reads. A reservation without
        // Web Locks has no resend either (it cannot send: every write of its kept request needs a granted lock), so no
        // "charges up to" words are shown for it, as the page's canResend.
        onResend={
          banned || lostRef || kind === 'rent' || (!market && !heldEntry) || (kind === 'reserve' && !commerceRules.buy.hasWebLocks())
            ? null
            : (shown) => runHeld(true, shown)
        }
      />
    );
    // A held purchase that was found done stays on its receipt: the refetch it caused may make the plan or sub reappear.
    // Named by fingerprint, the drawer stays on that kept request whatever the plan or the server's handle resolve to.
    if (heldView && (refMismatch || held === 'done' || resolvedPlan !== null || missingSub || missingListing)) return plain(heldGone);
    // A shared handle names no server: its refusal comes before anything about the plan. Two kept requests
    // with one fingerprint name neither: the same refusal, never the first.
    const ambiguous = sharedSub || namedNone;
    if (resolvedPlan && !ambiguous) {
      return plain(
        <EmptyState
          size="sm"
          icon="market"
          title={t('co.planGoneTitle')}
          body={t('co.planGone')}
          action={
            <Button variant="secondary" onPress={() => go(links.plans)}>
              {t('seePlans')}
            </Button>
          }
        />,
      );
    }
    // A partial list (more rows than one read holds, or rows the page refused) does not prove the server is gone: a
    // whole id it did not deliver may still be the account's, so the drawer says it can't tell, in its
    // own words: the list was not read whole, nothing for support to untangle.
    const unlisted = missingSub && !!subs.data?.partial;
    if (missingSub || namedNone)
      return plain(
        <EmptyState
          size="sm"
          icon="server"
          title={t(ambiguous ? 'payAmbiguous' : unlisted ? 'payUnlisted' : 'payMissing')}
          action={
            <Link href={links.subscriptions} variant="nav">
              {t('subs.heading')}
            </Link>
          }
        />,
      );
    if (missingListing)
      return plain(
        <EmptyState
          size="sm"
          icon="market"
          title={t('mkt.listingGone')}
          action={
            marketPlace ? (
              <Button size="sm" onPress={marketPlace.open}>
                {t('servers.browseMarket')}
              </Button>
            ) : undefined
          }
        />,
      );
    // Upgrade asks which plan first (a plan card in the table already says it).
    if (choosing && subRec)
      return choosePlanFrame({
        t,
        sub: subRec,
        plans: plans.data ?? [],
        sel,
        onSel: setSel,
        onPick: setPicked,
        onClose,
        market: marketPlace,
      });
    if (funds) {
      return {
        title: t('top.title'),
        subtitle: fundsSubtitle(t, fundsUi.stage),
        body: fundsUi.body,
        footer: fundsUi.footer,
        // A top-up in flight keeps the step: leaving would lose its recovery and could redirect late.
        locked: fundsUi.busy,
        onOpenChange: (o) => !o && !fundsUi.busy && setFunds(false),
        onBack: () => !fundsUi.busy && setFunds(false),
        backLabel: t('co.backToCheckout'),
      };
    }
    // A suspended account's rent or reserve stops at the banned body before anything went through: nothing that could
    // send is offered (Confirm, Try again). A read in flight (Check again) and a send already out keep their own step;
    // so does a known end. An unknown or not-found outcome, of any kind, keeps its body
    // and its read-only Check again with the suspended line, without Start over, Rent again or the resend;
    // the held frame (HeldGone) offers no resend while suspended.
    const shown = banned && market && SUSPENDED_STOPS.has(state.phase) ? { ...state, phase: 'banned' as const } : state;
    // Confirm's disabled state and its reason come from one helper, so neither gains a condition alone. `shown` differs
    // from `state` only on a suspension, and Confirm is off then either way. Every kind's closed Confirm is the reasoned
    // one (`why`); the footer explains the lock unless the body already says why.
    const cf = confirmFooter(shown, banned, kind);
    // The standalone Hub sends no payment (shared.js refuses it unsent): this checkout is finished in the served Hub.
    const handoff = isStandalone() ? servedHubUrl(pathname + '?' + new URLSearchParams(search).toString()) : null;
    const confirmLabel =
      kind === 'upgrade' ? t('up.confirm') : kind === 'pay' ? t('subs.payConfirm') : kind === 'buy' ? t('buy.confirm') : t('mkt.confirmCta');
    const step = state.phase === 'review' || state.phase === 'quoting' || state.phase === 'quote_error' || state.phase === 'posting' ? 1 : 2;
    const stepNames =
      kind === 'upgrade' ? [t('co.steps.choose'), t('co.steps.review'), t('co.steps.confirm')] : [t('co.steps.review'), t('co.steps.confirm')];
    const stepIdx = kind === 'upgrade' ? step + 1 : step;
    // A single longer term has no picker. Name it without implying a monthly price.
    const subtitleDetail = kind === 'buy' && !heldTitle && !handsOff && listedTerms.length === 1 && termMonths !== null && termMonths > 1
      ? say(t, termName(termMonths))
      : heading.tail;
    // Paid server limit reached: show a blocked state with a way out and no dead form below.
    const limitReached = shown.phase === 'review' && shown.quote?.blocked?.k === 'buy.limit';
    if (limitReached && shown.quote?.blocked) {
      return {
        title,
        subtitle: planInSubtitle(kind, shown.phase)
          ? subtitleDetail
            ? `${heading.lead} · ${subtitleDetail}`
            : heading.lead
          : shownSubject,
        phase: shown.phase,
        locked: false,
        body: (
          <EmptyState
            size="sm"
            icon="server"
            title={t('buy.limitTitle')}
            body={say(t, shown.quote.blocked)}
            action={
              <Button variant="primary" onPress={() => go(links.subscriptions)}>
                {t('buy.limitAction')}
              </Button>
            }
          />
        ),
        footer: (
          <Button variant="secondary" chip={false} onPress={onClose}>
            {t('action.close')}
          </Button>
        ),
      };
    }
    return {
      title,
      // Buy a plan has one interactive step (the next one is the receipt), so no step list: the plan and its price
      // in the subtitle. The other checkouts keep their step list.
      subtitle: planInSubtitle(kind, shown.phase)
        ? subtitleDetail
          ? `${heading.lead} · ${subtitleDetail}`
          : heading.lead
        : shown.phase === 'review' || shown.phase === 'quoting' || shown.phase === 'posting'
          ? <Steps names={stepNames} current={stepIdx} />
          : shownSubject,
      body: renderBody({
        onReceipt: receipt.current,
        t,
        co,
        state: shown,
        kind,
        heading,
        subject: shownSubject,
        days: target?.days ?? null,
        onFunds: () => {
          markResume(kind, target, subject || title);
          setFundsNeed(shortfall(state.quote));
          setFunds(true);
        },
        banned,
        freeServer,
        listing: lst,
        specs: (kind === 'buy' || kind === 'upgrade') && chosen ? planRows(chosen) : null,
        handoff,
        keptPlace: placeOfCode(co.keptRegion),
        // Buy a plan's billing term and its location: two keyed slots, each kept mounted through quoting, a failed quote
        // and the review (the same key at every step), so the focus stays on the term just picked while its price is read
        // again. The term sits right above the money it changes; the location under What you get.
        term:
          kind !== 'buy' || heldTitle || handsOff ? null : listedTerms.length > 1 && termMonths !== null ? (
            <TermField
              key="term"
              label={t('buy.termLabel')}
              segments
              // A refused term stays in view, off and marked "No longer offered", until a fresh plans read drops it: the
              // choice moved off it, and the person sees why.
              choices={listedTerms.map((x) => ({ term: x, ...(refused.includes(x.termMonths) ? { gone: true } : {}) }))}
              value={termMonths}
              onChange={(m) => {
                setTermPick(m);
                setTermNote(null);
                // The person chose: a term kept from before Add funds is never put back over it.
                forgetResumeTerm();
                // What stood on the earlier term (consent, why a send came back) goes with it.
                co.clearPlan();
              }}
              description={termNote === 'reset' ? t('buy.termReset', { count: termMonths }) : undefined}
              focusRef={termFocus}
              disabled={banned || (shown.phase !== 'review' && shown.phase !== 'quoting' && shown.phase !== 'quote_error')}
            />
          ) : termNote === 'reset' && termMonths !== null ? (
            // One term left: no field to say it under, so the reset is said on its own.
            <Notice key="term" level="warn">
              {t('buy.termReset', { count: termMonths })}
            </Notice>
          ) : null,
        location:
          kind !== 'buy' || heldTitle ? null : handsOff ? (
            <Notice key="location" icon={null}>
              {t('loc.atCheckout')}
            </Notice>
          ) : (
            <LocationField
              key="location"
              value={loc}
              onChange={(next) => {
                setLoc(next);
                setLocNote(null);
                // The person chose: a location kept from before Add funds is never put back over it (Automatic included)
                // when the list read settles later.
                forgetResumeRegion();
                // What stood on the earlier location (consent, why a send came back) goes with it.
                co.clearPlan();
              }}
              read={regionsRead}
              place={state.quote?.place ?? null}
              note={locNote}
              refused={!!locRefusal}
              focusRef={locFocus}
              disabled={banned || (shown.phase !== 'review' && shown.phase !== 'quoting' && shown.phase !== 'quote_error')}
            />
          ),
        // An upgrade changes the plan, never the place: the server's location is a fact of the review.
        stays: subRec && upgradePlace ? t('loc.stays', { server: hostLabel(subRec), place: upgradePlace }) : null,
      }),
      // The review steps use the kit Drawer's structured footer (reason line, Cancel, Confirm): on a phone the reason takes
      // its own row above the buttons. Every other step (and the hand-off, which has no Confirm) keeps its own footer.
      ...(reviewStep(shown.phase) && handoff === null && !moneyInWebHub()
        ? { foot: reviewFooter({ t, co, total: !cf.disabled ? shown.quote?.lines.find((l) => l.strong) : undefined, disabled: cf.disabled, reason: cf.reason, why: cf.why, confirmLabel }) }
        : {
            footer: renderFooter({
              t,
              co,
              state: shown,
              kind,
              days: target?.days ?? null,
              keptPlace: placeOfCode(co.keptRegion),
              onClose,
              banned,
              computers,
              support,
              handoff,
              onPay,
            }),
          }),
      phase: shown.phase,
      locked: co.locked,
      // The review's top holds the notice of a send that changed nothing (the price moved, it did not go through).
      // Confirm is pressed at the body's end: the drawer goes back to its top when one appears.
      topNote: shown.phase !== 'review' ? null : shown.requote !== null ? `requote ${shown.requote}` : shown.notice ? `notice ${shown.notice.k}` : null,
      // A plan picked in this drawer's Choose plan step goes back to it before anything is sent; a plan named by the
      // link (a plan card) has no such step. Consent is for the plan shown, so it goes with it.
      ...(kind === 'upgrade' && !planRec && picked && (shown.phase === 'review' || shown.phase === 'quoting' || shown.phase === 'quote_error')
        ? {
            onBack: () => {
              // The price-changed band and why a send came back belonged to the plan put back, never to the next one.
              co.clearPlan();
              setPicked(null);
            },
            backLabel: t('up.back'),
          }
        : {}),
      // Locked while the charge is in flight: nothing closes it.
      onOpenChange: (open) => {
        if (open || !canClose(state)) return;
        onClose();
      },
    };
  })();

  return (
    <Drawer overlayId="billing-checkout-drawer" resizeKey="billing-checkout-drawer"
      isOpen
      onOpenChange={frame.onOpenChange ?? ((o) => !o && onClose())}
      title={frame.title}
      subtitle={frame.subtitle}
      size="md"
      height={frame.phase === 'unknown' ? 'fit' : 'full'}
      {...(frame.foot ?? { footer: frame.footer })}
      topNote={frame.topNote}
      busy={frame.locked}
      dirty={frame.phase === 'review' && consented}
      onBack={frame.onBack}
      backLabel={frame.backLabel}
    >
      <div
        className={s.drawerBody}
        data-phase={frame.phase}
        aria-busy={frame.locked || undefined}
      >
        {frame.body}
      </div>
    </Drawer>
  );
}

interface ChooseProps {
  t: T;
  sub: RawSub;
  plans: readonly RawPlan[];
  sel: string | undefined;
  onSel: (id: string) => void;
  onPick: (id: string) => void;
  onClose: () => void;
  market: ReturnType<typeof usePlace>;
}

/** A held purchase of something no longer listed: Check again from the held record, and what it found. */
function HeldGone({
  t,
  kind,
  result,
  lost = null,
  busy,
  computers,
  market,
  onCheck,
  shownNow,
  place = null,
  onResend,
}: {
  t: T;
  kind: CheckoutKind;
  result: HeldResult | null;
  /** The URL's fingerprint names no kept request: 'settled' (core dropped it on its answer), 'unnamed' (no fingerprint). */
  lost?: 'settled' | 'unnamed' | null;
  busy: boolean;
  computers: ReturnType<typeof usePlace>;
  market: ReturnType<typeof usePlace>;
  onCheck: () => void;
  /** The kept request now (key and ceiling): what the resend dialog is opened for. */
  shownNow: () => ResendShown | null;
  /** A kept plan purchase's own location in words; null when it names none (Automatic) or is no plan purchase. */
  place?: string | null;
  /** The confirmed resend of the kept request the dialog was opened for; null when there is none (a rent, or no kept record). */
  onResend: ((shown: ResendShown | null | undefined) => void) | null;
}) {
  const listed = kind === 'rent' || kind === 'reserve';
  // Why nothing was sent or nothing more can be tried here: a check or resend that could not be sent for want of a
  // granted lock (its own answer), else a kept reservation in a browser without Web Locks (core neither resends nor
  // abandons it there, so only Check again is drawn: the live view's mkt.reserveNoLocks).
  const why = lost
    ? null
    : result?.check === 'unknown' && result.noLocks
      ? 'noLocks'
      : kind === 'reserve' && !commerceRules.buy.hasWebLocks()
        ? 'mkt.reserveNoLocks'
        : null;
  if (result?.check === 'done' && result.setupFailed)
    return (
      <EmptyState
        size="sm"
        icon="warn"
        title={t(kind === 'upgrade' ? 'up.failedTitle' : kind === 'pay' ? 'subs.payFailedTitle' : 'buy.failedTitle')}
        body={
          <>
            <p>{result.ref ? t('co.setupFailedNoAmount') : t('co.setupFailedNoAmountNoRef', { time: t('co.timeUnknown') })}</p>
            {result.ref && <IdChip id={result.ref} />}
          </>
        }
      />
    );
  if (result?.check === 'done')
    return (
      <EmptyState
        size="sm"
        icon="check-circle"
        title={t(listed ? (kind === 'rent' ? 'mkt.rentedTitle' : 'mkt.reservedTitle') : 'held.doneTitle')}
        body={t(
          listed ? (kind === 'rent' ? 'mkt.rentedMsgNoDate' : 'mkt.reservedMsg') : result.replayed === false ? 'held.doneNowBody' : 'held.doneBody',
        )}
        action={
          kind === 'rent' && computers ? (
            <Button size="sm" variant="primary" onPress={computers.open}>
              {t('buy.viewServers')}
            </Button>
          ) : undefined
        }
      />
    );
  if (result?.check === 'gone')
    return (
      <EmptyState
        size="sm"
        icon="market"
        title={t(listed ? 'mkt.goneNoneTitle' : 'held.goneTitle')}
        body={t(listed ? 'mkt.goneNoneBody' : 'held.goneBody')}
        action={
          listed ? (
            market ? (
              <Button size="sm" onPress={market.open}>
                {t('servers.browseMarket')}
              </Button>
            ) : undefined
          ) : (
            <Link href={links.plans} variant="nav">
              {t('seePlans')}
            </Link>
          )
        }
      />
    );
  // A fingerprint that names no request takes this frame with its own words, and nothing to read or send.
  return (
    <>
    <EmptyState
      size="sm"
      icon="server"
      // One translate call per slot, as before the lost words (anatomy layout.explainGap counts each call of a passed-in t).
      title={t(lost === 'settled' ? 'held.settledTitle' : lost === 'unnamed' ? 'held.unnamedTitle' : listed ? 'mkt.goneHeldTitle' : 'held.unknownTitle')}
      body={
        why ? (
          <>
            <span>{t(result?.check === 'unknown' ? 'mkt.goneStillBody' : 'mkt.goneHeldBody')}</span>
            <br />
            <span>{t(why)}</span>
          </>
        ) : (
          t(
            lost === 'settled'
              ? 'held.settledBody'
              : lost === 'unnamed'
                ? 'held.unnamedBody'
                : result?.check === 'unknown'
                  ? 'mkt.goneStillBody'
                  : listed
                    ? 'mkt.goneHeldBody'
                    : 'held.unknownBody',
          )
        )
      }
      action={
        lost ? undefined : (
          <>
            <Button size="sm" icon="reload" isDisabled={busy} onPress={onCheck}>
              {t('buy.checkAgain')}
            </Button>
            {onResend && (
              <Resend overlayId="billing-resend-held" busy={busy} prepare={shownNow} chargeOf={(sh) => ({ maxCents: sh?.maxCents ?? null, place, renew: sh?.renew ?? null })} onSend={onResend} />
            )}
          </>
        )
      }
      hint={!lost && onResend ? <ResendHint what={{ maxCents: shownNow()?.maxCents ?? null, place, renew: shownNow()?.renew ?? null }} /> : undefined}
    />
    {/* What the last Check again found: one status line, mounted empty before the first answer so that one is read
        aloud too, and empty while a check runs. */}
    {!lost && <StatusLine>{result?.word && !busy ? say(t, result.word) : null}</StatusLine>}
    </>
  );
}

/** The upgrade's first step: which plan to move to. */
function choosePlanFrame({ t, sub, plans, sel, onSel, onPick, market }: ChooseProps): Frame {
  const options = upgradeCandidates(sub, plans);
  const chosen = sel && options.some((p) => p.id === sel) ? sel : options[0]?.id;
  const server = hostLabel(sub);
  const planMeta = (p: RawPlan) =>
    planRows(p).map((r) => ({ label: t(r.label), value: typeof r.value === 'string' ? r.value : say(t, r.value) }));
  return {
    title: t('up.titleNamed', { server }),
    subtitle: t('co.steps.choose'),
    body:
      options.length === 0 ? (
        <EmptyState
          size="sm"
          icon="arrow-up"
          title={t('up.topTitle')}
          body={t('up.top', { server })}
          action={
            market ? (
              <Button size="sm" onPress={market.open}>
                {t('servers.browseMarket')}
              </Button>
            ) : undefined
          }
        />
      ) : options.length === 1 ? (() => {
        const only = options[0]!;
        const c = planCard(only);
        const ai = upgradeAi(sub, only);
        return (
          <>
            <ReceiptHead
              tone="selection"
              label={t('up.to')}
              icon="arrow-up"
              value={c.title}
              meta={{ label: t('col.price'), value: t('buy.perMonth', { price: cents(c.priceCents) }) }}
            >
              <Stack gap={1}>
                <bdi>{t('up.lede', { server, plan: sub.plan?.title ?? '' })}</bdi>
                {ai && <bdi>{t('ai.included')}</bdi>}
              </Stack>
            </ReceiptHead>
            <Facts layout="spec" columns={1} label={t('co.whatYouGet')} items={planMeta(only)} />
            <Row gap={2} wrap align="center">
              <RowNote>{t('up.oneWay', { server })}</RowNote>
              <FaqLink item={pageFaq(t).byId.upgrade}>{t('up.more')}</FaqLink>
            </Row>
          </>
        );
      })() : (
        <>
          <ReceiptHead tone="selection" label={t('switch.server')} icon="hoody-virtual-server" value={server} meta={{ label: t('up.from'), value: sub.plan?.title || '—' }}>
            {t('up.lede', { server, plan: sub.plan?.title ?? '' })}
          </ReceiptHead>
          <ChoiceCards<string>
            label={t('up.to')}
            value={chosen}
            onChange={onSel}
            options={options.map((p): ChoiceCard<string> => {
              const c = planCard(p);
              const ai = upgradeAi(sub, p);
              return {
                value: p.id,
                name: c.title,
                line: ai ? t('ai.included') : undefined,
                cue: <RowNote>{t('buy.perMonth', { price: cents(c.priceCents) })}</RowNote>,
                detailWide: true,
                detail: <Facts layout="spec" columns={1} label={t('co.whatYouGet')} items={planMeta(p)} />,
              };
            })}
          />
          <Row gap={2} wrap align="center">
            <RowNote>{t('up.oneWay', { server })}</RowNote>
            <FaqLink item={pageFaq(t).byId.upgrade}>{t('up.more')}</FaqLink>
          </Row>
        </>
      ),
    footer: (
      <>
        <DrawerCancel label={t('action.cancel')} />
        <Button variant="primary" isDisabled={!chosen} onPress={() => chosen && onPick(chosen)}>
          {t('co.next')}
        </Button>
      </>
    ),
  };
}

function Steps({ names, current }: { names: string[]; current: number }) {
  // Inside the drawer's subtitle paragraph: spans only.
  return (
    <span className={s.steps}>
      {names.map((n, i) => (
        <span className={s.step} key={n} aria-current={i + 1 === current ? 'step' : undefined}>
          {i + 1} {n}
        </span>
      ))}
    </span>
  );
}

interface BodyProps {
  onReceipt?: ShowReceipt;
  t: T;
  co: ReturnType<typeof useCheckout>;
  state: CheckoutState;
  kind: CheckoutKind;
  heading: { lead: string; tail: string | null };
  subject: string;
  days: number | null;
  onFunds: () => void;
  banned: boolean;
  /** The person's free server: a purchase adds a server and never removes it. */
  freeServer: string | null;
  /** The market listing being rented or reserved (its facts show before paying); null for plan checkouts. */
  listing: Listing | null;
  /** The plan being bought or upgraded to: its spec rows show before paying. Null when paying for a server you have. */
  specs: SpecRow[] | null;
  /**
   * The standalone Hub: the same checkout in the served Hub ('' while no Hoody is chosen); null in the
   * served Hub. When set, the review, quoting and quote-error steps open with a band that says payments are made there
   * and links to it, and the footer has no Confirm: nothing here can send a payment.
   */
  handoff: string | null;
  /** Buy a plan: the billing-term choice (one keyed element, so it stays mounted while a new price is read); else null. */
  term: ReactNode;
  /** Buy a plan: the Location choice (one keyed element, so it stays mounted while a new price is read); else null. */
  location: ReactNode;
  /** An upgrade: where the server is and stays, as a sentence; null when the subscription names no place. */
  stays: string | null;
  /** Buy a plan, outcome unknown: the kept request's location in words (what a resend asks for); null: none named. */
  keptPlace: string | null;
}

/** The location chosen at checkout: its region code, its name in words and its country (for the flag). */
interface LocChoice {
  code: string;
  name: string;
  country: string;
}

/** A location's label in the picker, the same for a listed place and for a choice the list no longer holds: its flag
 *  (kit flagged: nothing for no country) and its name. */
const locLabel = (p: { country: string; name: string }): string => flagged(p.country, p.name);

/** A purchase refused for its location (no room there, or anywhere for Automatic; or the location left the list). */
const LOC_REFUSALS: ReadonlySet<string> = new Set(['loc.refusedFull', 'loc.refusedFullIn', 'loc.refusedAuto', 'loc.refusedUnknown']);

/** "Location" values: Automatic, or a location of the list by its code (prefixed, so no code can read as Automatic). */
const LOC_AUTO = 'auto';
const locValue = (code: string): string => `r:${code}`;

/**
 * Buy a plan's Location choice: "Automatic (best available)" (the default) and the plan's own locations, each as its
 * flag, city and country; one with no room for the plan now is listed, off, as "Full". Up to LOC_RADIO_MAX places every
 * one is in view (a radio list: Automatic first, with where it would place the server right now under it); more places,
 * and the terminal, use a Select. Under the field: where the server will be (the choice), or why it is back on Automatic.
 * After a refusal the field adds no line of its own (the refusal's Band says it). A list that cannot be read says so and
 * leaves Automatic (and a choice already made) with a Retry: it never blocks the purchase.
 */
function LocationField({
  value,
  onChange,
  read,
  place,
  note,
  refused,
  focusRef,
  disabled,
}: {
  value: LocChoice | null;
  onChange: (next: LocChoice | null) => void;
  read: { data?: PaidRegion[]; isPending: boolean; isFetching: boolean; isError: boolean; error: unknown; refetch: () => unknown };
  /** The quote's place: with Automatic, where the server would be placed right now. */
  place: PaidPlace | null;
  note: 'dropped' | 'reset' | null;
  /** The purchase (or its price read) was just refused for the location shown: the Band says it, the field adds nothing. */
  refused: boolean;
  /** Set to "move the focus to the choice shown" (the picked radio, or the Select's button). */
  focusRef: MutableRefObject<(() => void) | null>;
  disabled: boolean;
}) {
  const t = useStrings(strings);
  // A failed read offers no location (an earlier answer may be stale); the choice already made stays selectable.
  const list = read.isError ? [] : (read.data ?? []);
  const picked = value ? (list.find((r) => r.region === value.code) ?? null) : null;
  const autoNow = !value && !refused && place ? t('loc.autoNow', { place: placeName(place) }) : null;
  const places = [
    ...(value && !picked ? [{ value: locValue(value.code), label: locLabel(value) }] : []),
    ...list.map((r) => ({
      value: locValue(r.region),
      label: locLabel({ country: r.country, name: placeName(r) }),
      ...(r.available ? {} : { isDisabled: true, description: t('loc.full') }),
    })),
  ];
  const radios = places.length <= LOC_RADIO_MAX;
  const allFull = !read.isError && list.length > 0 && !list.some((r) => r.available);
  // Every place full: Automatic promises no room under its name (the field's line says none has room).
  const options = [{ value: LOC_AUTO, label: t('loc.auto'), ...(radios && !allFull ? { description: autoNow ?? t('loc.autoHelp') } : {}) }, ...places];
  const listed = new Map(list.map((r) => [locValue(r.region), r] as const));
  // What the price read answered for, when it is another place than the one chosen: the line says what the answer
  // says, never "will be in" the chosen one.
  const elsewhere = value && place && place.region !== value.code ? place : null;
  const description = value
    ? refused
      ? undefined
      : picked && !picked.available
        ? t('loc.fullNow')
        : elsewhere
          ? t('loc.answerSays', { place: placeName(elsewhere) })
          : t('loc.chosen', { place: value.name })
    : read.isPending && !read.isError
      ? t('loc.loading')
      : note
        ? t(note === 'reset' ? 'loc.reset' : 'loc.dropped')
        : allFull
          ? t('plans.regionsFull')
          : radios || refused
            ? undefined
            : (autoNow ?? t('loc.autoHelp'));
  const choose = (v: string) => {
    if (v === LOC_AUTO) return onChange(null);
    // A location with no room is listed, never taken: whatever hands its value over, the choice stays as it was.
    if (list.some((r) => locValue(r.region) === v && !r.available)) return;
    const r = listed.get(v);
    const kept = value && locValue(value.code) === v ? value : null;
    onChange({ code: v.slice(2), name: r ? placeName(r) : (kept?.name ?? v.slice(2)), country: r?.country ?? kept?.country ?? '' });
  };
  const trigger = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLDivElement>(null);
  // A focus asked for while the field is still off (the refusal lands while the send still locks the form) waits until
  // it is on.
  const off = useFieldLock(disabled);
  const wantFocus = useRef(false);
  const focusNow = () => {
    // The picked radio (the refused place); one the re-read turned Full is off, so the first radio that is on.
    const on = Array.from(box.current?.querySelectorAll<HTMLInputElement>('input[type="radio"]') ?? []).filter((r) => !r.disabled);
    const el = radios ? (on.find((r) => r.checked) ?? on[0]) : trigger.current;
    el?.focus();
    // Taken when the document says so; a host without one (the terminal's nodes have no ownerDocument) took it with focus().
    const doc = el?.ownerDocument;
    wantFocus.current = !el || (!!doc && doc.activeElement !== el);
  };
  useEffect(() => {
    focusRef.current = focusNow;
    if (wantFocus.current && !off) focusNow();
  });
  useEffect(
    () => () => {
      focusRef.current = null;
    },
    [focusRef],
  );
  const selected = value ? locValue(value.code) : LOC_AUTO;
  const unreadDetail = read.isError ? (
    <div data-locations-unread="">
      <Stack gap={2}>
        <RowNote>{t('loc.listErr')}</RowNote>
        <Row gap={2} align="center" wrap>
          {!refusedHere(read.error) && (
            <TextButton onPress={() => void read.refetch()}>
              {t('action.tryAgain')}
            </TextButton>
          )}
          <ErrorDetails error={read.error} mode="button" />
        </Row>
      </Stack>
    </div>
  ) : null;
  const autoDetail = unreadDetail
    ?? (read.isPending && !read.isError ? <RowNote>{t('loc.loading')}</RowNote> : null)
    ?? (note ? <RowNote>{t(note === 'reset' ? 'loc.reset' : 'loc.dropped')}</RowNote> : null)
    ?? (allFull ? <RowNote>{t('plans.regionsFull')}</RowNote> : null);
  const chosenDetail = value && !refused
    ? (
        <RowNote>
          {picked && !picked.available
            ? t('loc.fullNow')
            : elsewhere
              ? t('loc.answerSays', { place: placeName(elsewhere) })
              : t('loc.chosen', { place: value.name })}
        </RowNote>
      )
    : null;
  const selectedDetail = chosenDetail && unreadDetail
    ? (
        <Stack gap={2}>
          {chosenDetail}
          {unreadDetail}
        </Stack>
      )
    : chosenDetail ?? unreadDetail ?? undefined;
  const cardOptions: ChoiceCard<string>[] = [
    {
      value: LOC_AUTO,
      name: t('loc.auto'),
      line: !allFull && !read.isError ? (autoNow ?? t('loc.autoHelp')) : undefined,
      detailWide: true,
      detail: autoDetail ?? undefined,
    },
    ...(value && !picked
      ? [{ value: locValue(value.code), name: locLabel(value), detailWide: true, detail: selectedDetail }]
      : []),
    ...list.map((r): ChoiceCard<string> => ({
      value: locValue(r.region),
      name: locLabel({ country: r.country, name: placeName(r) }),
      isDisabled: !r.available,
      cue: !r.available ? <RowNote>{t('loc.full')}</RowNote> : undefined,
      detailWide: true,
      detail: value?.code === r.region ? selectedDetail : undefined,
    })),
  ];
  return (
    <Stack gap={2}>
      {radios ? (
        <div ref={box}>
          <ChoiceCards<string> label={t('loc.label')} value={selected} onChange={choose} options={cardOptions} isDisabled={disabled} />
        </div>
      ) : (
        <>
          <Select label={t('loc.label')} value={selected} onChange={choose} options={options} description={description} isDisabled={disabled} triggerRef={trigger} />
          {unreadDetail}
        </>
      )}
    </Stack>
  );
}

/**
 * Everything a market listing says, before paying: core's listing facts, the very list the Market's inspector shows
 * (several disk groups one per line; a fact the row left out reads "Not listed"). An instant listing explains its
 * asterisk with the promise footnote; a pre-order never carries it.
 */
function WhatYouGet({ t, listing }: { t: T; listing: Listing }) {
  const st = useStrings(serverStrings);
  const items = listing.facts.map((f) => ({
    label: f.label,
    value:
      // The total storage carries a tip: part of it is set aside for swap and the system, and support changes the sizes.
      f.key === 'diskTotal' && typeof f.value === 'string' && f.value !== listingRules.NOT_LISTED ? (
        <StorageTotal value={listingRules.factText(f.value)} server={listing.name.trim() || listing.machine || ''} machine={listing.machine ?? ''} />
      ) : typeof f.value === 'string' ? (
        listingRules.factText(f.value)
      ) : (
        <ul className={s.factLines}>
          {f.value.map((line, i) => (
            <li key={i}>{line}</li>
          ))}
        </ul>
      ),
  }));
  // How the disks come set up ("RAID 0" and its tip), right after the disks, for a whole machine with two drives or more.
  const { layout } = listing;
  if (layout) {
    const at = listing.facts.findIndex((f) => f.key === 'disks');
    items.splice(at < 0 ? items.length : at + 1, 0, { label: st('row.layout'), value: <RaidValue layout={layout} server={listing.name.trim() || listing.machine || ''} machine={listing.machine ?? ''} /> });
  }
  return (
    <Disclosure title={t('story.hardwareDetails')}>
      <Facts layout="spec" items={items} />
      {listing.instant && <p className={`${s.muted} ${s.small}`}>{listingRules.instantPromise.footnote}</p>}
    </Disclosure>
  );
}

/** What a plan gives, before paying: the Plans comparison's own rows and labels for the chosen plan, in the cards' order
 *  (Computers first), as a calm spec list (one line per fact, no frame): the same look in Buy a plan and Upgrade. */
function PlanSpecs({ t, rows }: { t: T; rows: SpecRow[] }) {
  const items = rows.map((r) => ({ label: t(r.label), value: typeof r.value === 'string' ? r.value : say(t, r.value) }));
  return (
    <Disclosure title={t('co.whatYouGet')}>
      <Facts layout="spec" items={items} />
    </Disclosure>
  );
}

function OrderSummary({ t, kind, heading, days, adds, freeServer, total, warnings }: {
  t: T; kind: CheckoutKind; heading: BodyProps['heading']; days: number | null; adds: Word | null; freeServer: string | null; total?: QuoteLine; warnings?: readonly Word[];
}) {
  const tp = useStringParts(strings);
  const freeLine = freeServer && kind !== 'pay' && kind !== 'upgrade'
    ? kind === 'buy'
      ? tp('keepsFree', { server: <b>{freeServer}</b> })
      : t('mkt.keepsFree', { name: freeServer })
    : null;
  const subline = kind === 'buy'
    ? adds
      ? <>{say(t, adds)}{freeLine && <> {freeLine}</>}</>
      : freeLine
    : kind === 'pay' && heading.tail
      ? <bdi>{heading.lead}</bdi>
      : heading.tail || freeLine
        ? (
            <Stack gap={1}>
              {heading.tail && <bdi>{kind === 'upgrade' ? t('co.planRate', { rate: heading.tail }) : heading.tail}</bdi>}
              {freeLine && <bdi>{freeLine}</bdi>}
            </Stack>
          )
        : null;
  return (
    <ReceiptHead
      tone="purchase"
      icon={kind === 'rent' || kind === 'reserve' ? 'market' : kind === 'upgrade' ? 'arrow-up' : kind === 'pay' ? 'wallet' : 'hoody-virtual-server'}
      label={t(kind === 'pay' ? 'switch.server' : kind === 'upgrade' ? 'up.to' : 'co.buyLabel')}
      value={kind === 'pay' && heading.tail ? heading.tail
        : (kind === 'rent' || kind === 'reserve') && days && days > 0 && Number.isSafeInteger(days)
          ? t('mkt.matchSummary', { name: heading.lead, days })
          : heading.lead}
      meta={total && { value: cents(total.cents), label: total.label === 'mkt.bdTotal' ? t('co.firstPayment') : t(total.label, total.vars), inLedger: true }}
    >
      {(subline || (warnings && warnings.length > 0)) && (
        <Stack gap={1}>
          {subline}
          {warnings && warnings.map((w) => <bdi key={w.k}>{say(t, w)}</bdi>)}
        </Stack>
      )}
    </ReceiptHead>
  );
}

/** One stacked ledger for order breakdown, total, wallet balance and shortfall (said once with inline Add funds). */
function OrderMoney({ t, q, short, onFunds, lock }: {
  t: T; q: CheckoutQuote; short: number; onFunds: (() => void) | null; lock: boolean;
}) {
  const at = q.lines.findIndex((l) => l.strong);
  const order = at < 0 ? q.lines : q.lines.slice(0, at);
  const total = at < 0 ? null : q.lines[at]!;
  const wallet = at < 0 ? [] : q.lines.slice(at + 1);
  // Drop a single-line plan/price row when it merely repeats the total shown in the summary card above.
  const redundantSingle = order.length === 1 && !order[0]?.note && total !== null && order[0]?.cents === total.cents;
  const orderRows = redundantSingle ? [] : order;
  const toRow = (l: QuoteLine, i: number): LedgerRow => {
    const baseLabel = t(l.label, l.vars);
    const foldSaving = l.tone === 'ok' && l.note;
    return {
      id: `${l.label}-${i}`,
      label: foldSaving ? `${baseLabel} (${say(t, l.note!)})` : baseLabel,
      amount: <Money cents={l.cents} {...(l.tone === 'ok' ? { sign: '-' as const } : {})} />,
      ...(l.tone ? { tone: l.tone } : {}),
      ...(!foldSaving && l.note ? { note: say(t, l.note) } : {}),
    };
  };
  const rows: LedgerRow[] = [
    ...orderRows.map(toRow),
    ...(total ? [{ id: 'total', label: t(total.label, total.vars), amount: <Money cents={total.cents} /> }] : []),
    ...wallet.map((l, i) => toRow(l, i + orderRows.length + 1)),
    ...(short > 0
      ? [
          {
            id: 'short',
            label: t('buy.shortBy'),
            amount: <span data-short=""><Money cents={short} /></span>,
            tone: 'warn' as const,
            ...(onFunds
              ? {
                  note: (
                    <Button variant="secondary" size="sm" isDisabled={lock} onPress={onFunds}>
                      {t('addFunds')}
                    </Button>
                  ),
                }
              : {}),
          },
        ]
      : []),
  ];
  return (
    <div className={s.breakdown}>
      <Ledger label={t('co.summary')} rows={rows} />
    </div>
  );
}

/**
 * The consent box. Terms of Service and Privacy Policy are said once, in the sentence itself: a link when the page knows
 * the address, else the words. A press on a link follows it and leaves the box as it was (kit Checkbox).
 */
function Consent({ t, on, onChange, disabled }: { t: T; on: boolean; onChange: (v: boolean) => void; disabled: boolean }) {
  const tp = useStringParts(strings);
  const termsUrl = legalUrl('terms');
  const privacyUrl = legalUrl('privacy');
  const terms = termsUrl ? <Link href={termsUrl}>{t('market.legalTerms')}</Link> : t('market.legalTerms');
  const privacy = privacyUrl ? <Link href={privacyUrl}>{t('market.legalPrivacy')}</Link> : t('market.legalPrivacy');
  return (
    <div className={s.consent}>
      <Checkbox isSelected={on} isDisabled={disabled} onChange={onChange} label={tp('co.agree', { terms, privacy })} />
    </div>
  );
}

/**
 * A reservation's automatic renewal: one box, unticked, with what each renewal costs and that the card is never charged.
 * When the renewal costs other than this first payment (a setup fee or a first-term price), the sentence says "after
 * the first term", and the order confirms that price.
 */
function RenewChoice({ t, renew, onChange, disabled }: { t: T; renew: CheckoutRenew; onChange: (v: boolean) => void; disabled: boolean }) {
  const v = { count: renew.days, price: cents(renew.priceCents) };
  return <Checkbox isSelected={renew.on} isDisabled={disabled} onChange={onChange} label={t('mkt.renewLabel')} description={t(renew.differs ? 'mkt.renewAfter' : 'mkt.renewSame', v)} />;
}

function moneyRoute(kind: CheckoutKind) {
  if (kind === 'rent' || kind === 'reserve') return '/billing?view=servers';
  return kind === 'buy' ? '/billing?view=plans' : '/billing?view=wallet';
}

function renderBody({ t, onReceipt, co, state, kind, heading, subject, days, onFunds, banned, freeServer, listing, specs, handoff, term, location, stays, keptPlace }: BodyProps): ReactNode {
  const q = state.quote;
  // The standalone hand-off does not wait on the price: the footer has no Confirm while quoting or after a failed quote
  // either, so the band and its link are drawn on those steps too.
  // The live terminal sends no payment either (moneyHandoff.term.tsx): the steps with no Confirm (review, quoting, quote
  // error) say so and give the web Hub's address. Never beside a send in flight (posting, reconciling): its "nothing was
  // sent" would contradict it.
  const noSendStep = state.phase === 'review' || state.phase === 'quoting' || state.phase === 'quote_error';
  const handoffBand = handoff === null && moneyInWebHub() ? noSendStep && <MoneyHandoff to={moneyRoute(kind)} /> : handoff !== null && (
    <Band
      tone="info"
      dataAttr="handoff"
      actions={
        handoff ? (
          <LinkButton variant="primary" size="sm" href={handoff}>
            {t('co.standaloneOpen')}
          </LinkButton>
        ) : undefined
      }
    >
      {t('co.standalone')}
    </Band>
  );
  switch (state.phase) {
    case 'quoting':
      return (
        <>
          {handoffBand}
          {term}
          <Stack gap={2}><StatusLine>{t('buy.checking')}</StatusLine><Skeleton variant="rows" rows={3} /></Stack>
          {location}
        </>
      );
    case 'quote_error':
      return (
        <>
          {handoffBand}
          {term}
          <ErrorState size="sm" title={t('buy.quoteErr')} error={state.quoteError} onRetry={co.reload} retrying={co.quoteRetrying} />
          {location}
        </>
      );
    case 'banned':
      return <EmptyState size="sm" icon="lock" title={t('mkt.suspended')} body={t('band.suspendedBody')} />;
    case 'review':
    case 'posting':
    case 'reconciling': {
      if (!q) return null;
      const short = shortfall(q);
      const lock = state.phase !== 'review';
      // Buy a plan says what it adds in its plate, not in the notes; without that note the old layout stays (no new fact).
      const adds = kind === 'buy' ? (q.notes.find((w) => w.k === 'co.newServer') ?? null) : null;
      const notes = adds ? q.notes.filter((w) => w !== adds) : q.notes;
      // Plain meta notes under the ledger.
      const noteLines = notes.map((w) => ({ key: w.k, text: say(t, w) }));
      if (stays) noteLines.push({ key: 'loc.stays', text: stays });
      // Upgrade warnings (restart, one-way) sit in the summary card's detail.
      const cardWarnings = kind === 'upgrade' ? q.warnings : [];
      const bodyWarnings = kind === 'upgrade' ? [] : q.warnings;
      // A refused location is said once, by the refusal's own Band at the top: the price read that then also finds no
      // room there is the same fact (Confirm stays shut on it), not a second Band.
      const refusedLoc = !!state.notice && LOC_REFUSALS.has(state.notice.k);
      // A refused billing term is a warning too: the term picked is no longer sold, and the field moved off it.
      const refusedTerm = state.notice?.k === 'buy.termGone';
      const blocked = q.blocked && !(refusedLoc && q.blocked.k === 'loc.noRoomIn') && (
        <Band
          tone="warn"
          dataAttr="blocked" /* noDetails: the quote's own refusal to sell (a word), no rejection */
          actions={
            q.blocked.k === 'loc.mismatch' || q.blocked.k === 'loc.unread' || q.blocked.k === 'term.mismatch' || q.blocked.k === 'term.unread' ? (
              <Button variant="secondary" size="sm" onPress={co.reload}>
                {t('buy.checkAgain')}
              </Button>
            ) : undefined
          }
        >
          {say(t, q.blocked)}
        </Band>
      );
      return (
        <>
          {handoffBand}
          {state.requote !== null && (
            <Band tone="warn" dataAttr="requote" /* noDetails: the price moved (a new quote), no rejection */>
              {t('co.requoted', { total: cents(state.requote) })}
            </Band>
          )}
          {state.notice && (
            <Band tone={refusedLoc || refusedTerm ? 'warn' : 'info'} dataAttr="notice" /* noDetails: location refusal notice: NO_PAID_CAPACITY_IN_REGION is mapped to a fixed sentence naming the place; no error details to show */>
              {say(t, state.notice)}
            </Band>
          )}
          {blocked}
          <OrderSummary t={t} kind={kind} heading={heading} days={days} adds={adds} freeServer={freeServer} total={q.lines.find((line) => line.strong)} warnings={cardWarnings} />
          {term}
          {location}
          <OrderMoney t={t} q={q} short={short} onFunds={banned ? null : onFunds} lock={lock} />
          {bodyWarnings.length === 1 && <Notice level="warn">{say(t, bodyWarnings[0]!)}</Notice>}
          {bodyWarnings.length > 1 && (
            <Notice level="warn" block>
              <ul className={s.warnings}>{bodyWarnings.map((w) => <li key={w.k}>{say(t, w)}</li>)}</ul>
            </Notice>
          )}
          {specs && specs.length > 0 && <PlanSpecs t={t} rows={specs} />}
          {q.balanceCents === null && (
            <Band tone="warn" dataAttr="balance" /* noDetails: the quote holds no balance (null), not the read's rejection */>
              {t('mkt.balanceUnavailable')}
            </Band>
          )}
          {/* Everything the listing says, after the money and what to know about it: the total, the wallet and a
              shortfall are in view without scrolling, on a phone and in a small terminal too. */}
          {listing && listing.facts.length > 0 && <WhatYouGet t={t} listing={listing} />}
          {noteLines.length === 1 && <RowNote>{noteLines[0]!.text}</RowNote>}
          {noteLines.length > 1 && (
            <Stack gap={1}>
              {noteLines.map((n) => (
                <RowNote key={n.key}>{n.text}</RowNote>
              ))}
            </Stack>
          )}
          {kind === 'reserve' && co.renew && <RenewChoice t={t} renew={co.renew} onChange={co.setRenew} disabled={lock} />}
          <Consent t={t} on={state.consent} onChange={co.setConsent} disabled={lock} />
        </>
      );
    }
    case 'checking':
    case 'unknown':
      return (
        <>
          <UnknownBody t={t} co={co} state={state} kind={kind} subject={subject} days={days} banned={banned} place={keptPlace} />
          {banned && <SuspendedLine t={t} />}
        </>
      );
    case 'done':
    case 'already':
      return (
        <>
          <DoneBody show={onReceipt} t={t} state={state} kind={kind} subject={subject} />
          {banned && <SuspendedLine t={t} />}
        </>
      );
    case 'not_found':
      return (
        <>
          <OutcomeBanner
            kind="pending"
            title={t('mkt.notFoundTitle')}
            body={t('mkt.notFoundMsg')}
            onCheck={co.checkAgain}
            /* noDetails: a read-back that found nothing yet, no rejection */
          />
          {banned && <SuspendedLine t={t} />}
        </>
      );
    case 'failed':
      // The kit outcome banner: the machine's sentence, and the rejection's facts in its Details fold. Facts that say the
      // purchase may have gone through turn the whole banner pending (kit unknown-outcome rule); the footer then offers no Try again
      // (failedMayHaveGone).
      return (
        <>
          <OutcomeBanner
            kind="failed"
            title={t(kind === 'upgrade' ? 'up.notDoneTitle' : kind === 'pay' ? 'subs.payNotDoneTitle' : 'co.failedTitle')}
            body={state.failure ? say(t, state.failure.word) : undefined}
            error={state.failure?.info}
          />
          {state.failure?.ref && (
            <Facts layout="spec" columns={1} label={t('co.reference')} items={[{ label: t('co.reference'), id: state.failure.ref }]} />
          )}
        </>
      );
    default:
      return null;
  }
}

/** The suspended line beside an outcome the drawer keeps while suspended (unknown, not found, done; any kind). */
function SuspendedLine({ t }: { t: T }) {
  return (
    <Band tone="warn" dataAttr="suspended" /* noDetails: account suspension, no rejection to show */>
      {t('mkt.suspended')}
    </Band>
  );
}

/** A rent whose earlier attempt may still exist: another one only after the person says plainly they accept two. */
function RentAgain({ t, co, banned }: { t: T; co: ReturnType<typeof useCheckout>; banned: boolean }) {
  const [open, setOpen] = useState(false);
  if (banned || !co.canRentAgain) return null;
  return (
    <>
      <Button variant="secondary" isDisabled={co.locked} onPress={() => setOpen(true)}>
        {t('mkt.rentAgain')}
      </Button>
      <ConfirmDialog
        overlayId="billing-checkout-rent-again"
        isOpen={open}
        onOpenChange={setOpen}
        title={t('mkt.rentAgainTitle')}
        body={t('mkt.rentAgainBody')}
        consequenceIcons={['wallet']}
        // The most this rent may charge: the price the drawer shows, on screen at the moment of consent.
        consequences={co.state.quote ? [t('mkt.rentAgainAmount', { amount: cents(co.state.quote.chargeCents) })] : undefined}
        confirmLabel={t('mkt.rentAgainConfirm')}
        onConfirm={() => {
          setOpen(false);
          co.rentAgain();
        }}
      />
    </>
  );
}

function UnknownBody({
  t,
  co,
  state,
  kind,
  subject,
  days,
  banned,
  place,
}: {
  t: T;
  co: ReturnType<typeof useCheckout>;
  state: CheckoutState;
  kind: CheckoutKind;
  subject: string;
  days: number | null;
  banned: boolean;
  place: string | null;
}) {
  const checking = state.phase === 'checking';
  // A buy that adopted a kept request of its family: the earlier request, named in the subtitle by its own plan.
  const title = kind === 'reserve'
    ? t('mkt.indeterminateTitle')
    : kind === 'buy' && co.heldTitle
      ? t('held.unknownTitle')
      : t('co.unknownTitle', { subject: subject || t('buy.kicker') });
  // A remembered reservation of another term than this drawer's (core holds the offer on any term's hold) is named by its
  // term, here and in the Start a new purchase confirm that would stop tracking it: never just "the earlier reservation".
  const otherTerm = (shown: ReserveNewShown | null): string | null =>
    shown && 'held' in shown && shown.held.days !== (days === null ? null : String(days)) ? shown.held.days : null;
  const heldTerm = kind === 'reserve' ? otherTerm(co.reserveNewShown()) : null;
  const body =
    kind === 'reserve'
      ? heldTerm
        ? t('mkt.indeterminateReserveTerm', { days: heldTerm })
        : t('mkt.indeterminateReserve')
      : kind === 'rent'
        ? t('mkt.indeterminateRent')
        : t('co.unknownBody');
  const resend = kind !== 'rent' && !banned && co.canResend;
  // What the last Check again found, as one line of words.
  const found =
    [
      state.stillUnknown ? t('co.stillUnknown') : '',
      co.match ? t(kind === 'rent' ? 'co.checkRented' : 'mkt.reserveMatch', { summary: kind === 'rent' ? '' : t('mkt.matchSummary', { name: subject, days: days ?? '' }) }) : '',
    ]
      .filter(Boolean)
      .join(' ') || null;
  return (
    <>
      <OutcomeBanner
        kind="pending"
        title={title}
        body={body}
        // What the last Check again found: the banner's status region, so it is read aloud; empty while a check runs.
        result={checking ? null : found}
      />
      {/* Plain meta note for what the resend in the footer may charge. */}
      {resend && (
        <div data-resend="">
          <RowNote>
            {/* A kept reservation that asked for auto-renew: the sentence says it asks again, at the price it carries. */}
            {state.retryIn > 0 ? <RetryIn s={state.retryIn} /> : <ResendHint what={{ maxCents: co.resendMax, place, renew: kind === 'reserve' ? co.resendRenew : null }} />}
          </RowNote>
        </div>
      )}
      {/* The no-Web-Locks Band below says the same as a noLocks notice, and more: one fact, one Band. */}
      {/* A rent whose Check again saw an active rental: the found line above already says co.checkRented. */}
      {state.notice && !checking && !(co.reserveNoLocks && state.notice.k === 'noLocks') && !(co.match && kind === 'rent' && state.notice.k === 'co.checkRented') && (
        <Band tone="info" dataAttr="notice">
          {say(t, state.notice)}
        </Band>
      )}
      {/* No Web Locks: this browser can neither send the kept reservation again nor start a new one. */}
      {co.reserveNoLocks && !checking && (
        <Band tone="info" dataAttr="nolocks">
          {t('mkt.reserveNoLocks')}
        </Band>
      )}
    </>
  );
}

function DoneBody({ t, state, kind, subject, show }: { show?: ShowReceipt; t: T; state: CheckoutState; kind: CheckoutKind; subject: string }) {
  const r = state.result;
  const already = state.phase === 'already';
  const when = r?.at ? new Date(r.at) : null;
  const date = when && !Number.isNaN(when.getTime()) ? formatDate(when) : null;
  const until = r?.until ? new Date(r.until) : null;
  const untilText = until && !Number.isNaN(until.getTime()) ? formatDate(until) : null;
  const readyBy = r?.readyBy ? new Date(r.readyBy) : null;
  const readyText = readyBy && !Number.isNaN(readyBy.getTime()) ? formatDate(readyBy) : null;
  const failed = !!r?.setupFailed;
  const ref = r?.ref || state.failure?.ref;
  const title = failed
    ? t(kind === 'upgrade' ? 'up.failedTitle' : kind === 'pay' ? 'subs.payFailedTitle' : 'buy.failedTitle')
    : already
      ? t('buy.alreadyTitle')
      : kind === 'buy'
        ? t('co.done.buy', { plan: subject })
        : kind === 'pay'
          ? t('subs.payDoneTitle')
          : kind === 'upgrade'
            ? t('up.doneTitle')
            : kind === 'rent'
              ? t('mkt.rentedTitle')
              : t('mkt.reservedTitle');
  // The same confirmed debit as the receipt below. A replay is never treated as new spending.
  const amount = r?.chargedCents;
  const recorded = useRef(false);
  useEffect(() => {
    if (state.phase !== 'done' || amount == null || recorded.current || !show) return;
    recorded.current = true;
    show({ detail: title, amount: cents(amount) });
  }, [show, state.phase, title, amount]);
  if (failed) {
    const failedBody = ref
      ? r?.chargedCents == null
        ? t('co.setupFailedNoAmount')
        : t('co.setupFailed', { amount: cents(r.chargedCents) })
      : r?.chargedCents == null
        ? t('co.setupFailedNoAmountNoRef', { time: when && !Number.isNaN(when.getTime()) ? formatDateTime(when) : t('co.timeUnknown') })
        : t('co.setupFailedNoRef', {
            amount: cents(r.chargedCents),
            time: when && !Number.isNaN(when.getTime()) ? formatDateTime(when) : t('co.timeUnknown'),
          });
    return (
      <div className={s.outcomeBody} data-outcome="failed">
        <OutcomeBanner kind="failed" title={title} body={failedBody} /* noDetails: setup failure has its own reference below */ />
        {ref && <Facts layout="spec" columns={1} label={t('co.reference')} items={[{ label: t('co.reference'), id: ref }]} />}
      </div>
    );
  }
  const chargeLine =
    r?.chargedCents == null
      ? already
        ? t('buy.alreadyBodyNoAmount')
        : date
          ? t('co.chargedUnknown', { date })
          : t('co.chargedUnknownNoDate')
      : already
        ? date
          ? t('buy.alreadyBody', { date, amount: cents(r.chargedCents) })
          : t('buy.alreadyBodyNoDate', { amount: cents(r.chargedCents) })
        : date
          ? t('co.charged', { amount: cents(r.chargedCents), date })
          : t('co.chargedNoDate', { amount: cents(r.chargedCents) });
  const followLine =
    !already && kind === 'rent' && untilText
      ? t('mkt.rentedMsg', { date: untilText })
      : !already && kind === 'reserve'
        ? (readyText ? t('mkt.readyBy', { date: readyText }) : t('mkt.reservedMsg'))
        : (kind === 'buy' || kind === 'upgrade' || kind === 'pay') && ((!already && untilText) || (kind === 'buy' && r?.place))
          ? t(kind === 'buy' && r?.place ? (!already && untilText ? 'co.paidUntilIn' : 'loc.in') : 'co.paidUntil', {
              date: untilText ?? '',
              place: r?.place ? placeName(r.place) : '',
            })
          : null;
  return (
    <div className={s.outcomeBody} data-outcome={already ? 'already' : 'done'}>
      <ReceiptHead
        icon="check-circle"
        label={t('co.summary')}
        value={<span role="heading" aria-level={3}>{title}</span>}
      >
        <Stack gap={1}>
          <bdi>{chargeLine}</bdi>
          {followLine && <bdi>{followLine}</bdi>}
        </Stack>
      </ReceiptHead>
    </div>
  );
}

/** The footer reason line's id: one checkout drawer is open at a time. */
const REASON_ID = 'billing-checkout-reason';

/** The review steps' footer, as the kit Drawer's structured parts. */
interface StructuredFoot {
  /** The reason line (undefined: none): the Drawer draws it at the footer's start, on a phone on its own row. */
  reason?: ReactNode;
  reasonIcon?: 'info';
  outcome?: ReactNode;
  primary: ReactNode;
  /** Cancel's label. */
  cancel: string;
}

/** The steps whose footer is the review's: Cancel and Confirm, with the reason line. */
const reviewStep = (phase: string): boolean => phase === 'review' || phase === 'quoting' || phase === 'quote_error';

interface ReviewFooterProps {
  t: T;
  co: ReturnType<typeof useCheckout>;
  /** Confirm is off (confirmFooter: a suspension or a closed gate). */
  disabled: boolean;
  /**
   * Why Confirm is off, shown in the footer; null when it can act, while quoting, or when the review
   * body says it (a Band, the shortfall line).
   */
  reason: Word | null;
  /**
   * Why Confirm cannot act (confirmFooter's `why`), said by the reasoned Confirm whether the footer line or the review
   * body shows it; null when it can act or has nothing to name (the quote is coming).
   */
  why: Word | null;
  confirmLabel: string;
  total?: QuoteLine;
}

/** The review, quoting and quote_error footer: the reason line, Cancel and Confirm. */
function reviewFooter({ t, co, disabled, reason, why, confirmLabel, total }: ReviewFooterProps): StructuredFoot {
  return {
    reason: reason ? <span id={REASON_ID}>{say(t, reason)}</span> : undefined,
    reasonIcon: 'info',
    outcome: total ? <PanelHint>{t(total.label, total.vars)} <Money cents={total.cents} /></PanelHint> : undefined,
    cancel: t('action.cancel'),
    // A Confirm that cannot act for a reason it can name stays reachable and says it (the kit ReasonButton has no
    // action: only the Button below sends). With nothing to name (the quote is coming) it is plainly disabled.
    primary: why ? (
      <ReasonButton variant="primary" actionId="billing-checkout-confirm" reason={say(t, why)}>
        {confirmLabel}
      </ReasonButton>
    ) : (
      <Button variant="primary" isDisabled={disabled} aria-describedby={reason ? REASON_ID : undefined} onPress={co.confirm}>
        {confirmLabel}
      </Button>
    ),
  };
}

interface FooterProps {
  t: T;
  co: ReturnType<typeof useCheckout>;
  state: CheckoutState;
  kind: CheckoutKind;
  days: number | null;
  keptPlace: string | null;
  onClose: () => void;
  banned: boolean;
  computers: ReturnType<typeof usePlace>;
  support: ReturnType<typeof usePlace>;
  /** See BodyProps.handoff: when set, the footer has no Confirm. */
  handoff: string | null;
  /** An upgrade's Pay now after a refusal for its ended period (CheckoutFailure.action 'pay'); null for any other kind. */
  onPay: (() => void) | null;
}

function renderFooter({ t, co, state, kind, days, keptPlace, onClose, banned, computers, support, handoff, onPay }: FooterProps): ReactNode {
  // The standalone Hub: no Confirm at all; the body's hand-off band (review, quoting, quote error) says why and links
  // to the served Hub.
  // The live terminal likewise (moneyHandoff.term.tsx).
  if ((handoff !== null || moneyInWebHub()) && (state.phase === 'review' || state.phase === 'quoting' || state.phase === 'quote_error')) return <DrawerCancel label={t('action.cancel')} />;
  switch (state.phase) {
    case 'posting':
    case 'reconciling':
      return (
        <span className={s.footerLock} role="status" /* reason: footer line while a send is in flight, the drawer is locked */>
          <Icon name="lock" size="sm" />
          {t('mkt.posting')}
        </span>
      );
    case 'checking':
    case 'unknown': {
      const checking = state.phase === 'checking';
      const resend = kind !== 'rent' && !banned && co.canResend;
      const reserveNew = kind === 'reserve' || resend ? !banned && co.canReserveNew : false;
      const otherTerm = (shown: ReserveNewShown | null): string | null =>
        shown && 'held' in shown && shown.held.days !== (days === null ? null : String(days)) ? shown.held.days : null;
      return (
        <>
          <Button variant="secondary" chip={false} isDisabled={checking} disabledReason={checking ? t('ret.checking') : undefined} onPress={onClose}>
            {t('action.close')}
          </Button>
          {!checking && <RentAgain t={t} co={co} banned={banned} />}
          {reserveNew && (
            <ReserveNew
              prepare={co.reserveNewShown}
              onStart={co.reserveNew}
              busy={checking || co.locked}
              termOf={otherTerm}
            />
          )}
          {resend && (
            <Resend
              overlayId="billing-resend-checkout"
              chargeOf={(sh) => ({ maxCents: sh?.maxCents ?? null, place: keptPlace, renew: sh?.renew ?? null })}
              busy={checking}
              countdown={state.retryIn}
              countdownInLabel={false}
              prepare={co.resendShown}
              onSend={co.resend}
            />
          )}
          <Button variant="primary" icon="reload" busy={checking} onPress={co.checkAgain}>
            {t('buy.checkAgain')}
          </Button>
        </>
      );
    }
    case 'done':
    case 'already': {
      const setupFailed = !!state.result?.setupFailed;
      return (
        <>
          <Button variant="secondary" chip={false} onPress={onClose}>
            {t('action.done')}
          </Button>
          {setupFailed && support ? (
            <Button variant="primary" onPress={support.open}>
              {t('co.contactSupport')}
            </Button>
          ) : kind !== 'reserve' && computers ? (
            <Button variant="primary" onPress={computers.open}>
              {t('buy.viewServers')}
            </Button>
          ) : null}
        </>
      );
    }
    case 'failed':
      return (
        <>
          <Button variant="secondary" chip={false} onPress={onClose}>
            {t('action.close')}
          </Button>
          {/* A fresh review only after a definite failure: beside a banner that says it may have gone through, a new
              purchase could charge twice. An upgrade refusal says its own way on instead (failedNext). */}
          {failedNext(state, onPay !== null) === 'pay' && onPay ? (
            <Button variant="primary" isDisabled={banned} onPress={onPay}>
              {t('subs.payNow')}
            </Button>
          ) : failedNext(state, onPay !== null) === 'again' ? (
            <Button variant="primary" isDisabled={banned} onPress={co.again}>
              {t('action.tryAgain')}
            </Button>
          ) : null}
        </>
      );
    case 'not_found':
      return (
        <>
          <Button variant="secondary" chip={false} onPress={onClose}>
            {t('action.close')}
          </Button>
          <RentAgain t={t} co={co} banned={banned} />
          {!co.rentHeld && !banned && (
            <Button variant="secondary" onPress={co.startOver}>
              {t('mkt.recoverNew')}
            </Button>
          )}
        </>
      );
    default:
      return (
        <Button variant="secondary" chip={false} onPress={onClose}>
          {t('action.close')}
        </Button>
      );
  }
}
