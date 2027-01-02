import { ReceiptHead } from './ReceiptHead';
// The Checkout drawer: the one place money leaves the wallet for a plan, a payment, an upgrade, a rental or a
// reservation. It is the only drawer that locks while a charge is in flight (x, Esc and the scrim do nothing), and
// an outcome that is unknown is "it may already have gone through": Check again only reads, and the kept request is
// sent again only through the separate, confirmed "Send the same request again" (never a new key). Review, consent
// and the shortfall step are all here; the state machine is
// checkout-logic.ts, the quotes and the send are hub-core's.
import { useDefaultPoolOthers, useFreePlanStatus, commerceRules, isStandalone, listingRules, servedHubUrl, useCore } from '@core';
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
  ErrorState,
  Facts,
  FaqLink,
  SignText,
  IdChip,
  Ledger,
  type LedgerRow,
  Link,
  LinkButton,
  Notice,
  Outcome,
  OutcomeBanner,
  PanelHint,
  PurchaseChoices,
  ReasonButton,
  ReasonLine,
  Row,
  RowNote,
  Skeleton,
  Stack,
  StateBody,
  StatusLine,
  formatDate,
  formatDateTime,
  formatMemory,
  formatStorage,
  useGo,
  usePathname,
  useSearch,
  useSearchParam,
  useStringParts,
  useStrings,
} from '@kit';
import type { ShowReceipt } from './Receipt';
import { type ReactNode, type RefObject, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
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
  useCodeOpen,
  endResume,
  purchaseChanged,
  useBalance,
  useCheckout,
  useListing,
  usePlanRegions,
  resumeRegion,
  takeResumeRegion,
  forgetResumeRegion,
  resumeTerm,
  takeResumeTerm,
  forgetResumeTerm,
  plansChanged,
  usePlans,
  useServerKinds,
  useSubs,
  useUnknownCheckouts,
  useUsage,
} from '../data';
import { type CheckoutKind, type CheckoutQuote, type CheckoutState, type QuoteLine, canClose, confirmFooter, failedNext, planInSubtitle, quoteMoved, shortfall, walletOutdated } from '../checkout-logic';
import movedStrings from './ExtendDialog.strings.en.json';
import type { CheckoutRenew, Listing, ReserveNewShown } from '../data';
import { type SpecRow, cents, heldRef, pickHeld, subByWholeId, subHandleShared, subHandleShort, subPlaceName, freeName, hostLabel, planByHandle, planCard, planNow, planRows, saleSaid, subHandle, termName, upgradeAi, upgradeCandidates, validPlan } from '../logic';
import { placeName } from '../plans-regions';
import { afterBuying, closeTo } from '../getserver/offers.pure';
import { splitMaker } from '../lineup/Rack';
import { spotName } from '../lineup/words';
import type { Bought } from '../order/Included';
import { upgradeMonth, type UpgradeOf } from '../order/upgrade.pure';
import { ORDER, OrderArt, OrderBody, OrderDone, type OrderAdds, type OrderSale, type OrderTerm, orderWindow, type RenewOff, type Setup, useSetup } from '../order/Order';
import orderStrings from '../order/strings.en.json';
import { useListings } from '../servers/data';
import { withoutCode, type Listing as MachineRow } from '../servers/logic';
import { codeSaid } from '../lineup/words';
import lineupStrings from '../lineup/strings.en.json';
import { codesKnown, readyWords } from '../codes/lowers';
import codeStrings from '../codes/strings.en.json';
import { links as computersLinks } from '../../computers/links';
import { subPlace, tierOf } from '../logic';
import { CodeField } from './CodeField';
import { links, returnPath, viewOf } from '../links';
import { usePlace } from '../pagelinks';
import type { RawPlan, RawSub, Resources, Word } from '../types';
import { pageFaq } from '../faq';
import { BandView } from './Bands';
import { Band, Money, type T, say } from './Bits';
import { fundsSubtitle } from './Bits.pure';
import { useFunds } from './Funds';
import { LostAnswer } from '@kit/states/LostAnswer';
import { LostAnswerCheck } from '@kit/states/LostAnswerFoot';
import { Resend, ResendNote } from './Resend';
import { ReserveNew } from './ReserveNew';
import { legalUrl } from './legal';
import { BuyDone, BuyItem, BuyPay, paidLater } from './BuyPlan';
import buyStrings from './buy.strings.en.json';
import { LOC_REFUSALS, type LocChoice, LocationAtCheckout, LocationField, type LocationFieldProps } from './LocationField';
import { PlanTable } from './PlanTable';
import { TermField } from './TermField';
import { useCannotBuy } from './MayBuy';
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
/** The steps in which this drawer's request is out, or may have gone through. */
const SENT_PHASES = new Set<string>(['posting', 'reconciling', 'checking', 'unknown', 'not_found']);
const isKind = (v: string | undefined): v is CheckoutKind => !!v && KINDS.has(v);

/** Mounts the drawer when the URL asks for one (?checkout=buy|pay|upgrade|rent|reserve). */
export function CheckoutDrawer({ t, banned, onReceipt }: { t: T; banned: boolean; onReceipt?: ShowReceipt }) {
  const q = useSearch();
  const go = useGo();
  const kind = q.checkout;
  const behind = useContext(BandView);
  if (!isKind(kind)) return null;
  // Back to the link's own page, else to what the drawer opened over: the plans, or the view of Billing its address names.
  const from = returnPath(q.from) ?? (behind === 'plans' ? links.view('plans') : q.view ? links.view(viewOf(q.view)) : links.billing);
  // The drawer has asked by then (its `guardParams`), or the checkout is over.
  // Paying for a server one has closes to where it was pressed, a new or a larger server always to Plans.
  const close = () => go(kind === 'pay' ? from : closeTo(from, { plan: q.plan, machine: kind === 'rent' || kind === 'reserve' }), { replace: true, gone: true });
  // After a purchase: never back into "Get a server", which would offer the next one.
  const bought = () => go(afterBuying(from) ?? links.billing, { replace: true, gone: true });
  return (
    <Resolver
      onReceipt={onReceipt}
      key={`${kind}:${q.plan ?? ''}:${q.exact === 'true' ? 'exact' : ''}:${q.sub ?? ''}:${q.item ?? ''}:${q.held ?? ''}`}
      t={t}
      kind={kind}
      plan={q.plan ?? null}
      exact={q.exact === 'true'}
      planFamily={q.family || null}
      saleShown={q.sale === 'true'}
      sub={q.sub ?? null}
      item={q.item ?? null}
      days={Number(q.days) || null}
      check={q.check === 'true'}
      term={Number(q.term) || null}
      heldRef={q.held || null}
      banned={banned}
      region={q.region || null}
      onClose={close}
      onBought={bought}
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
  /** The plan (family id) an exact link's version is of (planByHandle). */
  planFamily: string | null;
  /** The link was pressed at a discount code's price. */
  saleShown: boolean;
  sub: string | null;
  item: string | null;
  days: number | null;
  check: boolean;
  /** Buy a plan: the billing term (months) the link asks for; used while the plan sells it, else its first term. */
  term: number | null;
  /** A kept request's fingerprint (heldRef), from a kept-request band: the drawer is about that request only. */
  heldRef: string | null;
  banned: boolean;
  /** Buy a plan: the location (region code) chosen before the drawer opened. */
  region: string | null;
  onClose: () => void;
  /** Closes the drawer once the purchase is done. */
  onBought: () => void;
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
  /** The line before a free-form footer. */
  outcome?: ReactNode;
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
function Resolver({ t, onReceipt, kind, plan, exact, planFamily, saleShown, sub, item, days, check, term: askedTerm, heldRef: ref, banned: pageBanned, region: askedRegion, onClose, onBought }: ResolverProps) {
  const tb = useStrings(buyStrings);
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
  // A limited access key that may not buy this: said in the footer from the start, never only after the press.
  const cannot = useCannotBuy(market ? 'machine' : kind === 'pay' ? 'pay' : 'plan');
  const needPlans = kind === 'buy' || kind === 'upgrade';
  const needSub = kind === 'pay' || kind === 'upgrade';
  const loading = (needPlans && plans.isPending) || (needSub && subs.isPending) || (market && listing.isPending);
  // This drawer's purchase is out, its outcome is not known, or it went through (or the kept one it sent again): a list
  // read that fails now, in the background or after the success, takes neither "Paying" nor the receipt away. It is no
  // longer about whether the offer can be shown, and an emptied target would reset the purchase machine.
  const [sent, setSent] = useState(false);
  const failed = !sent && ((needPlans && plans.isError) || (needSub && subs.isError) || (market && listing.isError));

  // An exact link: that version or none; any other: the first entry whose id or family is the handle.
  // The list read again under the open drawer may hold another version of the plan (a discount code used or over).
  const lastPlan = useRef<RawPlan | null>(null);
  const planRec = needPlans ? planNow(lastPlan.current, planByHandle(plans.data, plan, exact, planFamily), plans.data, sent) : null;
  useEffect(() => {
    if (planRec) lastPlan.current = planRec;
  }, [planRec]);
  // The subscription by the link's whole id only: a later read never retargets this drawer, and a subscription that
  // leaves the list is gone.
  const listedSub = needSub ? subByWholeId(subs.data?.subs, sub) : null;
  // Once this drawer sent, the list read after the payment may come without it (not read whole): the purchase is still
  // about the one it was opened for, so "Paying" and the receipt stay.
  const openedSub = useRef(listedSub);
  if (listedSub) openedSub.current = listedSub;
  const subRec = listedSub ?? (sent && openedSub.current?.id === sub ? openedSub.current : null);
  // Paying for a server whose auto-renew is off: the switch for it stays in the window once it is turned on here.
  const renewSeen = useRef<string | null>(null);
  if (kind === 'pay' && subRec?.auto_renew === false) renewSeen.current = subRec.id;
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
  /** The link's location until it was put in the field, or the person chose one there. */
  const regionAsk = useRef(askedRegion);
  // Why the field is back on Automatic without the person choosing it: the choice left the list ('dropped'), or the one
  // made before Add funds has no room any more ('reset'). The field says so.
  const [locNote, setLocNote] = useState<'dropped' | 'reset' | null>(null);
  // A page that sends no payment (the one-file Hub, the terminal) has no Confirm: the purchase is made in the web Hub,
  // and so is its location. No choice is offered here (it could not be carried there); the list says how many there are.
  const handsOff = isStandalone() || moneyInWebHub();
  const regionsRead = usePlanRegions(kind === 'buy' && ready && chosen ? chosen.id : null);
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
  // The address follows a term picked here; the one the link came with is where a refused pick goes back to.
  const [termCame, setTermCame] = useState<number | null>(null);
  const termMonths = kind !== 'buy' ? null : sells(termPick) ? termPick : sells(askedTerm) ? askedTerm : sells(termCame) ? termCame : (planTerms[0]?.termMonths ?? null);
  // A machine's own row (its prices per term, its days after the term) and the term picked in this window.
  const rows = useListings();
  const machine = market ? (rows.data?.listings.find((x) => x.id === (lst?.id ?? item)) ?? null) : null;
  // Joined drives (RAID 0) can lose everything, and that has to be said before the payment (order/drives.pure). Nothing read
  // about them: no payment. Read, but the supplier gives no number: a box of its own, ticked for this machine only.
  const drivesUnread = market && !!lst && lst.drivesKnown === undefined;
  const drivesUnlisted = market && !!lst && lst.drivesKnown === false;
  const [drivesTicked, setDrivesTicked] = useState<string | null>(null);
  const drivesFor = lst ? `${lst.kind}:${lst.id}` : null;
  const drivesAgreed = drivesFor !== null && drivesTicked === drivesFor;
  // What the window's other steps call it (Add funds, an unknown outcome): the list's name, as in the head.
  const called = (ORDER && machine?.cpu && splitMaker(machine.cpu).model) || subject;
  const [daysPick, setDaysPick] = useState<number | null>(null);
  const marketDays = market ? (daysPick ?? days ?? lst?.terms[0] ?? null) : null;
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
        days: marketDays,
      }
    : null;

  const co = useCheckout(kind, target, subject || title);
  // A buy that adopted its family's kept request names that request's own plan (it may be another version or title
  // than the one opened), never the plan just clicked. A label only: what is held and sent is the adopted request.
  const heldTitle = kind === 'buy' ? co.heldTitle : null;
  // This drawer, or the card its link was pressed on, showed the plan at a code's price: once the list no longer has it,
  // the normal price is said to be one.
  const [saleSeen, setSaleSeen] = useState(saleShown);
  const onSale = kind === 'buy' ? !!chosen?.sale : kind === 'rent' && !!machine?.terms.some((x) => x.code);
  useEffect(() => {
    if (onSale) setSaleSeen(true);
  }, [onSale]);
  // Where the window says that the sale is over, the box that opened ticked by itself is asked. One the person ticked stays.
  const saleOver = (kind === 'buy' ? !!chosen : kind === 'rent' && !!machine) && saleSeen && !onSale && !heldTitle;
  const tickedItself = co.state.phase === 'review' && co.state.consent && co.state.asks === undefined;
  useLayoutEffect(() => {
    if (saleOver && tickedItself) co.setConsent(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- co is new in every render; what it does here is not
  }, [saleOver, tickedItself]);
  // The reduced amount as it was agreed to, with the normal one: the receipt says both, though the list has only the
  // normal plan once the code is used.
  const agreedSale = useRef<{ paid: number; list: number } | null>(null);
  const shownSubject = heldTitle ?? called;
  const usage = useUsage();
  const kinds = useServerKinds();
  const { status } = useFreePlanStatus();
  const freeServer = status && (status.policy === 'legacy' || status.holding) && !usage.isError && !kinds.isError ? freeName(usage.data, kinds.data ?? {}, kinds.placements) : null;
  // A rented server goes into the account's default pool: said only when somebody else is in it.
  const poolOthers = useDefaultPoolOthers(market);
  const poolNote = market && poolOthers ? t('mkt.poolOthers', { count: poolOthers }) : null;
  const { state } = co;
  const isFinished = state.phase === 'done' || state.phase === 'already' || held === 'done';
  const isSent = isFinished || SENT_PHASES.has(state.phase);
  useEffect(() => {
    setSent(isSent);
  }, [isSent]);
  const go = useGo();
  // What the person chooses in the window takes the place of what its link asked for, so a reload, or a copied address, opens
  // the same order at the same price, never the link's longer and dearer term.
  const write = { term: useSearchParam('term')[1], days: useSearchParam('days')[1], region: useSearchParam('region')[1] };
  const keepInAddress = (name: keyof typeof write, value: string | null) => write[name](value ?? undefined, { replace: true, keepScroll: true });
  const pickTerm = (m: number) => {
    // An address that isn't this window's own last pick came with a link.
    if (termPick === null || termPick !== (askedTerm ?? 1)) setTermCame(askedTerm);
    setTermPick(m);
    setTermNote(null);
    keepInAddress('term', m > 1 ? String(m) : null);
  };
  // Other days in the address of a window that stands (another link to the same machine): chosen anew, over the earlier pick.
  const daysAsked = useRef(days);
  useLayoutEffect(() => {
    if (daysAsked.current === days) return;
    daysAsked.current = days;
    if (daysPick === days) return;
    setDaysPick(null);
    co.clearPlan();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- co is new in every render; what it does here is not
  }, [days, daysPick]);
  // An upgrade refusal only a fresh read can settle (not an upgrade, the plan gone, the paid period over): the subscriptions and plans are
  // read again, so the page behind says what is true now.
  const reread = state.phase === 'failed' && state.failure?.action === 'reread';
  const { refetch: refetchSubs } = subs;
  const { refetch: refetchPlans } = plans;
  useEffect(() => {
    if (!reread) return;
    void refetchSubs();
    void refetchPlans();
  }, [reread, refetchSubs, refetchPlans]);
  // The plan version was refused (at the purchase, its price read or its locations): what this account can buy, and at
  // which price, has changed, so the plans are read again. Another version of the plan is then priced anew.
  const regionsError = regionsRead.error as { code?: unknown } | null;
  const planRefusal =
    state.notice?.k === 'buy.updated'
      ? state.notice
      : state.phase === 'quote_error' && state.quoteError?.code === 'PLAN_NOT_AVAILABLE'
        ? state.quoteError
        : regionsError?.code === 'PLAN_NOT_AVAILABLE'
          ? regionsError
          : null;
  useEffect(() => {
    if (planRefusal) void refetchPlans();
  }, [planRefusal, refetchPlans]);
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
  const consentBox = useRef<HTMLDivElement>(null);
  // A step takes the pressed button away. The focus goes to the window itself then, never on to its Close: a second Enter
  // would shut "This may have gone through" before anybody read it.
  const stepBody = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!ORDER) return;
    const active = document.activeElement;
    if (!active || active === document.body) stepBody.current?.closest<HTMLElement>('[role="dialog"]')?.focus({ preventScroll: true });
  }, [state.phase]);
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
  // there; else the field stays on Automatic and says the choice was reset. Asked once: the record keeps a location still
  // offered for the "payment received" notice only, whose button leads to it again.
  const resumeFamily = kind === 'buy' && !handsOff && !heldTitle ? (chosen?.family_id ?? null) : null;
  // What waits for another version of this plan that is on sale too is that purchase's: left alone here.
  const otherVersions = (plans.data ?? []).filter((p) => p.family_id === family && p.id !== chosen?.id).map((p) => p.id);
  useEffect(() => {
    if (!resumeFamily || !choosingLoc || regionsRead.isFetching || regionsRead.isError || !regionsRead.data) return;
    const kept = resumeRegion(resumeFamily, otherVersions);
    // The location the link carries (chosen in "Get a server"), once per opening; one kept from Add funds is newer.
    const code = kept || regionAsk.current;
    regionAsk.current = null;
    if (!code) return;
    const r = regionsRead.data.find((x) => x.region === code && x.available);
    if (kept && r) takeResumeRegion(resumeFamily, otherVersions);
    else if (kept) forgetResumeRegion(resumeFamily, otherVersions);
    if (loc) return;
    // The person's own earlier choice, so it opens as a choice made here does. A place that is gone (above) is none.
    if (r) {
      co.clearPlan();
      setLoc({ code, name: placeName(r), country: r.country });
      if (kept) keepInAddress('region', code);
    } else setLocNote(kept ? 'reset' : 'dropped');
    // eslint-disable-next-line react-hooks/exhaustive-deps -- co is new in every render; what it does here is not
  }, [resumeFamily, choosingLoc, loc, regionsRead.isFetching, regionsRead.isError, regionsRead.data]);
  // Back from Add funds: the billing term chosen before leaving is offered again while the plan still sells it; else the
  // field stays on the plan's first term and says the choice was reset. Asked once: the record keeps a term still sold for
  // the "payment received" notice only, which names it until the purchase went through, also after a reload.
  const termsKnown = planTerms.length > 0;
  useEffect(() => {
    if (!resumeFamily || !choosingLoc || !termsKnown) return;
    const m = resumeTerm(resumeFamily, otherVersions);
    if (m === null) return;
    if (sells(m)) takeResumeTerm(resumeFamily, otherVersions);
    else forgetResumeTerm(resumeFamily, otherVersions);
    if (termPick !== null) return;
    if (sells(m)) {
      co.clearPlan();
      pickTerm(m);
    } else setTermNote('reset');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resumeFamily, choosingLoc, termsKnown, termPick]);
  // Another term in the address of a window that stands: the person's own choice, like one made in the field, so its price
  // is no "price changed". A term that changes for any other reason still asks again, and so does one the plan doesn't sell:
  // the window falls back to the first term then, which nobody chose, and says so. A term picked in the field stands over
  // the address. A layout effect: it goes before the new price is taken in.
  const termSeen = useRef({ asked: askedTerm, months: termMonths, sold: sells(askedTerm) });
  useLayoutEffect(() => {
    const was = termSeen.current;
    termSeen.current = { asked: askedTerm, months: termMonths, sold: sells(askedTerm) };
    if (was.months === null || termMonths === null || sells(termPick)) return;
    if (was.asked === askedTerm) {
      // The plan sells the address's term after all (a fresh list): "no longer offered" isn't true any more. It stays where
      // the window came back to that term because the one picked in the field was refused.
      if (!was.sold && termMonths === askedTerm) setTermNote(null);
    } else if (askedTerm !== null && !sells(askedTerm)) setTermNote('reset');
    else {
      setTermNote(null);
      // The same months (from a term it doesn't sell to the first one): no new price is read, so what is asked stays asked.
      if (was.months !== termMonths) co.clearPlan();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- co is new in every render; what it does here is not
  }, [askedTerm, termMonths]);
  // A kept request's location in words (the list's name for its code; the code itself when the list no longer has it).
  const placeOfCode = (code: string | null | undefined): string | null =>
    code ? placeName(regionsRead.data?.find((r) => r.region === code) ?? { region: code, country: '', city: '' }) : null;
  const fundsUi = useFunds(t, () => setFunds(false), t('co.backToCheckout'), fundsNeed, banned, { subject: called || undefined, subtitleShown: true, open: funds,
    // This purchase waits from the press that asks for its payment. Add funds opened and left unsent, or refused, keeps nothing
    // of it, and the purchase that waited before stays as it is.
    onSend: () => markResume(kind, target, subject || title) });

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
              (kind !== 'upgrade' || !plan || u.target.item === plan || u.target.askedPlan === plan)),
      );
  // Named by fingerprint, the drawer never falls to another server's checkout: when the named kept request is gone
  // (settled since: Check again says so) or the handle resolves to a server other than the request's own, it stays on
  // that request. A request of the server the handle names keeps the ordinary drawer, which restores it by its key.
  // Only once the fingerprints are known: the band's automatic Check again must not run on no entry.
  // A plan in the link that is not the named request's own (a buy or upgrade) is a mismatch too, so the ordinary
  // drawer never opens another plan's checkout under the fingerprint.
  // Not once this drawer's own purchase ended: core drops the kept request on that answer, so its fingerprint names
  // nothing any more, and the receipt (or a failed setup) is what there is to show.
  const refMismatch =
    byRef !== null &&
    !isFinished &&
    refsReady &&
    !namedNone &&
    (!heldEntry ||
      (needSub && !!subRec && subRec.id !== heldEntry.target.subId) ||
      (needPlans && !!plan && heldEntry.target.item !== plan && heldEntry.target.askedPlan !== plan && (exact || heldEntry.target.familyId !== plan)));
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
        if (r.check === 'done') {
          purchaseChanged(kind, balanceRead, subs, market ? null : heldEntry?.target.subId);
          endResume(kind, market ? { item } : heldEntry?.target);
        }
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

  // ── The window's own look on the web (order/Order.tsx) ──
  const to = useStrings(orderStrings);
  const wl = useStrings(lineupStrings);
  const wc = useStrings(codeStrings);
  const tm = useStrings(movedStrings);
  const codeOpen = useCodeOpen();
  const setup = useSetup(state.phase === 'done' || state.phase === 'already', state.result);
  // The server just bought: its first computer goes on it.
  const boughtOn = (state.result?.sub ? subs.data?.subs.find((x) => x.id === state.result?.sub)?.server_id : null) ?? state.result?.serverId ?? null;
  // A machine is called what the page's list calls it: its processor.
  const orderName = market ? ((machine?.cpu && splitMaker(machine.cpu).model) || lst?.name.trim() || lst?.machine || t(TITLE_KEY[kind])) : kind === 'pay' ? (subRec ? hostLabel(subRec) : '') : (heldTitle ?? chosen?.text?.title ?? subject);
  const orderTitle = !ORDER || !ready ? title : to(kind === 'pay' ? 'title.pay' : kind === 'upgrade' ? 'title.up' : 'title.get', { name: orderName });
  const orderLine = kind === 'upgrade' && subRec ? to('line.up', { server: hostLabel(subRec) })
    : kind === 'pay' ? (subRec?.plan?.title ?? '')
      : machine?.cores && machine.ramGb && machine.diskGb ? to('line.machine', { place: machine.city || spotName(machine), cores: machine.cores, memory: formatMemory(machine.ramGb), disk: formatStorage(machine.diskGb) }) + (machine.bandwidthMbps ? ` · ${listingRules.bandwidthLine(machine.bandwidthMbps)}` : '')
        // Its figures stand in the list right below (order/Included.tsx), so the head says what kind of server it is.
        : kind === 'buy' && !heldTitle && chosen ? to('line.plan') : '';
  const artTier = tierOf(chosen ?? plans.data?.find((p) => p.id === subRec?.plan_id));
  const art = ORDER && ready && !funds ? (market ? 'bare' as const : artTier === 'pro' ? 'pro' as const : 'plus' as const) : null;

  const plansPlace = lst?.place ?? null;
  const monthlyOnly = planTerms.every((x) => x.termMonths === 1);
  // Upgrade: the version its quote priced, which may not be the one the list holds; an older API describes none.
  const toPlan = kind === 'upgrade' ? (state.quote?.toPlan ?? null) : null;
  // Until the quote is there an upgrade names a price only where the list can know it (order/upgrade.pure.ts).
  const perCents = kind !== 'upgrade' ? chosen?.price_cents_per_month : chosen && subRec ? upgradeMonth(subRec, chosen, state.quote, plans.data ?? []) : null;
  const heading = useMemo(() => {
    const per = chosen && perCents !== null ? t('buy.perMonth', { price: cents(perCents) }) : null;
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
  }, [kind, chosen, perCents, subRec, lst, subject, plansPlace, heldTitle, monthlyOnly, t]);

  const frame = ((): Frame => {
    const plain = (body: ReactNode): Frame => ({
      title,
      body,
      footer: <Button variant="secondary" chip={false} onPress={onClose}>{t('action.close')}</Button>,
    });
    if (loading || (!refsReady && !isFinished)) return plain(<Stack gap={2}><StatusLine>{t('buy.checking')}</StatusLine><Skeleton variant="rows" rows={3} /></Stack>);
    if (failed) {
      return plain(
        <StateBody
          state={{
            kind: 'failed',
            title: t('buy.loadErr'),
            // The first failed read's facts: its sentence and the Details fold.
            error: (needPlans && plans.isError ? plans.error : null) ?? (needSub && subs.isError ? subs.error : null) ?? listing.error,
            onRetry: () => {
              void plans.refetch();
              void subs.refetch();
              void listing.refetch();
            },
          }}
        />,
      );
    }
    const heldShown = market ? () => heldMarketShown(item) : () => (heldEntry ? heldAttemptShown(heldEntry) : null);
    const heldPlace = !market && kind === 'buy' ? placeOfCode(heldEntry?.target.region) : null;
    // Suspended: no resend (it is a send); Check again stays, it only reads. A reservation without Web Locks has no
    // resend either (it cannot send: every write of its kept request needs a granted lock), so no "charges up to" words
    // are shown for it, as the page's canResend. Buying a plan: only once a Check again has answered and settled
    // nothing, as in the drawer. A rent has no kept record to send.
    const heldResend =
      !(banned || lostRef || (kind === 'buy' && heldRes?.check !== 'unknown') || kind === 'rent' || (!market && !heldEntry) || (kind === 'reserve' && !commerceRules.buy.hasWebLocks()));
    const heldGone = (
      <HeldGone
        t={t}
        kind={kind}
        result={heldRes}
        lost={lostRef}
        busy={heldBusy}
        computers={computers}
        market={marketPlace}
        shownNow={heldShown}
        place={heldPlace}
        canResend={heldResend}
      />
    );
    const heldFrame = (): Frame => {
      const base = plain(heldGone);
      // Settled, or a link that names no request: nothing to read or send, only Close.
      if (lostRef || heldRes?.check === 'done' || heldRes?.check === 'gone') return base;
      return {
        ...base,
        footer: (
          <>
            {base.footer}
            {heldResend && (
              <Resend overlayId="billing-resend-held" busy={heldBusy} prepare={heldShown} chargeOf={(sh) => ({ maxCents: sh?.maxCents ?? null, place: heldPlace, renew: sh?.renew ?? null })} onSend={(shown) => runHeld(true, shown)} />
            )}
            <LostAnswerCheck onCheck={runHeldCheck} checking={heldBusy} />
          </>
        ),
      };
    };
    // A held purchase that was found done stays on its receipt: the refetch it caused may make the plan or sub reappear.
    // Named by fingerprint, the drawer stays on that kept request whatever the plan or the server's handle resolve to.
    if (heldView && (refMismatch || held === 'done' || resolvedPlan !== null || missingSub || missingListing)) return heldFrame();
    // A shared handle names no server: its refusal comes before anything about the plan. Two kept requests
    // with one fingerprint name neither: the same refusal, never the first.
    const ambiguous = sharedSub || namedNone;
    if (resolvedPlan && !ambiguous) {
      return plain(
        <StateBody
          state={{
            kind: 'notHere',
            icon: 'market',
            title: t('co.planGoneTitle'),
            body: t('co.planGone'),
            second: { id: 'co-plans', label: t('seePlans'), onPress: () => go(links.plans) },
          }}
        />,
      );
    }
    // A partial list (more rows than one read holds, or rows the page refused) does not prove the server is gone: a
    // whole id it did not deliver may still be the account's, so the drawer says it can't tell, in its
    // own words: the list was not read whole, nothing for support to untangle.
    const unlisted = missingSub && !!subs.data?.partial;
    if (missingSub || namedNone || missingListing)
      return plain(
        <StateBody
          state={
            missingSub || namedNone
              ? {
                  kind: 'notHere',
                  icon: 'server',
                  title: t(ambiguous ? 'payAmbiguous' : unlisted ? 'payUnlisted' : 'payMissing'),
                  second: { id: 'co-servers', label: t('subs.heading'), href: links.subscriptions },
                }
              : {
                  kind: 'notHere',
                  icon: 'market',
                  title: t('mkt.listingGone'),
                  second: marketPlace ? { id: 'co-market', label: t('servers.browseMarket'), onPress: marketPlace.open } : undefined,
                }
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
        outcome: fundsUi.changed ? <Outcome /* noDetails: the amount changed under the press, no rejection */ wrap alert outcome="not_sent" detail={fundsUi.changed} /> : undefined,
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
    // Paid for, now or by an earlier send: closing goes on, not back.
    const over = shown.phase === 'done' || shown.phase === 'already';
    // Confirm's disabled state and its reason come from one helper, so neither gains a condition alone. `shown` differs
    // from `state` only on a suspension, and Confirm is off then either way. Every kind's closed Confirm is the reasoned
    // one (`why`); the footer explains the lock unless the body already says why.
    const cf = confirmFooter(shown, banned, kind);
    // What is missing, and what the next step adds for it: the provider's smallest payment may be more.
    const lacks = Math.max(0, shortfall(shown.quote));
    const adds = lacks > 0 ? fundsUi.adds(lacks) : null;
    const onFunds = () => {
      setFundsNeed(kind === 'buy' && walletOutdated(state) ? 0 : shortfall(state.quote));
      setFunds(true);
    };
    // The button names an amount: the form opens with that one.
    const onAdd = () => {
      if (adds !== null) fundsUi.begin(adds);
      onFunds();
    };
    // The standalone Hub sends no payment (shared.js refuses it unsent): this checkout is finished in the served Hub.
    const handoff = isStandalone() ? servedHubUrl(pathname + '?' + new URLSearchParams(search).toString()) : null;
    // Buy a plan: the button says what it buys and what it costs now (the plan alone while no price is read).
    const buyLabel = shown.quote && shown.phase === 'review'
      ? tb('go', { plan: heading.lead, amount: cents(shown.quote.chargeCents) })
      : tb('goNoPrice', { plan: heading.lead });
    const priced = shown.quote && shown.phase === 'review' ? cents(shown.quote.chargeCents) : null;
    const goKey = market ? 'go.machine' : kind === 'upgrade' ? 'go.up' : kind === 'pay' ? 'go.pay' : 'go';
    const confirmLabel = ORDER
      ? priced === null ? to(`${goKey}.none`, { name: orderName }) : to(goKey, { name: orderName, amount: priced })
      : kind === 'upgrade' ? t('up.confirm') : kind === 'pay' ? t('subs.payConfirm') : kind === 'buy' ? buyLabel : t('mkt.confirmCta');
    const step = state.phase === 'review' || state.phase === 'quoting' || state.phase === 'quote_error' || state.phase === 'posting' ? 1 : 2;
    const stepNames =
      kind === 'upgrade' ? [t('co.steps.choose'), t('co.steps.review'), t('co.steps.confirm')] : [t('co.steps.review'), t('co.steps.confirm')];
    const stepIdx = kind === 'upgrade' ? step + 1 : step;
    // A single longer term has no picker. Name it without implying a monthly price.
    const subtitleDetail = kind === 'buy' && !heldTitle && !handsOff && listedTerms.length === 1 && termMonths !== null && termMonths > 1
      ? say(t, termName(termMonths))
      // The plan list's price stands only when the price read says the same one: one purchase never shows two prices, and
      // none is said before it is read.
      : kind === 'buy' && shown.quote?.chargeCents !== chosen?.price_cents_per_month ? null : heading.tail;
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
          <StateBody
            state={{
              kind: 'notHere',
              icon: 'server',
              title: t('buy.limitTitle'),
              body: say(t, shown.quote.blocked),
              action: { id: 'co-limit', label: t('buy.limitAction'), onPress: () => go(links.subscriptions) },
            }}
          />
        ),
        footer: (
          <Button variant="secondary" chip={false} onPress={onClose}>
            {t('action.close')}
          </Button>
        ),
      };
    }
    // The code this purchase uses up, only beside the very price the quote read for it; else that a code's price is over.
    const metal = kind === 'rent' ? (machine?.terms.find((x) => x.days === marketDays) ?? null) : null;
    const said = kind === 'buy' && !heldTitle ? saleSaid(chosen, termMonths) : null;
    const used = said && shown.quote && cents(shown.quote.chargeCents) === said.price ? said : null;
    // The receipt says what the code takes off today, and its own note the rest (order/Order.tsx).
    const saleNote = used && ORDER && handoff === null ? null : said && used ? (
      <Notice key="code" icon="check">
        {said.months === 1 ? t('sale.code', said) : t('sale.codeTerm', { ...said, count: said.months })}
      </Notice>
    ) : saleSeen && !onSale && !heldTitle && (kind === 'buy' || machine) ? (
      <Notice key="code" level="warn">{t('sale.over')}</Notice>
    ) : !ORDER && metal?.code && shown.quote?.chargeCents === metal.totalCents ? (
      // The web says it on the lines of the order.
      <Notice key="code" icon="check">{codeSaid(wl, t('fit.usually'), metal)}</Notice>
    ) : null;
    // The normal price of the same term, struck beside a reduced one: only while the price read says that very reduced price.
    const sale = kind === 'buy' && !heldTitle ? (chosen?.sale ?? null) : null;
    const monthly = termMonths === null || termMonths === 1;
    const listed = sale && chosen ? {
      paid: monthly ? chosen.price_cents_per_month : chosen.terms?.find((x) => x.termMonths === termMonths)?.chargeCents,
      list: monthly ? sale.listCentsPerMonth : sale.listTerms.find((x) => x.termMonths === termMonths)?.chargeCents,
    } : metal ? { paid: metal.totalCents, list: withoutCode(metal) ?? undefined } : null;
    const reduced = listed?.paid !== undefined && listed.list !== undefined && listed.list > listed.paid && shown.quote?.chargeCents === listed.paid
      ? { paid: listed.paid, list: listed.list } : null;
    if (shown.phase === 'review') agreedSale.current = reduced;
    const was = !over ? (reduced?.list ?? null) : agreedSale.current && shown.result?.chargedCents === agreedSale.current.paid ? agreedSale.current.list : null;
    const choosable = !banned && (shown.phase === 'review' || shown.phase === 'quoting' || shown.phase === 'quote_error');
    const order: OrderParts | null = !ORDER || handoff !== null ? null : {
      setup,
      drivesBox: drivesUnlisted ? (
        <Checkbox isSelected={drivesAgreed} isDisabled={shown.phase !== 'review'} onChange={(on) => setDrivesTicked(on ? drivesFor : null)} label={to('drives.unlisted')} />
      ) : null,
      drivesUnread: drivesUnread && reviewStep(shown.phase) ? (
        <Band tone="warn" dataAttr="drives-unread" /* noDetails: the list answered, without the drives */
          actions={<Button size="sm" icon="reload" onPress={() => { void listing.refetch(); void rows.refetch(); }}>{to('drives.again')}</Button>}>
          <strong>{to('drives.unread')}</strong> {to('drives.unread.why')}
        </Band>
      ) : null,
      name: orderName,
      bought: machine ? { machine } : (kind === 'buy' || kind === 'upgrade') && chosen ? { plan: toPlanOf(shown.quote, chosen) } : null,
      up: kind === 'upgrade' && subRec && chosen ? { sub: subRec, plan: chosen, quote: shown.quote } : null,
      was,
      sale: reduced && sale ? {
        term: sale.listTerms.find((x) => x.termMonths === (termMonths ?? 1)) ?? null, percentOff: sale.percentOff, named: sale.code !== null,
        note: used ? t('sale.code', { code: used.code, price: used.month, list: used.monthList }) : null,
      } : null,
      machine,
      // Said only where the button offers it: with no room, or drives nobody could read, nothing is added.
      adds: !banned && !cannot && !drivesUnread && cf.why && SHORT_WORDS.has(cf.why.k) && adds !== null && fundsUi.by ? { cents: adds, by: fundsUi.by } : null,
      holdDays: chosen?.hold_days ?? (kind === 'pay' ? (plans.data?.find((p) => p.id === subRec?.plan_id)?.hold_days ?? null) : null),
      stays: market ? (machine ? { country: machine.country, name: spotName(machine) || (lst?.place ?? '') } : lst?.place ? { country: '', name: lst.place } : null) : kind === 'upgrade' && subRec && upgradePlace ? { country: subPlace(subRec)?.country ?? '', name: to('where.stays', { place: upgradePlace }) } : null,
      renewOff: subRec && renewSeen.current === subRec.id
        ? { id: subRec.id, name: hostLabel(subRec), on: subRec.auto_renew === true, change: subRec.state === 'held' && !cannot && !banned }
        : null,
      term: market
        ? marketDays === null ? null : {
            value: marketDays,
            days: [...(lst?.terms ?? [])].sort((a, b) => a - b),
            disabled: !choosable,
            onChange: (d) => {
              setDaysPick(d);
              keepInAddress('days', String(d));
              co.clearPlan();
            },
          }
        : kind !== 'buy' || heldTitle || termMonths === null ? null : {
            value: termMonths,
            months: listedTerms.map((x) => ({ term: x, ...(refused.includes(x.termMonths) ? { gone: true } : {}) })),
            note: termNote === 'reset' ? t('buy.termReset', { count: termMonths }) : undefined,
            focusRef: termFocus,
            disabled: !choosable,
            onChange: (m) => {
              pickTerm(m);
              forgetResumeTerm(family, otherVersions);
              co.clearPlan();
            },
          },
      location: kind !== 'buy' || heldTitle ? null : {
        value: loc,
        read: regionsRead,
        place: state.quote?.place ?? null,
        note: locNote,
        refused: !!locRefusal,
        focusRef: locFocus,
        disabled: !choosable,
        onChange: (next) => {
          setLoc(next);
          setLocNote(null);
          keepInAddress('region', next?.code ?? null);
          forgetResumeRegion(family, otherVersions);
          regionAsk.current = null;
          co.clearPlan();
        },
      },
      code: kind === 'buy' && !heldTitle && !banned && chosen?.sale !== undefined ? <CodeField t={t} open={codeOpen} onUsable={() => void refetchPlans()} />
        // The prices above are the machine's: a code that lowers only plans says so.
        : kind === 'rent' && !banned && codesKnown(plans.data) ? <CodeField t={t} onUsable={plansChanged} usableWords={(code) => readyWords(wc, plans.data, code, rows.data?.listings, wl('bare'))} /> : null,
      onOther: () => go(kind === 'rent' || kind === 'reserve' ? links.view('servers') : links.plans),
    };
    // Once it is paid, the head says how far the server is.
    const after = !order || !over || kind === 'pay' || kind === 'upgrade' || setup === 'failed' ? null : kind === 'reserve' ? 'booked' as const : setup;
    return {
      title: after ? to(`done.title.${after}`, { name: orderName }) : orderTitle,
      // Buy a plan has one interactive step (the next one is the receipt), so no step list: the plan and its price
      // in the subtitle. The other checkouts keep their step list.
      subtitle: after ? to(`done.line.${after}`) : ORDER ? orderLine : planInSubtitle(kind, shown.phase)
        ? subtitleDetail
          ? `${heading.lead} · ${subtitleDetail}`
          : heading.lead
        : shown.phase === 'review' || shown.phase === 'quoting' || shown.phase === 'posting'
          ? <Steps names={stepNames} current={stepIdx} />
          : shownSubject,
      body: renderBody({
        order,
        onReceipt: receipt.current,
        t,
        co,
        consentBox,
        walletFailed: balanceRead.error != null && !balanceRead.isFetching,
        state: shown,
        kind,
        heading,
        subject: shownSubject,
        days: target?.days ?? null,
        onFunds,
        months: termMonths ?? 1,
        banned,
        freeServer,
        poolNote,
        listing: lst,
        specs: (kind === 'buy' || kind === 'upgrade') && chosen ? planRows(toPlan ? { ...chosen, ...toPlan, resources: toPlan.resources as Resources } : chosen) : null,
        saleNote,
        handoff,
        keptPlace: placeOfCode(co.keptRegion),
        places: regionsRead,
        chosenPlace: kind === 'buy' ? loc : null,
        // Buy a plan's location and its billing term: two keyed slots, each kept mounted through quoting, a failed quote
        // and the review (the same key at every step), so the focus stays on the choice just made while its price is read
        // again. The location comes right under what is bought; the term right above the money it changes.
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
                pickTerm(m);
                // The person chose: a term kept from before Add funds is never put back over it.
                forgetResumeTerm(family, otherVersions);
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
            <LocationAtCheckout key="location" read={regionsRead} />
          ) : (
            <LocationField
              key="location"
              value={loc}
              onChange={(next) => {
                setLoc(next);
                setLocNote(null);
                keepInAddress('region', next?.code ?? null);
                // The person chose: a location kept from before Add funds is never put back over it (Automatic included)
                // when the list read settles later.
                forgetResumeRegion(family, otherVersions);
                regionAsk.current = null;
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
        ? { foot: reviewFooter({ t, co, lock: banned ? null : cannot ?? (drivesUnread ? to('drives.unread.foot') : drivesUnlisted && !drivesAgreed && lacks === 0 && shown.phase === 'review' ? to('drives.unlisted.foot') : null), consentBox, onFunds, onAdd, literal: kind === 'buy', total: !cf.disabled && !order && kind !== 'buy' ? shown.quote?.lines.find((l) => l.strong) : undefined, disabled: cf.disabled, reason: cf.reason, why: cf.why, moved: movedWords(tm, quoteMoved(shown)), confirmLabel, addStep: !order || lacks === 0 ? null : adds === null ? t('addFunds') : to('go.add', { amount: cents(adds) }) }) }
        : {
            footer: renderFooter({
              t,
              co,
              state: shown,
              kind,
              days: target?.days ?? null,
              keptPlace: placeOfCode(co.keptRegion),
              onClose: over ? onBought : onClose,
              banned,
              computers,
              support,
              handoff,
              onCreate: order && kind === 'reserve' ? () => go(links.servers({ tab: 'reservations' }))
                : order && setup === 'ready' && computers && (kind === 'buy' || kind === 'rent') ? () => go(boughtOn ? `${computersLinks.create}&server=${encodeURIComponent(boughtOn)}` : computersLinks.create) : null,
              failed: !!order && setup === 'failed',
              createLabel: to(kind === 'reserve' ? 'done.reservations' : 'done.create'),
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
        if (over) onBought();
        else onClose();
      },
    };
  })();

  return (
    <Drawer overlayId="billing-checkout-drawer" resizeKey="billing-checkout-drawer"
      sign={funds || kind === 'pay' ? 'wallet' : 'server'}
      isOpen
      onOpenChange={frame.onOpenChange ?? ((o) => !o && onClose())}
      title={frame.title}
      subtitle={art ? <>{frame.subtitle}<OrderArt kind={art} /></> : frame.subtitle}
      {...(art && orderWindow ? { className: orderWindow, scene: 'server' as const } : {})}
      {...(art && frame.foot && !frame.foot.reason && !frame.foot.adds ? { safe: to('safe') } : {})}
      size="md"
      height={frame.phase === 'unknown' ? 'fit' : 'full'}
      {...(frame.foot ?? { footer: frame.footer, outcome: frame.outcome })}
      topNote={frame.topNote}
      busy={frame.locked}
      // Only what the person ticked is theirs to lose, not the tick the window opens with.
      dirty={frame.phase === 'review' && consented && state.asks === false}
      {...(frame.locked ? {} : { guardParams: ['checkout'] })}
      onBack={frame.onBack}
      backLabel={frame.backLabel}
    >
      <div
        ref={stepBody}
        className={s.drawerBody}
        data-phase={frame.phase}
        aria-busy={frame.locked || undefined}
      >
        {frame.body}
      </div>
    </Drawer>
  );
}

/** An upgrade's plan as its price read describes it, else the list's. The read's price is the one the server renews at: no code of a new server stands beside it. */
const toPlanOf = (q: CheckoutQuote | null, chosen: RawPlan): RawPlan => (q?.toPlan ? { ...chosen, ...q.toPlan, resources: q.toPlan.resources as Resources, sale: null } : chosen);

/** What the web's order window needs besides the quote (order/Order.tsx). */
interface OrderParts {
  setup: Setup;
  /** The machine's drives can't be read: said on top, and nothing can be paid. */
  drivesUnread: ReactNode;
  /** The supplier gives no number of drives: the box to tick for that, above the agreement. */
  drivesBox: ReactNode;
  name: string;
  /** What the window lists as included; null when paying for a server one has. */
  bought: Bought | null;
  /** The server that is upgraded, whose plan and prices the comparison shows. */
  up: UpgradeOf | null;
  /** The normal price in cents, struck beside a reduced one, before and after the payment; null: nothing is reduced. */
  was: number | null;
  /** A plan at a reduced price: what the receipt needs to say each discount with its reason; null: none. */
  sale: OrderSale | null;
  machine: MachineRow | null;
  /** What the main button adds while the wallet is short (fundsUi.adds), and how it is paid. */
  adds: OrderAdds | null;
  holdDays: number | null;
  stays: { country: string; name: string } | null;
  /** The server that is paid for had auto-renew off when this window opened, and the payment leaves it as it is. */
  renewOff: RenewOff | null;
  term: OrderTerm | null;
  location: LocationFieldProps | null;
  code: ReactNode;
  /** To the other servers, when this one is sold out. */
  onOther: () => void;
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
  shownNow,
  place = null,
  canResend,
}: {
  t: T;
  kind: CheckoutKind;
  result: HeldResult | null;
  /** The URL's fingerprint names no kept request: 'settled' (core dropped it on its answer), 'unnamed' (no fingerprint). */
  lost?: 'settled' | 'unnamed' | null;
  busy: boolean;
  computers: ReturnType<typeof usePlace>;
  market: ReturnType<typeof usePlace>;
  /** The kept request now (key and ceiling): what a resend may charge is said from it. */
  shownNow: () => ResendShown | null;
  /** A kept plan purchase's own location in words; null when it names none (Automatic) or is no plan purchase. */
  place?: string | null;
  /** The foot offers to send the kept request again. */
  canResend: boolean;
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
  // A fingerprint that names no request has its own words, and nothing to read or send.
  if (lost)
    return (
      <EmptyState
        size="sm"
        icon="server"
        title={t(lost === 'settled' ? 'held.settledTitle' : 'held.unnamedTitle')}
        body={t(lost === 'settled' ? 'held.settledBody' : 'held.unnamedBody')}
      />
    );
  // The buttons stand in the window's foot (heldFrame).
  return (
    <>
      <LostAnswer
        sent={<span>{t(listed ? 'mkt.goneHeldBody' : 'held.unknownBody')}</span>}
        found={result?.check === 'unknown' ? <span>{t('mkt.goneStillBody')}</span> : null}
      />
      {why && <Band tone="info" dataAttr="nolocks">{t(why)}</Band>}
      {canResend && <ResendNote retryIn={0} what={{ maxCents: shownNow()?.maxCents ?? null, place, renew: shownNow()?.renew ?? null }} />}
      {/* What the last Check again found: one status line, mounted empty before the first answer so that one is read
          aloud too, and empty while a check runs. */}
      <StatusLine>{result?.word && !busy ? say(t, result.word) : null}</StatusLine>
    </>
  );
}

/** The upgrade's first step: which plan to move to. */
function choosePlanFrame({ t, sub, plans, sel, onSel, onPick, market }: ChooseProps): Frame {
  const options = upgradeCandidates(sub, plans);
  const chosen = sel && options.some((p) => p.id === sel) ? sel : options[0]?.id;
  const server = hostLabel(sub);
  // null: the next step's quote says it.
  const priceOf = (p: RawPlan): string | null => {
    const month = upgradeMonth(sub, p, null, plans);
    return month === null ? null : t('buy.perMonth', { price: cents(month) });
  };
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
        const price = priceOf(only);
        return (
          <>
            <ReceiptHead
              tone="selection"
              label={t('up.to')}
              icon="arrow-up"
              value={c.title}
              {...(price ? { meta: { label: t('col.price'), value: price } } : {})}
            >
              <Stack gap={1}>
                <bdi>{t('up.lede', { server, plan: sub.plan?.title ?? '' })}</bdi>
                {ai && <span>{t('ai.included')}</span>}
              </Stack>
            </ReceiptHead>
            <Facts layout="spec" columns={1} label={t('co.whatYouGet')} items={planMeta(only)} />
            <Row gap={2} wrap align="center">
              <RowNote>{t('up.keeps')} {t('up.oneWay', { server })}</RowNote>
              <FaqLink item={pageFaq(t).byId.upgrade}>{t('up.more')}</FaqLink>
            </Row>
          </>
        );
      })() : (
        <>
          <ReceiptHead tone="selection" label={t('switch.server')} icon="server" value={server} meta={{ label: t('up.from'), value: sub.plan?.title || '—' }}>
            {t('up.lede', { server, plan: sub.plan?.title ?? '' })}
          </ReceiptHead>
          <ChoiceCards<string>
            label={t('up.to')}
            value={chosen}
            onChange={onSel}
            options={options.map((p): ChoiceCard<string> => {
              const c = planCard(p);
              const ai = upgradeAi(sub, p);
              const price = priceOf(p);
              return {
                value: p.id,
                name: c.title,
                line: ai ? t('ai.included') : undefined,
                ...(price ? { cue: <RowNote>{price}</RowNote> } : {}),
                detailWide: true,
                detail: <Facts layout="spec" columns={1} label={t('co.whatYouGet')} items={planMeta(p)} />,
              };
            })}
          />
          <Row gap={2} wrap align="center">
            <RowNote>{t('up.keeps')} {t('up.oneWay', { server })}</RowNote>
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
  /** The web's order window; null in the terminal and in the one-file Hub. */
  order: OrderParts | null;
  /** The last read of the wallet failed (an older one may still be held). */
  walletFailed: boolean;
  onReceipt?: ShowReceipt;
  t: T;
  co: ReturnType<typeof useCheckout>;
  state: CheckoutState;
  kind: CheckoutKind;
  heading: { lead: string; tail: string | null };
  subject: string;
  days: number | null;
  onFunds: () => void;
  /** Buy a plan: the billing term the price is asked for, in months. */
  months: number;
  banned: boolean;
  /** The person's free server: a purchase adds a server and never removes it. */
  freeServer: string | null;
  /** Who else can use the rented server, when somebody else is in the pool it goes into. */
  poolNote: string | null;
  /** The market listing being rented or reserved (its facts show before paying); null for plan checkouts. */
  listing: Listing | null;
  /** The plan being bought or upgraded to: its spec rows show before paying. Null when paying for a server you have. */
  specs: SpecRow[] | null;
  /** Buy a plan with a discount code: what the code does to this price, or that its price is over; else null. */
  saleNote: ReactNode;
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
  /** Buy a plan: its locations as they were read (the terminal's table says how many there are). */
  places: ReturnType<typeof usePlanRegions>;
  /** Buy a plan: the location chosen; null: Automatic (or another kind). */
  chosenPlace: LocChoice | null;
  /** An upgrade: where the server is and stays, as a sentence; null when the subscription names no place. */
  stays: string | null;
  /** Buy a plan, outcome unknown: the kept request's location in words (what a resend asks for); null: none named. */
  keptPlace: string | null;
  /** The agreement's box: the footer's "tick the box first" leads to it. */
  consentBox: RefObject<HTMLDivElement | null>;
}

/**
 * Everything a market listing says, before paying: core's listing facts, the very list the Market's inspector shows
 * (several disk groups one per line; a fact the row left out reads "Not listed"). An instant listing explains its
 * asterisk with the promise footnote; a pre-order never carries it.
 */
function WhatYouGet({ t, listing }: { t: T; listing: Listing }) {
  return <Disclosure title={t('story.hardwareDetails')}><ListingFacts t={t} listing={listing} /></Disclosure>;
}

/** The notes the order window says in its own lines: the most it charges, no refund (the agreement), a pre-order's money. */
const ORDER_SAYS: ReadonlySet<string> = new Set(['co.newServer', 'co.ceiling', 'mkt.noRefunds', 'mkt.preorderProtect', 'subs.payLine']);

function ListingFacts({ listing }: { t: T; listing: Listing }) {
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
    <>
      <Facts layout="spec" items={items} />
      {listing.instant && <p className={`${s.muted} ${s.small}`}>{listingRules.instantPromise.footnote}</p>}
    </>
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

/** What is paid, upgraded, rented or reserved (Buy a plan has its own plate: BuyPlan.tsx). What it costs is OrderMoney's. */
function OrderSummary({ t, kind, heading, days, freeServer, warnings }: {
  t: T; kind: CheckoutKind; heading: BodyProps['heading']; days: number | null; freeServer: string | null; warnings?: readonly Word[];
}) {
  const freeLine = freeServer && kind !== 'pay' && kind !== 'upgrade' ? t('mkt.keepsFree', { name: freeServer }) : null;
  const subline = kind === 'pay' && heading.tail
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
      icon={kind === 'rent' || kind === 'reserve' ? 'market' : kind === 'upgrade' ? 'arrow-up' : 'wallet'}
      label={t(kind === 'pay' ? 'switch.server' : kind === 'upgrade' ? 'up.to' : 'co.buyLabel')}
      value={kind === 'pay' && heading.tail ? heading.tail
        : (kind === 'rent' || kind === 'reserve') && days && days > 0 && Number.isSafeInteger(days)
          ? t('mkt.matchSummary', { name: heading.lead, days })
          : heading.lead}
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

/** The order's lines and its total, then the wallet balance and a shortfall (said once with inline Add funds). */
function OrderMoney({ t, q, short, onFunds, lock }: {
  t: T; q: CheckoutQuote; short: number; onFunds: (() => void) | null; lock: boolean;
}) {
  const at = q.lines.findIndex((l) => l.strong);
  const order = at < 0 ? q.lines : q.lines.slice(0, at);
  const total = at < 0 ? null : q.lines[at]!;
  const wallet = at < 0 ? [] : q.lines.slice(at + 1);
  // Drop a single-line plan/price row when it merely repeats the total under it.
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
                    <Button variant="secondary" size="sm" icon="plus" isDisabled={lock} onPress={onFunds}>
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
      {/* The sum stands once and strong, under what it is made of; the wallet follows, quieter. */}
      <Ledger label={t('co.summary')} rows={orderRows.map(toRow)} {...(total ? { total: { label: t(total.label, total.vars), amount: cents(total.cents) } } : {})} />
      {rows.length > 0 && <Ledger label={t('wallet')} rows={rows} />}
    </div>
  );
}

/**
 * The consent box. Terms of Service and Privacy Policy are said once, in the sentence itself: a link when the page knows
 * the address, else the words. A press on a link follows it and leaves the box as it was (kit Checkbox).
 */
function Consent({ t, on, onChange, disabled, boxRef }: { t: T; on: boolean; onChange: (v: boolean) => void; disabled: boolean; boxRef: RefObject<HTMLDivElement | null> }) {
  const tp = useStringParts(strings);
  const termsUrl = legalUrl('terms');
  const privacyUrl = legalUrl('privacy');
  const terms = termsUrl ? <Link href={termsUrl}>{t('market.legalTerms')}</Link> : t('market.legalTerms');
  const privacy = privacyUrl ? <Link href={privacyUrl}>{t('market.legalPrivacy')}</Link> : t('market.legalPrivacy');
  return (
    <div ref={boxRef} className={s.consent}>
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
  return kind === 'buy' ? '/plans' : '/billing?view=wallet';
}

/** Buying a plan in the terminal reads as on the web, what and how much first. Where to buy it stands in the footer, so it
 *  is the last thing said and in view at every size. */
const handoffInFoot = (kind: CheckoutKind): boolean => kind === 'buy' && moneyInWebHub();

function renderBody({ order, t, onReceipt, co, state, kind, heading, subject, days, onFunds, months, banned, freeServer, poolNote, listing, specs, saleNote, handoff, term, location, places, chosenPlace, stays, keptPlace, consentBox, walletFailed }: BodyProps): ReactNode {
  // Refused for the wallet, though the balance read before covered the price: that balance is out of date, so no amount of
  // it is said (nor counted from it) until the newer one is read. The refusal's line offers Add funds meanwhile.
  const outdated = kind === 'buy' && walletOutdated(state);
  const q = outdated && state.quote ? { ...state.quote, balanceCents: null } : state.quote;
  // Buying a plan in the terminal is one table (PlanTable.term.tsx) in place of the plates below: the same element in every
  // step, so it stays as it is while a price is read. `children`: what stands in the price's place when it can't be read.
  const table = handoffInFoot(kind)
    ? (price: CheckoutQuote | 'reading' | null, children?: ReactNode) => (
        <PlanTable key="table" plan={heading.lead} freeServer={freeServer} places={places} price={price} months={months} short={shortfall(q)} onFunds={banned || state.phase !== 'review' ? null : onFunds} specs={specs ?? []}>
          {children}
        </PlanTable>
      )
    : null;
  // Buy a plan says what is bought first, then asks where it should be: both stay in view while a price is read. Every
  // purchase of a plan adds a server (co.newServer), so the plate says it before the quote does.
  const buying = kind === 'buy' ? <BuyItem key="item" plan={heading.lead} adds={{ k: 'co.newServer' }} freeServer={freeServer} /> : null;
  // The place and the term, side by side: one keyed element, so both stay mounted, and keep the focus, from step to step.
  const choices = location || term ? <PurchaseChoices key="choices">{location}{term}</PurchaseChoices> : null;
  // The standalone hand-off does not wait on the price: the footer has no Confirm while quoting or after a failed quote
  // either, so the band and its link are drawn on those steps too.
  // The live terminal sends no payment either (moneyHandoff.term.tsx): the steps with no Confirm (review, quoting, quote
  // error) say so and give the web Hub's address. Never beside a send in flight (posting, reconciling): its "nothing was
  // sent" would contradict it.
  const noSendStep = state.phase === 'review' || state.phase === 'quoting' || state.phase === 'quote_error';
  const handoffBand = handoff === null && moneyInWebHub() ? noSendStep && !handoffInFoot(kind) && <MoneyHandoff to={moneyRoute(kind)} /> : handoff !== null && (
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
  const orderBody = (quote: CheckoutQuote | null, more: { top?: ReactNode; failed?: ReactNode } = {}) => order && (
    <OrderBody
      t={t} kind={kind} q={quote} top={order.drivesUnread || more.top ? <>{order.drivesUnread}{more.top}</> : null} failed={more.failed ?? null}
      term={order.term} location={order.location} stays={order.stays} machine={order.machine} listing={listing} holdDays={order.holdDays} was={order.was} sale={order.sale}
      short={shortfall(quote)} adds={order.adds} onReload={co.reload} lock={state.phase !== 'review'}
      over={saleNote} code={order.code} bought={order.bought} up={order.up} name={order.name}
      facts={specs?.length ? <Facts layout="spec" columns={1} items={specs.map((r) => ({ label: t(r.label), value: typeof r.value === 'string' ? r.value : say(t, r.value) }))} /> : listing?.facts.length ? <ListingFacts t={t} listing={listing} /> : null}
      freeServer={kind !== 'pay' && kind !== 'upgrade' ? freeServer : null}
      poolNote={poolNote}
      extra={quote ? quote.notes.filter((n) => !ORDER_SAYS.has(n.k) && !paidLater(n) && !n.k.startsWith('up.')) : []}
      renew={kind === 'reserve' && co.renew ? <RenewChoice t={t} renew={co.renew} onChange={co.setRenew} disabled={state.phase !== 'review'} /> : null}
      renewsAt={kind === 'reserve' && co.renew?.on ? co.renew.priceCents : null}
      renewOff={order.renewOff}
      drives={order.drivesBox}
      consent={<Consent t={t} on={state.consent} onChange={co.setConsent} disabled={state.phase !== 'review'} boxRef={consentBox} />}
    />
  );
  switch (state.phase) {
    case 'quoting':
      if (order) return orderBody(null);
      if (table) return <>{table('reading')}</>;
      return (
        <>
          {handoffBand}
          {buying}
          {choices}
          <Stack gap={2}><StatusLine>{t('buy.checking')}</StatusLine><Skeleton variant="rows" rows={3} /></Stack>
        </>
      );
    case 'quote_error': {
      const failed = <ErrorState size="sm" title={t('buy.quoteErr')} error={state.quoteError} onRetry={co.reload} retrying={co.quoteRetrying} />;
      if (order) return orderBody(null, { failed });
      if (table) return <>{table(null, failed)}</>;
      return (
        <>
          {handoffBand}
          {buying}
          {choices}
          {failed}
        </>
      );
    }
    case 'banned':
      return <EmptyState size="sm" icon="lock" title={t('mkt.suspended')} body={t('band.suspendedBody')} />;
    case 'review':
    case 'posting':
    case 'reconciling': {
      if (!q) return null;
      const short = shortfall(q);
      const lock = state.phase !== 'review';
      // Buy a plan says what it adds in its plate and what is paid later under its price, not in the notes.
      // The tick below says the refund rule in full, so it is not said in a note above it too.
      const agreed = moneyInWebHub() ? q.notes : q.notes.filter((w) => w.k !== 'mkt.noRefunds');
      const notes = kind === 'buy' ? agreed.filter((w) => w.k !== 'co.newServer' && !paidLater(w)) : agreed;
      // Plain meta notes under the ledger.
      const noteLines = notes.map((w) => ({ key: w.k, text: say(t, w) }));
      if (stays) noteLines.push({ key: 'loc.stays', text: stays });
      if (kind === 'upgrade') noteLines.push({ key: 'up.keeps', text: t('up.keeps') });
      if (poolNote) noteLines.push({ key: 'mkt.poolOthers', text: poolNote });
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
            ) : order ? (
              <Button variant="secondary" size="sm" onPress={order.onOther}>{t('seePlans')}</Button>
            ) : undefined
          }
        >
          {say(t, q.blocked)}
        </Band>
      );
      // What stands over the order, made once for the order window and for the terminal's and the one-file Hub's review.
      const notices = (state.requote !== null || state.notice || blocked) && (
        <>
          {state.requote !== null && (
            <Band tone="warn" dataAttr="requote" /* noDetails: the price moved (a new quote), no rejection */>
              {t('co.requoted', { total: cents(state.requote) })}
            </Band>
          )}
          {state.notice && (
            <Band tone={refusedLoc || refusedTerm ? 'warn' : 'info'} dataAttr="notice" /* noDetails: location refusal notice: NO_PAID_CAPACITY_IN_REGION is mapped to a fixed sentence naming the place; no error details to show */
              {...(outdated && !lock && !banned ? { actions: <Button variant="secondary" size="sm" icon="plus" onPress={onFunds}>{t('addFunds')}</Button> } : {})}
            >
              {say(t, state.notice)}
            </Band>
          )}
          {blocked}
        </>
      );
      if (order) return orderBody(q, { top: notices });
      // Under the money on the web; in the terminal's table in the wallet's place, over what the plan gives.
      // An outdated balance whose new read failed is not known either: said, with a way to read it again.
      const unread = state.quote?.balanceCents === null || (outdated && walletFailed);
      const unreadWallet = (
        <>
          {unread && (
            <Band tone="warn" dataAttr="balance" /* noDetails: the quote holds no balance (null), not the read's rejection */
              {...(outdated && walletFailed && !lock ? { actions: <Button variant="secondary" size="sm" onPress={co.reload}>{t('buy.checkAgain')}</Button> } : {})}
            >
              {t('mkt.balanceUnavailable')}
            </Band>
          )}
        </>
      );
      return (
        <>
          {handoffBand}
          {notices}
          {table ? table(q, unread ? unreadWallet : undefined) : buying ?? <OrderSummary t={t} kind={kind} heading={heading} days={days} freeServer={freeServer} warnings={cardWarnings} />}
          {!table && choices}
          {saleNote}
          {!table && (kind === 'buy'
            ? <BuyPay q={q} plan={heading.lead} chosen={chosenPlace} placeElsewhere={handoff !== null} refused={refusedLoc} short={short} onFunds={banned ? null : onFunds} lock={lock} />
            : <OrderMoney t={t} q={q} short={short} onFunds={banned ? null : onFunds} lock={lock} />)}
          {bodyWarnings.length === 1 && <Notice level="warn">{say(t, bodyWarnings[0]!)}</Notice>}
          {bodyWarnings.length > 1 && (
            <Notice level="warn" block>
              <ul className={s.warnings}>{bodyWarnings.map((w) => <li key={w.k}>{say(t, w)}</li>)}</ul>
            </Notice>
          )}
          {!table && specs && specs.length > 0 && <PlanSpecs t={t} rows={specs} />}
          {!table && unreadWallet}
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
          {/* The terminal can't pay: the person agrees in the web Hub, where the purchase is made. */}
          {!moneyInWebHub() && <Consent t={t} on={state.consent} onChange={co.setConsent} disabled={lock} boxRef={consentBox} />}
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
          <DoneBody order={order} show={onReceipt} t={t} state={state} kind={kind} subject={subject} />
          {banned && <SuspendedLine t={t} />}
        </>
      );
    case 'not_found':
      return (
        <>
          <LostAnswer found={t('mkt.notFoundMsg')} />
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

/** A rent whose earlier attempt may still exist: another request only after the person confirms it. */
function RentAgain({ t, co, banned }: { t: T; co: ReturnType<typeof useCheckout>; banned: boolean }) {
  // Asked by a press only, never by an address: Back or a reload must not bring a question about money up by itself.
  const [open, setOpen] = useState(false);
  const can = !banned && co.canRentAgain;
  // A question that lost its ground (the row is read again, another tab sends) is over: it never comes back by itself.
  useEffect(() => {
    if (!can) setOpen(false);
  }, [can]);
  if (!can) return null;
  return (
    <>
      <Button variant="secondary" isDisabled={co.locked} onPress={() => setOpen(true)}>
        {t('mkt.rentAgain')}
      </Button>
      <ConfirmDialog
        sign="server"
        overlayId="billing-checkout-rent-again"
        isOpen={open && !co.locked}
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

/** Buy a plan offers "Send the same request again" only once Check again has looked and the purchase is still not known:
 *  the first way on is the one that only reads. The other kinds offer both at once. */
const checkedFirst = (kind: CheckoutKind, state: CheckoutState): boolean => kind !== 'buy' || state.checks > 0;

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
  // A remembered reservation of another term than this drawer's (core holds the offer on any term's hold) is named by its
  // term, here and in the Start a new purchase confirm that would stop tracking it: never just "the earlier reservation".
  const otherTerm = (shown: ReserveNewShown | null): string | null =>
    shown && 'held' in shown && shown.held.days !== (days === null ? null : String(days)) ? shown.held.days : null;
  const heldTerm = kind === 'reserve' ? otherTerm(co.reserveNewShown()) : null;
  const sent =
    kind === 'reserve'
      ? heldTerm
        ? t('mkt.indeterminateReserveTerm', { days: heldTerm })
        : t('mkt.indeterminateReserve')
      : kind === 'rent'
        ? t('mkt.indeterminateRent')
        : kind === 'pay'
          ? t('lost.pay')
          : kind === 'upgrade'
            ? t('lost.upgrade')
            // A buy that adopted a kept request of its family: the earlier request, named in the subtitle by its own plan.
            : co.heldTitle
              ? t('lost.earlier')
              : t('lost.buy', { subject: subject || t('buy.kicker') });
  const resend = kind !== 'rent' && !banned && co.canResend && checkedFirst(kind, state);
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
      {/* What the last Check again found is the bar's status region, so it is read aloud; empty while a check runs. */}
      <LostAnswer sent={<span>{sent}</span>} found={checking || !found ? null : <span>{found}</span>} />
      {/* Plain meta note for what the resend in the footer may charge. */}
      {resend && (
        <div data-resend="">
          {/* A kept reservation that asked for auto-renew: the sentence says it asks again, at the price it carries. */}
          <ResendNote retryIn={state.retryIn} what={{ maxCents: co.resendMax, place, renew: kind === 'reserve' ? co.resendRenew : null }} />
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

function DoneBody({ order, t, state, kind, subject, show }: { order: OrderParts | null; show?: ShowReceipt; t: T; state: CheckoutState; kind: CheckoutKind; subject: string }) {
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
  if (order && kind !== 'pay' && kind !== 'upgrade') return <OrderDone t={t} kind={kind} name={order.name} result={r} already={already} setup={order.setup} was={order.was} charged={chargeLine} />;
  const followLine =
    !already && kind === 'rent' && untilText
      ? t('mkt.rentedMsg', { date: untilText })
      : !already && kind === 'reserve'
        ? (readyText ? t('mkt.readyBy', { date: readyText }) : t('mkt.reservedMsg'))
        : (kind === 'upgrade' || kind === 'pay') && !already && untilText
          ? t('co.paidUntil', { date: untilText })
          : null;
  return (
    <div className={s.outcomeBody} data-outcome={already ? 'already' : 'done'}>
      {kind === 'buy' ? (
        <BuyDone title={title} charged={chargeLine} until={already ? null : untilText} place={r?.place ?? null} />
      ) : (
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
      )}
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
  /** The main button adds funds (that is paid by card, so "never from a card" isn't said beside it). */
  adds?: boolean;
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
  /** Words that lock Confirm whatever the gate says (a machine whose drives can't be read); null: the gate decides. */
  lock: string | null;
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
  /** The price moved under a ticked box and took the tick back: said beside Confirm, before what to do about it. */
  moved: string | null;
  confirmLabel: string;
  /** The label names a plan and an amount: drawn as written. */
  literal: boolean;
  /** The total beside a Confirm whose label doesn't say it. */
  total?: QuoteLine;
  /** The agreement's box, which the "tick the box first" line leads to. */
  consentBox: RefObject<HTMLDivElement | null>;
  /** Add funds, which "Add $1.20 to your wallet first" leads to. */
  onFunds: () => void;
  /** The same step from the button that names the amount. */
  onAdd: () => void;
  /** "Add $25.50" in Confirm's place while exactly that is missing; null: Confirm stays and says why it is off. */
  addStep: string | null;
}

/** The reasons that name a shortfall, one per kind of payment. */
const SHORT_WORDS: ReadonlySet<string> = new Set(['buy.addFirst', 'buy.short', 'subs.payShort', 'up.short']);

const movedWords = (t: ReturnType<typeof useStrings<typeof movedStrings>>, moved: ReturnType<typeof quoteMoved>): string | null =>
  moved === null ? null
    : moved === 'terms' ? t('switch.changed')
      : t('ext.priceChanged', { from: cents(moved.from), to: cents(moved.to) });

/** The review, quoting and quote_error footer: the reason line, Cancel and Confirm. */
function reviewFooter({ t, co, lock, disabled, reason, why, moved, confirmLabel, literal, total, consentBox, onFunds, onAdd, addStep }: ReviewFooterProps): StructuredFoot {
  const line = lock ? <span id={REASON_ID}>{lock}</span> : !reason ? undefined
    : reason.k === 'consent' ? <ReasonLine id={REASON_ID} box={consentBox}>{say(t, reason)}</ReasonLine>
      : reason.k === 'buy.addFirst' || reason.k === 'buy.noFundsPlain' ? <ReasonLine id={REASON_ID} onPress={onFunds}>{say(t, reason)}</ReasonLine>
        : <span id={REASON_ID}>{say(t, reason)}</span>;
  const sum = total ? <PanelHint>{t(total.label, total.vars)} <Money cents={total.cents} /></PanelHint> : undefined;
  const change = moved && <Outcome /* noDetails: the price moved under the press, no rejection */ wrap alert outcome="not_sent" detail={moved} />;
  // Too little in the wallet: the main button is the next step itself, and nothing beside it says it a second time. Adding
  // funds buys nothing, so it asks for no agreement and a changed price doesn't stop it. Its own key: when the wallet covers
  // it meanwhile, Confirm is another button, and a press begun on this one never ends as a purchase.
  if (addStep !== null && !lock && why && SHORT_WORDS.has(why.k)) {
    return { adds: true, ...(change ? { outcome: change } : {}), cancel: t('action.cancel'), primary: <Button key="add" variant="primary" icon="plus" literal onPress={onAdd}>{addStep}</Button> };
  }
  return {
    reason: line,
    reasonIcon: 'info',
    // An outcome takes the reason's place, so a changed price brings that line along.
    outcome: change ? <Stack gap={2}>{change}{sum ?? line}</Stack> : sum,
    cancel: t('action.cancel'),
    // A Confirm that cannot act for a reason it can name stays reachable and says it (the kit ReasonButton has no
    // action: only the Button below sends). With nothing to name (the quote is coming) it is plainly disabled.
    primary: lock || why ? (
      <ReasonButton variant="primary" literal={literal} actionId="billing-checkout-confirm" reason={[moved, lock ?? (why ? say(t, why) : '')].filter(Boolean).join(' ')}>
        {confirmLabel}
      </ReasonButton>
    ) : (
      <Button variant="primary" isDisabled={disabled} aria-describedby={reason ? REASON_ID : undefined} onPress={co.confirm} literal={literal}>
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
  /** The new server runs: the way on is its first computer. */
  onCreate: (() => void) | null;
  createLabel: string;
  /** Its setup failed after the payment was answered. */
  failed: boolean;
}

function renderFooter({ t, co, state, kind, days, keptPlace, onClose, banned, computers, support, handoff, onCreate, createLabel, failed }: FooterProps): ReactNode {
  // The standalone Hub: no Confirm at all; the body's hand-off band (review, quoting, quote error) says why and links
  // to the served Hub.
  // The live terminal likewise (moneyHandoff.term.tsx).
  if ((handoff !== null || moneyInWebHub()) && (state.phase === 'review' || state.phase === 'quoting' || state.phase === 'quote_error')) {
    const cancel = <DrawerCancel label={t('action.cancel')} />;
    return handoffInFoot(kind) ? <Stack gap={1}><MoneyHandoff to={moneyRoute(kind)} size="line" /><Row justify="end">{cancel}</Row></Stack> : cancel;
  }
  switch (state.phase) {
    case 'posting':
    case 'reconciling':
      return (
        <span role="status" /* reason: footer line while a send is in flight, the drawer is locked */>
          <SignText sign={{ icon: 'lock' }}>{t('mkt.posting')}</SignText>
        </span>
      );
    case 'checking':
    case 'unknown': {
      const checking = state.phase === 'checking';
      const resend = kind !== 'rent' && !banned && co.canResend && checkedFirst(kind, state);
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
          <LostAnswerCheck onCheck={co.checkAgain} checking={checking} />
        </>
      );
    }
    case 'done':
    case 'already': {
      const setupFailed = failed || !!state.result?.setupFailed;
      return (
        <>
          <Button variant="secondary" chip={false} onPress={onClose}>
            {t('action.done')}
          </Button>
          {setupFailed && support ? (
            <Button variant="primary" onPress={support.open}>
              {t('co.contactSupport')}
            </Button>
          ) : onCreate ? (
            <Button variant="primary" onPress={onCreate}>{createLabel}</Button>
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
          {failedNext(state) === 'again' ? (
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
          <LostAnswerCheck onCheck={co.checkAgain} />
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
