// The checkout of one available name (Find's "Buy" in its row), in the shared purchase look (BuyPrice.tsx): how many years,
// auto-renew, whose name it is registered in,
// the agreement, then the total and what the wallet says, and Buy. Everything the person chose is what is sent; the total
// they saw is the most it may charge (max_charge_cents), so a price that moved is refused, never charged.
//
// A wallet that doesn't cover it is said right under the term, above the owner's details, so a buyer adds funds before
// typing them. Typed details are kept only on this form (never in the address or in storage): once there are some, Add
// funds opens in a new tab and the form stays.
//
// One idempotency key per checkout, made when it opens and kept while its choices stay: a press repeated (a double click,
// a retry after a lost answer) sends the same key, and the API answers the first order without charging again. A refusal
// made before any charge is kept under its key by the API, so the press after one uses a new key. A send whose answer was
// lost is held (its band: Check again reads the name's own row; Stop tracking is warned), and the form keeps the choices
// it was sent with: "Send the same order again" repeats exactly that send, after a question.
//
// Buying switched off (limits purchase_enabled false): the price shows and Buy stays off with a neutral sentence. The
// terminal and the standalone Hub buy nothing: they say where (money.tsx).
import { capture, commerce, hostEnv, sendProved } from '@core';
import {
  Band, Button, CellLines, Checkbox, ConfirmDialog, Drawer, Facts, Form, FormSection, HeldBand, LinkButton, PageLinkTo, ReasonLine, RowNote, Select, SettingGroup, SettingRow, Stack, Switch, TextButton, focusSection, formatDate, useGateArm, useGo, usePageLink, useSearch, useSearchParam, useStrings,
} from '@kit';
import linkStrings from '@kit/controls/Link.strings.en.json';
import { LostAnswer } from '@kit/states/LostAnswer';
import { LostAnswerCheck, LostAnswerResend } from '@kit/states/LostAnswerFoot';
import { runCheck } from '@kit/states/runCheck';
import { useStopQuestion } from '@kit/states/stopQuestion';
import kitStrings from '@kit/strings.en.json';
import { Amount } from './Collection';
import { Children, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import s from './Domains.module.css';
import { links as billingLinks } from '../../billing/links';
import { links } from '../links';
import { contactLimits, firstProblem, mergeProblems, withoutOptionalPostcode } from '../contactChecks';
import { buyKey, buyMade, buyReads, buyResendable, invalidate, resendOf, useContacts, useLimits, useNameRow, usePrivacyDefault, useQuote, useSentElsewhere, useTlds, useWrite, type BuyIdent, type BuyVars } from '../data';
import {
  EMPTY_CONTACT, byHandle, cents, contactHandle, noLateRenewal, contactProblems, privacyOf, tldFor, type Accepted, type CheckResult, type Contact, type ContactField, type ContactFields, type Owner,
} from '../logic';
import strings from '../strings.en.json';
import { AgreementBox } from './agreement';
import { RefusalBand, ThenPrice, formatDay, heldFor, refusalText, useAcceptance, useFocusHandOff, useRefusal, type T } from './common';
import { BuyName, BuyPrice, useBuyLabel, useBuyParts } from './BuyPrice';
import { OwnerFields, useOwnerPrefill, usePrefillEmpty, withPrefill } from './ContactForm';
import { FundsPress, fundsBeside } from './funds';
import { MoneyElsewhere, moneyHere } from './money';

/** The register refusals the API raises only after it found no earlier answer for the key (after its replay probe): one
 *  of these for a key that was held is the first try's own refusal, recorded and answered again. A permission, schema,
 *  rate-limit or deletion refusal can come before that probe, so it proves nothing about the first try. */
const RECORDED_BUY: ReadonlySet<string> = new Set([
  'INSUFFICIENT_BALANCE', 'CHARGE_CONFIRMATION_REQUIRED', 'CHARGE_EXCEEDS_MAX', 'DOMAIN_TLD_NOT_SUPPORTED', 'DOMAIN_TERM_TOO_SHORT', 'DOMAIN_LIMIT_REACHED',
  'DOMAIN_NAME_INVALID', 'DOMAIN_CONTACT_REQUIRED', 'DOMAIN_CONTACT_INVALID', 'REGISTRATION_AGREEMENT_REQUIRED', 'DOMAIN_NAME_REVIEW_REQUIRED',
  'DOMAIN_NOT_AVAILABLE', 'DOMAIN_PREMIUM_UNSUPPORTED', 'DOMAIN_PAYMENT_DISPUTE_OPEN', 'REGISTRATION_MODE_UNAVAILABLE',
]);
/** A definite refusal (every 4xx but 429), not a passing failure. The API records a purchase's one under its key: the
 *  next press needs a new key. */
const recorded = (status: number | undefined): boolean => status !== undefined && status >= 400 && status < 500 && status !== 429;
/** The owner choice of a saved contact: its label, then what the registration will carry as far as this session may see
 *  it (the person's name, the organisation, the masked email), so the buyer sees whose details go to the registry. */
const ownerOption = (t: T, c: Contact): string => {
  const who = [c.details ? `${c.details.firstName} ${c.details.lastName}`.trim() : '', c.details?.organization ?? '', c.emailMasked ?? ''].filter((x) => x !== '');
  return who.length > 0 ? t('buy.owner.option', { label: c.label, who: who.join(', ') }) : c.label;
};
/** The choices a checkout keeps across Add funds (in the return address; never a contact's details): years, auto-renew,
 *  WHOIS privacy and the owner (a saved contact's handle, or "new"), as "3-0-w1-personal-0001" (an older address has no
 *  "w" part: the privacy default then). */
const keptChoices = (co: string | undefined): { years?: number; ar?: boolean; wp?: boolean; owner?: string } => {
  const m = co ? /^(\d{1,2})-([01])(?:-w([01]))?-(.+)$/.exec(co) : null;
  return m ? { years: Number(m[1]), ar: m[2] === '1', ...(m[3] !== undefined ? { wp: m[3] === '1' } : {}), owner: m[4] } : {};
};
/** The choices this name's checkout was left with for Billing (core's resume record: this account, this tab, 24 h): the
 *  browser's Back from there opens the checkout without them in its address. Undefined: it was not left that way. */
const leftWith = (name: string): string | undefined => {
  const r = commerce.readBuyResume();
  if (!r || !('domain' in r)) return undefined;
  const at = new URL(r.domain, 'http://hub.invalid/');
  return at.pathname === '/domains/new' && at.searchParams.get('quote') === name ? (at.searchParams.get('co') ?? undefined) : undefined;
};
/** The API's contact field names, as the form's fields (a refusal names one). */
const FIELD_OF_API: Readonly<Record<string, ContactField>> = {
  first_name: 'firstName', last_name: 'lastName', organization: 'organization', email: 'email', phone: 'phone', address1: 'address1', address2: 'address2',
  city: 'city', state: 'state', postal_code: 'postalCode', country: 'country',
};
/** The states in which a row of the account holds its name (the others: it never got it, or has it no more). */
const HOLDS_NAME: ReadonlySet<string> = new Set(['pending', 'active', 'expired', 'redemption', 'pending_delete']);
/** A held send of this name. */
const ofName = (name: string) => (identity: unknown): boolean => (identity as { n?: unknown } | null)?.n === name;
/** This page's address without the checkout (the palette's "Find a domain") counts as leaving it. */
const OWN_GUARD = ['quote'] as const;

/** How long, then whose: one column. On the web each stands in a box of its own, so no rule is drawn between them. */
function Pair({ children }: { children: ReactNode }) {
  return hostEnv().browserPage === true ? <div className={s.pair}>{Children.map(children, (c) => <div>{c}</div>)}</div> : <>{children}</>;
}

/** An order whose answer did not arrive, first in the window: what was sent, or what the last check saw, and behind the
 *  dots Stop tracking with this page's own question. `still`: nothing of it is out, so it can be stopped. */
function LostOrder({ sent, found, checks, hold, still, onStop }: { sent: string; found: string | null; checks: boolean; hold: string; still: boolean; onStop: () => unknown }) {
  const t = useStrings(strings);
  const k = useStrings(kitStrings);
  const question = useStopQuestion(hold, still);
  return (
    <>
      <LostAnswer sent={<span>{sent}</span>} found={found} checks={checks} attempt={hold} stopWarned onStop={() => question.ask(onStop)} />
      <ConfirmDialog
        overlayId="domains-buy-held-stop"
        isOpen={question.open}
        onOpenChange={(o) => !o && question.close()}
        title={k('held.dismissTitle')}
        body={t('held.buyDismissBody')}
        confirmLabel={k('held.dismissGo')}
        onConfirm={question.confirm}
      />
    </>
  );
}

/** `onDone`: the order was accepted (its id; null when the answer named none): the opener closes the drawer, then opens
 *  the order (a drawer with a send in flight refuses to be navigated away from). */
/** `availability`: what the opener's own check says of the name now ('gone': no longer available; 'unknown': no answer
 *  that says, e.g. its check again was refused or couldn't check it). Either keeps the form and offers no new purchase,
 *  and the wallet invites no top-up for it; a held order still recovers. `recheck`: the opener's way to check the name
 *  again, offered here while it is not known (the form stays). */
export function CheckoutDrawer({ result, availability = 'ok', recheck, onClose, onDone: opened }: {
  result: CheckResult; availability?: 'ok' | 'gone' | 'unknown'; recheck?: { run: () => void; busy: boolean }; onClose: () => void; onDone: (orderId: string | null) => void;
}) {
  const t = useStrings(strings);
  const buyLabel = useBuyLabel();
  const parts = useBuyParts();
  const tLink = useStrings(linkStrings);
  const name = result.name;
  const limits = useLimits();
  const tlds = useTlds();
  const contacts = useContacts();
  // The order was made (answered, or proved by a read): what it changed is read again (the name is taken now, the wallet
  // lower), then the opener opens it.
  const done = useRef(false);
  // Made, and its page about to open: Buy stays off until this panel is gone.
  const [made, setMade] = useState(false);
  const onDone = (orderId: string | null) => {
    if (done.current) return;
    done.current = true;
    setMade(true);
    void invalidate(buyReads);
    opened(orderId);
  };
  const tld = tldFor(name, tlds.data);
  // The terms are known only once both reads are in: the quote waits for them, so it never asks a term the ending refuses.
  const ready = limits.data !== undefined && tlds.data !== undefined;
  const minYears = Math.max(1, tld?.minYears ?? 1);
  // While a first-year discount runs, a name is sold for its shortest term only (the API refuses more).
  const discounted = result.price?.discount != null;
  // The longest term is the catalogue's (the longest one priced now); a row that says none offers only the shortest.
  const maxYears = discounted ? minYears : Math.max(1, Math.min(limits.data?.yearsPerOrder ?? 1, tld?.maxYears ?? minYears));
  const buy = useWrite<BuyVars, Accepted | null>('register');
  const held = heldFor(buy as never, ofName(name));
  const last = held.length > 0 ? held[held.length - 1]! : null;
  const heldIdent = last ? (last.identity as BuyIdent) : null;
  // The choices: while a send of this name is held, the ones it was sent with (the same send can then be repeated).
  // Back from Add funds: the choices made before it (the agreement is asked again; the quote is read again).
  const search = useSearch();
  const [, setCo] = useSearchParam('co');
  const go = useGo();
  const fundsServed = usePageLink('billing') !== null;
  const [returned] = useState(() => search.co ?? leftWith(name));
  const [kept] = useState(() => keptChoices(returned));
  useEffect(() => {
    if (returned === undefined) return;
    if (search.co !== undefined) setCo(undefined, { replace: true });
    void invalidate(['quote']);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, at the return
  }, []);
  const [picked, setYears] = useState<number | null>(kept.years ?? null);
  const [pick, setPick] = useState<string | null>(kept.owner === 'new' ? 'new' : null);
  const [fields, setFields] = useState<ContactFields>({ ...EMPTY_CONTACT, label: 'checkout' });
  // The country of the phone code the person chose themselves (null: the code follows the address). Kept here, as the
  // fields are: they are drawn anew after a saved owner was chosen and left again.
  const [phoneCountry, setPhoneCountry] = useState<string | null>(null);
  const [save, setSave] = useState(true);
  // The account's saved contacts are full: typed details can't be saved as one more (the API refuses the purchase then),
  // so the box is off and unticked, and says why.
  const contactsFull = !!limits.data?.contacts && limits.data.contacts.max !== null && limits.data.contacts.used !== null && limits.data.contacts.used >= limits.data.contacts.max;
  const saving = save && !contactsFull;
  const [autoRenew, setAutoRenew] = useState(kept.ar ?? true);
  // WHOIS privacy: the ending's support (true: included, false: not available), the person's choice (the catalogue's
  // default until they choose) and, for an ending without it, their acceptance that the details may be shown.
  const privacy = privacyOf(tld);
  const [wpPick, setWp] = useState<boolean | null>(kept.wp ?? null);
  const privacyStart = usePrivacyDefault(privacy !== null);
  const whoisOn = privacy === false ? false : (heldIdent?.wp ?? wpPick ?? privacyStart.data ?? true);
  const [publicOk, setPublicOk] = useState(false);
  const agreeBox = useRef<HTMLDivElement>(null);
  const alive = useRef(true);
  useEffect(() => () => {
    alive.current = false;
  }, []);
  const chosenYears = heldIdent?.y ?? picked;
  const years = chosenYears !== null && chosenYears >= minYears && chosenYears <= Math.max(minYears, maxYears) ? chosenYears : minYears;
  const quote = useQuote(ready ? { name, years } : null);
  // A price for another number of years than the one shown is not this purchase's price: as if none was read.
  const q = quote.data?.years === years ? quote.data : undefined;
  // The agreement the price read names (null: none).
  const agreementUrl = q && (q.agreementUrl ?? null);
  // A priced name whose ending the kept catalogue doesn't list yet (enabled since it was read): the catalogue is read
  // again once, and Buy waits for it (its privacy choice comes from that row).
  const [catalogueAsked, setCatalogueAsked] = useState<string | null>(null);
  const catalogueGap = limits.data !== undefined && tlds.data !== undefined && tld === undefined && !!q && !quote.error;
  useEffect(() => {
    if (!catalogueGap || catalogueAsked === name) return;
    setCatalogueAsked(name);
    void invalidate(['tlds']);
  }, [catalogueGap, catalogueAsked, name]);
  // Who owns it: a saved contact (the default one first), or details typed here (no saved contact: the only way).
  const saved = contacts.data;
  // The saved contacts could not be read: the owner is typed here (the fields show at once; the band offers Try again).
  // The default contact; none (the account has contacts but no default): the buyer picks one, never the first by itself.
  const defaultPick = saved ? (saved.find((c) => c.isDefault)?.id ?? (saved.length > 0 ? null : 'new')) : contacts.error ? 'new' : null;
  const keptPick = kept.owner && kept.owner !== 'new' && saved ? (byHandle(saved, kept.owner, (c) => contactHandle(c, saved))?.id ?? null) : null;
  // A contact picked here and deleted since is nobody: the buyer picks again, never the default one by itself.
  const pickGone = pick !== null && pick !== 'new' && saved !== undefined && !saved.some((c) => c.id === pick);
  // Back from Add funds with a saved contact that is not found any more (renamed or deleted meanwhile): nobody is chosen,
  // never the default in its place; the buyer picks again. "none" is a checkout that had no owner yet.
  const keptGone = !heldIdent && pick === null && saved !== undefined && kept.owner !== undefined && kept.owner !== 'new' && kept.owner !== 'none' && keptPick === null;
  const ownerPick = heldIdent ? heldIdent.c : pickGone || keptGone ? null : (pick ?? keptPick ?? defaultPick);
  // The owner as shown: a saved contact with the revision read (its updated_at), or the details as typed. Another one is
  // asked the agreement again; a held send keeps what it was sent with.
  const ownerShown = ownerPick === null ? null : ownerPick === 'new' ? `new@${JSON.stringify(fields)}` : `${ownerPick}@${saved?.find((c) => c.id === ownerPick)?.updatedAt ?? ''}`;
  const { agreed, can: canAgree, accept } = useAcceptance({ owner: ownerShown, url: agreementUrl, settled: q !== undefined && !quote.isFetching && !quote.error && !catalogueGap, kept: last !== null || buy.running });
  // The saved owner was changed after it was shown: until its new details are read, the agreement can't be given.
  const [recovering, setRecovering] = useState(false);
  // The row of this name the account has now (a failed try, an ended row), or none: a lost answer is proved by a new one.
  const prior = useNameRow(name);
  const before = prior.data === null ? [] : prior.data ? [prior.data.id] : null;
  const [key, setKey] = useState(buyKey);
  // The sends of this checkout, by key: the exact choices, so the same send can be made again (never the details after a
  // reload: a held send of typed details then offers Check again and Stop tracking only).
  const sent = useRef(new Map<string, BuyVars>());
  const pressing = useRef(false);
  const refusal = useRefusal();
  // "Wait for its answer" (a press refused because that order was out) goes once the answer is here.
  const clearBusy = () => {
    if (refusal.shown?.r.code === 'BUSY') refusal.clear();
  };
  // Refused because the name is already this account's (bought in another browser, or by someone else with it): the
  // sentence that says so. `looking`: the name's row is being read to know it, and Buy waits.
  const [taken, setTaken] = useState<string | null>(null);
  const [looking, setLooking] = useState(false);
  const lookBack = async (order: BuyIdent) => {
    clearBusy();
    setLooking(true);
    const row = await prior.refetch();
    if (!alive.current) return;
    setLooking(false);
    // Also a name that is this account's now though that order can't be proved (no row was known at its press): it opens.
    if (!row.error && row.data && (buyMade(order, row.data) || row.data.status === 'pending' || row.data.status === 'active')) return onDone(null);
    void invalidate(buyReads);
  };
  // An order for this name that is out from elsewhere (another tab, this page before it was loaded again): Buy waits for
  // its answer, never beside it. Ended without a hold: the name's row says whether it was made, and then opens it.
  const out = useSentElsewhere<BuyIdent>(buy as never, ofName(name), (k) => sent.current.has(k), {
    onEnded: (order) => void lookBack(order),
    onLost: (h) => {
      clearBusy();
      void buy.check(h).then((proved) => {
        if (proved && alive.current) onDone(null);
      });
    },
  });
  // A held order that leaves without this checkout's own answer or Stop tracking (`settled`): another tab proved it,
  // repeated it with success, had its refusal answered, or stopped tracking it. The name's row says which.
  const settled = useRef(new Set<string>());
  /** The held send whose last check saw no order yet. */
  const [seen, setSeen] = useState<string | null>(null);
  const lastHeld = useRef(last);
  useLayoutEffect(() => {
    const was = lastHeld.current;
    lastHeld.current = last;
    if (was && !last && !settled.current.has(was.hold)) void lookBack(was.identity as BuyIdent);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, as the held order leaves
  }, [last?.hold]);
  const [shown, setShown] = useState(false);
  const [presses, setPresses] = useState(0);
  const [again, setAgain] = useState(false);

  const sales = limits.data?.purchase;
  const here = moneyHere();
  const isNew = ownerPick === 'new';
  // Someone new starts with the account's email and the browser's country, in empty fields only (never over typed ones).
  const prefill = useOwnerPrefill();
  usePrefillEmpty(isNew, prefill, setFields);
  const blank: ContactFields = { ...EMPTY_CONTACT, label: 'checkout' };
  const typedOwner = JSON.stringify(fields) !== JSON.stringify(blank) && JSON.stringify(fields) !== JSON.stringify(withPrefill(blank, prefill));
  // The ending's own rules for the owner's details (plain letters, the whole name's length, the postal code), when said.
  const problems = isNew ? mergeProblems(withoutOptionalPostcode(contactProblems(fields), fields), contactLimits(fields, tld?.contactRules ?? null)) : {};
  delete (problems as Partial<Record<ContactField, unknown>>).label;
  const fix = Object.keys(problems).length > 0;
  // A saved owner is held to the ending's rules too (plain letters, the whole name, the postal code): one that needs a
  // change is named before the press, with the way to edit it (or to choose someone new). A fenced contact (no details
  // here) is left to the API's answer.
  const savedOwner = ownerPick && ownerPick !== 'new' ? saved?.find((c) => c.id === ownerPick) : undefined;
  const ownerRuleProblems = savedOwner?.details && tld?.contactRules ? contactLimits(savedOwner.details, tld.contactRules) : {};
  const ownerRuleField = heldIdent ? undefined : firstProblem(ownerRuleProblems);
  const ownerRule = ownerRuleField ? ownerRuleProblems[ownerRuleField] : undefined;
  const ownerRuleText = ownerRule && ownerRuleField
    ? t('buy.owner.rulesProblem', { field: t(`contact.f.${ownerRuleField}`), problem: t(ownerRule.key as never, ownerRule.vars) })
    : undefined;
  const focus = shown ? firstProblem(problems) : undefined;
  const err = (k: ContactField): string | undefined => {
    const p = shown ? problems[k] : undefined;
    return p ? t(p.key as never, p.vars) : undefined;
  };
  const onField = (k: ContactField) => (v: string) => {
    // Typed while "someone new" was only the fallback (the contacts could not be read): it stays the owner when they are.
    if (pick === null && ownerPick === 'new') setPick('new');
    setFields((cur) => ({ ...cur, [k]: v }));
  };
  // Saved as a contact only when the box was shown and ticked (it is not shown while the contacts could not be read).
  // A saved owner goes with the updated_at the buyer saw: one changed since is refused, never registered as it is now.
  const owner = (): Owner | null => (ownerPick === null ? null
    : ownerPick === 'new' ? { kind: 'new', fields, save: saving && saved !== undefined }
      : { kind: 'saved', id: ownerPick, updatedAt: saved?.find((c) => c.id === ownerPick)?.updatedAt ?? null });
  const lim = limits.data;
  const dayFull = lim?.registrationsDay && lim.registrationsDay.max !== null && lim.registrationsDay.used !== null && lim.registrationsDay.used >= lim.registrationsDay.max;
  const heldFull = lim?.domainsHeld && lim.domainsHeld.max !== null && lim.domainsHeld.used !== null && lim.domainsHeld.used >= lim.domainsHeld.max;
  // A held send is repeated only as it was sent: its choices are here (this tab), or it named a saved contact.
  const resend = last !== null && (sent.current.has(heldIdent!.key) || buyResendable(last.identity));
  // Why Buy is off, the first that applies (the button and the footer say it).
  // A held send is repeated as it was sent, whatever the current price, wallet or limits say (the API answers the first
  // order for its key, or makes it within the total it named): only a send that cannot be repeated is off.
  // A new send needs a price read now: one being read again, or whose read again failed, is not the total to send (the
  // last one stays on screen until then).
  // What the person still has to give, after the price and the limits: the owner (and one the ending can take), the WHOIS
  // note of an ending without privacy, the agreement.
  const choicesOff = ownerPick === null ? t(saved ? 'buy.owner.pick' : 'buy.off.owner')
    : ownerRule ? t('buy.off.ownerRules')
      : privacy === false && !publicOk ? t('buy.off.publicWhois')
        : !agreed || recovering ? t('buy.off.agree')
          : undefined;
  // No price: the reads before it failed, or the price read is done and gave none (while it is being read: "Getting").
  const reading = !ready || quote.isPending || quote.isFetching || looking || made || (catalogueGap && (catalogueAsked !== name || tlds.isFetching));
  const noPrice = ((limits.error ?? tlds.error) && !ready) || (!reading && (!q || quote.error || catalogueGap));
  // The price is said only where it can be bought at: not while the catalogue doesn't list the ending (nothing here says
  // a price and, beside it, that none is known).
  const priced = q !== undefined && !quote.error && !catalogueGap;
  const off = out ? parts.out
    : last ? (resend ? undefined : t('buy.off.held'))
    : taken !== null ? taken
    : availability !== 'ok' ? (availability === 'gone' ? t('buy.off.gone') : t('buy.off.recheck'))
      : noPrice || reading || !q ? (noPrice ? t('buy.off.noPrice') : t('buy.off.price'))
      : dayFull || heldFull ? (dayFull ? t('buy.off.dayFull', { max: lim!.registrationsDay!.max ?? 0 }) : t('buy.off.heldFull', { max: lim!.domainsHeld!.max ?? 0 }))
        : q.coverage === 'covers_nothing' ? t('buy.off.wallet')
          : choicesOff;
  // What a press agrees to: the name, the years and the total. Another one takes no press for a moment after it is drawn: the second
  // press was meant for the one before. While there is no price, the last one still counts as the one before; the tick is no part of it.
  const terms = useRef('');
  if (priced && !reading && !last) terms.current = `${name}|${years}|${q.totalCents}`;
  const armed = useGateArm(terms.current, { arrivals: false });
  // As the button and the footer say it: marked fields come before the agreement (correcting one asks it again).
  const offSaid = off === t('buy.off.agree') && shown && fix && !last ? t('contact.fixFields') : off;

  /** One send: done goes to the order; a refusal stays here and says why; a lost answer is held with its choices. */
  const send = async (vars: BuyVars) => {
    if (pressing.current) return;
    pressing.current = true;
    sent.current.set(vars.key, vars);
    try {
      const r = await buy.run(vars);
      // A lost answer is read back at once: a read that proves the order opens it, as Check again would.
      if (r.outcome === 'pending' && r.hold) {
        void sendProved(r.hold).then((proved) => {
          if (proved && alive.current) onDone(null);
        });
      }
      const sameKey = held.filter((h) => (h.identity as BuyIdent).key === vars.key);
      if (r.outcome === 'done') {
        setMade(true);
        for (const h of sameKey) settled.current.add(h.hold);
        for (const h of sameKey) await buy.settle(h);
        return onDone((r.data as Accepted | null | undefined)?.order.id ?? null);
      }
      if (r.outcome === 'failed' && !r.cancelled && r.code === 'IDEMPOTENCY_INTENT_MISMATCH') {
        // The key's first send reached Hoody with other choices: that send is settled, its result is on the account.
        for (const h of sameKey) await buy.settle(h);
        void invalidate(['domain', 'domains', 'orders']);
      }
      // The same key's refusal, recorded by the API at the first try and answered again now: that first try is settled
      // (it was refused before any charge), the form opens again and the next press is a new order with a new key.
      if (r.outcome === 'failed' && !r.cancelled && vars.key === heldIdent?.key && r.code !== undefined && RECORDED_BUY.has(r.code)) {
        for (const h of sameKey) settled.current.add(h.hold);
        for (const h of sameKey) await buy.settle(h);
      }
      if (r.outcome === 'failed' && !r.cancelled && recorded(r.status)) setKey(buyKey());
      // The price moved or the wallet is short: the quote is read again, once (the new total shows before the next press).
      if (r.outcome === 'failed' && !r.cancelled && (r.code === 'CHARGE_EXCEEDS_MAX' || r.code === 'INSUFFICIENT_BALANCE')) void quote.refetch();
      // Ticked for the price before: the new total asks for its own tick.
      if (r.outcome === 'failed' && !r.cancelled && r.code === 'CHARGE_EXCEEDS_MAX') accept(false);
      // Not available: perhaps because it is this account's already (this browser's lock on the name reaches no other one).
      // The name's own row says so; no row, or no answer, leaves the refusal's own sentence.
      if (r.outcome === 'failed' && !r.cancelled && r.code === 'DOMAIN_NOT_AVAILABLE') {
        setLooking(true);
        const row = await prior.refetch();
        if (!alive.current) return;
        setLooking(false);
        if (!row.error && row.data && HOLDS_NAME.has(row.data.status)) {
          const text = parts.mine(name, row.data.status === 'pending');
          setTaken(text);
          return refusal.show({ title: t('buy.failed', { name }), r, text, go: { label: parts.open, onPress: () => onDone(null) } });
        }
      }
      // Switched off: said as money (nothing was charged), with the wait the API named.
      // The saved owner was changed after it was shown: read the contacts again and ask for the owner (and the agreement) again.
      if (r.outcome === 'failed' && !r.cancelled && r.code === 'DOMAIN_CONTACT_INVALID' && r.refusalData?.field?.[0] === 'contact_updated_at') {
        accept(false);
        setRecovering(true);
        void contacts.refetch().finally(() => {
          if (alive.current) setRecovering(false);
        });
        return refusal.show({ title: t('buy.failed', { name }), r, text: t('buy.ownerChanged') });
      }
      // One of the owner's details can't be used for this ending (the refusal names the field): said with that field, and
      // how to go on (edit the contact, or someone new). Nothing was charged.
      const badField = r.outcome === 'failed' && !r.cancelled && r.code === 'DOMAIN_CONTACT_INVALID' ? r.refusalData?.field?.[0] : undefined;
      const badKey = badField ? FIELD_OF_API[badField] : undefined;
      if (badKey) return refusal.show({ title: t('buy.failed', { name }), r, text: t('buy.ownerFieldRefused', { field: t(`contact.f.${badKey}`) }) });
      // The saved contacts are full, so typed details could not be saved as one more: the box goes off, and the next
      // press buys without saving them.
      if (r.outcome === 'failed' && !r.cancelled && r.code === 'DOMAIN_LIMIT_REACHED' && r.refusalData?.limit?.[0] === 'contacts') {
        setSave(false);
        void invalidate(['limits']);
        return refusal.show({ title: t('buy.failed', { name }), r, text: t('buy.contactsFullRefused') });
      }
      // An ending without WHOIS privacy the page did not know of (an older catalogue read): nothing was charged; the
      // catalogue is read again, so the note to accept shows.
      if (r.outcome === 'failed' && !r.cancelled && r.code === 'REGISTRATION_AGREEMENT_REQUIRED' && r.refusalData?.field?.[0] === 'accept_public_whois') {
        void invalidate(['tlds']);
        return refusal.show({ title: t('buy.failed', { name }), r, text: t('buy.privacy.acceptFirst') });
      }
      // A send of a held order again that is not placed now: its first try may still have gone through (the held band
      // says so), so only this one is said to have charged nothing.
      if (r.outcome === 'failed' && !r.cancelled && r.code === 'DOMAINS_TEMPORARILY_UNAVAILABLE' && vars.key === heldIdent?.key) {
        return refusal.show({ title: t('buy.failed', { name }), r, text: t('refusal.heldNotNow') });
      }
      // "Switched off" only when the switch is off; otherwise it couldn't be placed now (one ending, a pause), try later.
      if (r.outcome === 'failed' && !r.cancelled && r.code === 'DOMAINS_TEMPORARILY_UNAVAILABLE') {
        return refusal.show({ title: t('buy.failed', { name }), r, text: sales === false ? t('refusal.moneyOff') : t('refusal.moneyNotNow') });
      }
      refusal.settle(t('buy.failed', { name }), r);
    } finally {
      pressing.current = false;
    }
  };
  const press = () => {
    if (off !== undefined || !armed()) return;
    setShown(true);
    setPresses((n) => n + 1);
    if (last) return setAgain(true);
    if (fix) return;
    const o = owner();
    if (!o || !q) return;
    // WHOIS privacy is sent for every ending the catalogue says it for (the choice, or off for an ending without it, with
    // the acceptance); an ending it says nothing for leaves it to the account's default.
    const wp = privacy === null ? {} : { whoisPrivacy: whoisOn, ...(privacy === false ? { acceptPublicWhois: true } : {}) };
    void send({ name, years, owner: o, autoRenew, maxCents: q.totalCents, key, before, ...wp });
  };
  const sendAgain = () => {
    setAgain(false);
    // (Repeated in another tab while the question stood: that one is waited for.)
    if (!last || !heldIdent || out) return;
    const kept = sent.current.get(heldIdent.key);
    const vars: BuyVars = kept
      ? { ...kept, resend: resendOf(last) }
      // After a reload: rebuilt from the hold, with the owner's updated_at it was sent with (the same request again).
      // The privacy choice and the acceptance as they were sent (a send made without them goes again without them).
      : {
          name, years: heldIdent.y, owner: { kind: 'saved', id: heldIdent.c, updatedAt: heldIdent.u ?? null }, autoRenew: heldIdent.ar, maxCents: heldIdent.max, key: heldIdent.key, resend: resendOf(last),
          before: heldIdent.before, ...(heldIdent.wp !== undefined ? { whoisPrivacy: heldIdent.wp } : {}), ...(heldIdent.pw ? { acceptPublicWhois: true } : {}),
        };
    void send(vars);
  };

  const discount = q?.discount ?? null;
  // The wallet's answer. Short while the name is available: its own row says what is missing, with Add funds (back to
  // this checkout with its choices) and Check balance. A name taken, or not known now, invites no top-up: the short
  // wallet is still said, as a plain fact.
  const topUp = availability === 'ok' && taken === null;
  // A short-wallet refusal kept on screen asks for no top-up either once the name is no longer available or not known.
  const refused = refusal.shown && !topUp && refusal.shown.text === undefined && refusal.shown.r.code === 'INSUFFICIENT_BALANCE'
    ? { ...refusal.shown, text: t('buy.walletShortRefused') }
    : refusal.shown;
  const walletShort = q?.coverage === 'covers_nothing' && sales !== false && here && topUp;
  // The wallet's answer when it fits in a plain fact (covers the term, unknown, buying is off, or no top-up is invited).
  const coverage = q?.coverage === 'covers_term' ? t('quote.covers')
    : q?.coverage === 'covers_nothing' ? t('quote.coversNot')
      : q?.coverage === 'other' ? t('renew.coverage.other') : null;
  // Add funds comes back to this checkout with its choices; never from the price-only view (nothing can be bought there).
  // The owner's word in that address. "none" only when nobody was ever chosen: the default contact is used on the return.
  // A choice brought back keeps its word while the contacts are not read and when it is gone from them. A picked contact
  // that has left the list gives a word no contact has (a handle has no dot), so nobody is chosen on the return.
  const pickedContact = saved?.find((c) => c.id === ownerPick);
  const ownerWord = pick === null && kept.owner && (saved === undefined || keptGone) ? kept.owner
    : pickGone ? 'contact.gone'
      : ownerPick === null || ownerPick === 'new' ? (ownerPick ?? 'none')
        : pickedContact ? contactHandle(pickedContact, saved) : 'contact.gone';
  const co = privacy === null ? `${years}-${autoRenew ? 1 : 0}-${ownerWord}` : `${years}-${autoRenew ? 1 : 0}-w${whoisOn ? 1 : 0}-${ownerWord}`;
  const fundsBack = `/domains/new?quote=${encodeURIComponent(name)}&co=${encodeURIComponent(co)}`;
  const fundsHref = q?.coverage === 'covers_nothing' && sales !== false && here && topUp ? billingLinks.funds(fundsBack) : undefined;
  // Add funds may go through a payment provider: Billing's payment-return band then offers the way back here (core's
  // resume record, this account only), as it does for a plan that was waiting. Written when Add funds leaves this
  // checkout (FundsPress), never by showing a short wallet or by staying after the leave question.
  const onFunds = () => void commerce.writeDomainResume(commerce.shownOwner(capture()), fundsBack, name);
  // Typed details: Add funds opens in a new tab, with no way back in it (that would be a second checkout, empty) and no
  // resume record here (this tab goes nowhere). Check balance reads the wallet again on this form.
  // One button in both cases, so nothing moves with the first typed letter: only its arrow changes (both take the same room).
  const beside = typedOwner && fundsBeside();
  const failed = quote.error && quote.error.code !== 'DOMAINS_TEMPORARILY_UNAVAILABLE' ? refusalText(t, quote.error.code) : null;
  // The reasons the wallet row gives itself, each by name (the page anatomy check measures them); any other one reads
  // "Couldn't get the price." there and stands in full in the notice by the price below.
  const why = quote.error?.code === 'RATE_LIMIT_EXCEEDED' ? t('refusal.RATE_LIMIT_EXCEEDED')
    : quote.error?.code === 'DOMAIN_NOT_AVAILABLE' ? t('refusal.DOMAIN_NOT_AVAILABLE')
      : quote.error?.code === 'DOMAIN_PREMIUM_UNSUPPORTED' ? t('refusal.DOMAIN_PREMIUM_UNSUPPORTED')
        : t('buy.priceFailed');
  // Check again that failed: the row stays while the last price is known, says why and offers Try again on the same
  // button (the focus stays on it). Buy is off until a price is read (`off`). A read refused for this name (not a passing
  // failure) invites no top-up. Only where this Hub serves Billing.
  const addFunds = fundsServed && !(quote.error && recorded(quote.error.status ?? undefined)) ? (beside ? billingLinks.funds() : fundsHref) : undefined;
  // Check again that finds the wallet covers it: the row goes, and the next heading of the form takes the focus.
  const checkAgain = useFocusHandOff(() => void focusSection('domains-checkout-form'));
  // Not while the catalogue doesn't list the ending: no price is said then, here either.
  const walletRow = walletShort && q && !last && ready && !quote.isPending && !catalogueGap ? (
    <SettingGroup>
      <SettingRow
        label={t('quote.wallet')}
        help={quote.error ? why : t('buy.walletShortHelp', { price: cents(q.totalCents) ?? '' })}
        actions={
          <>
            {addFunds ? (
              <FundsPress href={fundsHref} onFunds={onFunds}>
                <LinkButton
                  size="sm"
                  href={addFunds}
                  iconEnd={beside ? 'external' : 'chevron-right'}
                  {...(beside ? { target: '_blank', rel: 'noopener noreferrer', 'aria-label': `${t('buy.addFunds')} ${tLink('ext.newTab')}` } : {})}
                >
                  {t('buy.addFunds')}
                </LinkButton>
              </FundsPress>
            ) : null}
            <TextButton ref={checkAgain} busy={quote.isFetching} onPress={() => void quote.refetch()}>
              {t(quote.error ? 'tryAgain' : 'buy.checkBalance')}
            </TextButton>
          </>
        }
      />
    </SettingGroup>
  ) : null;
  const pre = limits.error ?? tlds.error ?? null;
  // The Term shown: a held send's own years, the ones Send the same order again sends (even outside today's range).
  const termYears = heldIdent ? heldIdent.y : years;
  const options = (heldIdent ? [heldIdent.y] : Array.from({ length: Math.max(1, maxYears - minYears + 1) }, (_, i) => minYears + i)).map((y) => ({ value: String(y), label: t('quote.years', { count: y }) }));
  // The ending's later prices, said before buying: renewing after expiry and restoring; and, for an ending
  // that renews for several years at once, what one renewal charges.
  const term = Math.max(1, tld?.minYears ?? 1);
  const renewalFacts = term > 1 && q?.renewalChargeCents != null ? [{ label: t('quote.renewsEvery', { count: term }), value: cents(q.renewalChargeCents * term) ?? t('notYet') }] : [];
  const lateFacts = [
    // An ending with no grace period: renewing after expiry is never offered there (never "not available yet").
    { label: t('col.lateRenew'), value: noLateRenewal(tld) ? t('price.notOffered') : cents(tld?.postExpiryCents) ?? t('notYet') },
    // The API sends no restore price wherever a restore can't be made: never "not available yet".
    { label: t('col.restore'), value: cents(tld?.restoreCents) ?? t('price.notOffered') },
  ];
  // A held send is repeated as it was sent: its own term and the most it may charge, never today's quote.
  const heldFacts = heldIdent ? (
    <Facts
      layout="spec"
      columns={1}
      label={t('quote.facts')}
      items={[
        { label: t('buy.heldMax'), value: cents(heldIdent.max) ?? t('notYet') },
        { label: t('quote.term'), value: t('quote.years', { count: heldIdent.y }) },
      ]}
    />
  ) : null;
  // Where it can be bought: the shared purchase look. The price-only view (buying off, or bought elsewhere) keeps its list.
  const buyable = sales !== false && here;
  const priceFacts = q && buyable ? (
    <BuyPrice
      name={name}
      years={years}
      q={q}
      firstYear={discount?.registerCents ?? tld?.registerCents}
      // A short wallet has its own row under the term.
      wallet={walletShort || !coverage ? null : q.coverage === 'covers_nothing' ? { says: coverage } : { covers: coverage }}
      renewal={renewalFacts}
      late={lateFacts}
    />
  ) : q ? (
    <Facts
      layout="spec"
      label={t('quote.facts')}
      items={[
        {
          label: t('quote.dueNow'),
          value: discount ? (
            <CellLines>
              <Amount value={cents(q.totalCents) ?? t('notYet')} />
              <RowNote>{t('quote.discountMeta', { list: cents(discount.listRegisterCents) ?? '', date: formatDate(discount.endsAt) })}</RowNote>
            </CellLines>
          ) : (
            <Amount value={cents(q.totalCents) ?? t('notYet')} />
          ),
        },
        // Louder when it is at least twice the first year's price.
        { label: t('quote.thenYear'), value: <ThenPrice first={discount?.registerCents ?? tld?.registerCents} renew={q.renewalChargeCents} /> },
        { label: t('quote.until'), value: q.newExpiresAt ? formatDay(q.newExpiresAt) : t('notYet') },
        ...(!walletShort && coverage ? [{ label: t('quote.wallet'), value: coverage }] : []),
        ...renewalFacts,
        ...lateFacts,
      ]}
    />
  ) : null;
  const money = (
    <>
      {pre && !ready ? (
        <Band
          tone="warn"
          icon="warn"
          error={pre}
          actions={
            <Button
              variant="secondary"
              size="sm"
              icon="reload"
              busy={limits.isFetching || tlds.isFetching}
              onPress={() => {
                void limits.refetch();
                void tlds.refetch();
              }}
            >
              {t('tryAgain')}
            </Button>
          }
        >
          {t('quote.failed')}
        </Band>
      ) : heldFacts ? (
        heldFacts
      ) : !ready || quote.isPending || (catalogueGap && reading) ? (
        <Band tone="neutral" icon="hourglass">{t('quote.reading')}</Band>
      ) : !priced && (buyable || !q || quote.error) ? (
        // (Where nothing can be bought, a price read for an ending the catalogue doesn't list yet is still a price.)
        <Band
          tone="warn"
          icon="warn"
          error={quote.error}
          actions={
            <Button
              variant="secondary"
              size="sm"
              icon="reload"
              busy={quote.isFetching}
              onPress={() => {
                if (catalogueGap) void tlds.refetch();
                void quote.refetch();
              }}
            >
              {t('tryAgain')}
            </Button>
          }
        >
          {failed ?? t('buy.priceFailed')}
        </Band>
      ) : (
        priceFacts
      )}
      {buyable && (
        <div ref={agreeBox}><AgreementBox who="buy" url={agreementUrl} isSelected={agreed || last !== null} onChange={accept} isDisabled={recovering || (last === null && !canAgree)} /></div>
      )}
    </>
  );
  const summary = buyable ? money : <FormSection title={t('quote.facts')}>{money}</FormSection>;
  // In the checkout the part's title says what the field is, so its own name is only read out.
  const years$ = ready ? (
    <Select {...(buyable ? { 'aria-label': t('quote.term') } : { label: t('quote.term') })} options={options} value={String(termYears)} onChange={(v) => setYears(Number(v))} isDisabled={options.length < 2 || last !== null} {...(options.length < 2 && !heldIdent ? { description: discounted ? t('quote.offerTerm') : t('quote.oneTerm', { count: termYears }) } : {})} />
  ) : null;

  // A held send of this name: its band (Check again reads the name's own row; Stop tracking is warned). Shown also while
  // buying is off, so a send that may have gone through is never left without them (only sending it again waits).
  const heldBands = held.map((h) => (
    <HeldBand
      key={h.hold}
      text={t('held.buy', { name })}
      readOnly={false}
      // A read that proves the order was made opens the domain (its Orders tab has the order).
      onCheck={async () => {
        if (await buy.check(h)) onDone(null);
      }}
      onDismiss={() => {
        settled.current.add(h.hold);
        return buy.stop(h);
      }}
      overlayId="domains-buy-held-stop"
      // Out again from another tab: nothing here checks it, or stops tracking it, until that answer.
      inFlight={buy.checking || buy.running || out !== null}
      // No row was known at the press (the read before it failed): no read can prove this send.
      dismissOnly={(h.identity as BuyIdent).before === null}
      dismissBody={t('held.buyDismissBody')}
      attempt={h.hold}
    />
  ));

  // One such send in a browser: the Hub's one bar for a lost answer, and its two buttons in the window's foot. Several, or
  // one sent again from another tab: a band each, as before.
  const lost = hostEnv().browserPage === true && held.length === 1 && out === null ? last : null;
  const provable = lost !== null && heldIdent?.before !== null;
  const look = () => {
    if (!lost) return;
    setSeen(null);
    runCheck(async () => {
      if (await buy.check(lost)) onDone(null);
      else setSeen(lost.hold);
    }, () => undefined);
  };

  // Buying is off for now, or happens elsewhere: the price, and where it is bought (or that it opens later).
  if (sales === false || !here) {
    return (
      <Drawer
        resizeKey="domains-quote"
        overlayId="domains-quote"
        size="sm"
        height="fit"
        isOpen
        onOpenChange={(o) => (o ? undefined : onClose())}
        title={name}
        subtitle={t('quote.subtitle')}
        primary={here ? <Button variant="primary" isDisabled disabledReason={t('quote.buyNotOpen')}>{t('quote.register')}</Button> : undefined}
        reason={here ? t('quote.buyNotOpen') : undefined}
        cancel={t('close')}
      >
        <Stack gap={4}>
          {!here && <MoneyElsewhere path={`/domains/new?quote=${encodeURIComponent(name)}`} />}
          {heldBands}
          {years$ && <FormSection>{years$}</FormSection>}
          {summary}
        </Stack>
      </Drawer>
    );
  }

  const price = q ? (cents(q.totalCents) ?? '') : '';
  const contactsBand = contacts.error ? (
    <Band tone="warn" icon="warn" error={contacts.error} actions={<Button variant="secondary" size="sm" icon="reload" busy={contacts.isFetching} onPress={() => void contacts.refetch()}>{t('tryAgain')}</Button>}>
      {t('buy.owner.failed')}
    </Band>
  ) : null;
  // Something was chosen or typed that leaving would lose (a held send keeps its own): the way back from Add funds brings
  // neither the tick for public details nor an unticked "Save as a contact" with it. Typed details count also while a
  // saved owner is chosen: choosing "someone new" again shows them, so they are still there to lose.
  const dirty = !last && !made && taken === null && (agreed || (privacy === false && publicOk) || typedOwner || (isNew && !save));
  const web = hostEnv().browserPage === true;
  const ownerOptions = [...(saved ?? []).map((c) => ({ value: c.id, label: ownerOption(t, c) })), { value: 'new', label: t('buy.owner.new') }];
  return (
    <>
      <Drawer
        resizeKey="domains-checkout"
        overlayId="domains-checkout"
        size="md"
        isOpen
        onOpenChange={(o) => (o ? undefined : onClose())}
        title={t('buy.title', { name })}
        {...(web ? { subtitle: t('buy.dnsNote') } : {})}
        busy={buy.running}
        dirty={dirty}
        // Only while there is something to lose: an order on its way is kept by the page, as before.
        {...(dirty && !buy.running ? { guardParams: OWN_GUARD } : {})}
        reasonIcon="info"
        // Only the agreement is missing: the line leads to its box, and nowhere while the box is off (the owner is being read again).
        // A short wallet: it leads to Add funds, as the wallet row under the term. Once something would be lost by leaving it is
        // only said: the row's Add funds keeps typed details, and writes the way back only when this checkout is really left.
        // Only said, too, while an order is on its way.
        // Already this account's: the band above says it, and once it is dismissed this line does, and opens the domain.
        reason={taken !== null && off === taken ? (refusal.shown ? undefined : <ReasonLine onPress={() => onDone(null)}>{taken}</ReasonLine>)
          : offSaid !== undefined && offSaid === t('buy.off.agree') && !recovering ? <ReasonLine box={agreeBox}>{offSaid}</ReasonLine>
          : off !== undefined && fundsHref && fundsServed && !dirty && !buy.running && off === t('buy.off.wallet') ? <ReasonLine onPress={() => { onFunds(); go(fundsHref); }}>{off}</ReasonLine>
          : provable ? undefined : offSaid ?? (shown && fix && !last ? t('contact.fixFields') : undefined)}
        topNote={refusal.shown || last ? presses : null}
        // The name's check again was refused or couldn't check it (the footer's reason says to check it again): checked
        // again from here, keeping what was chosen and typed.
        {...(availability === 'unknown' && !last && recheck
          ? { secondary: <Button variant="secondary" icon="reload" busy={recheck.busy} onPress={recheck.run}>{t('buy.recheckGo')}</Button> }
          : provable && resend ? { secondary: <LostAnswerResend onResend={press} isDisabled={buy.checking || buy.running} /> } : {})}
        {...(last ? { cancel: t('close') } : {})}
        primary={provable ? <LostAnswerCheck onCheck={look} checking={buy.checking || buy.running} /> :
          // A read again that failed: the last price is no price to buy at, so the button names none (`off` says why).
          <Button variant="primary" literal={!last && priced} busy={buy.running || looking || made} isDisabled={off !== undefined} disabledReason={offSaid} onPress={press}>
            {last ? t('buy.again') : priced ? buyLabel(name, price) : t('buy.ctaNoPrice')}
          </Button>
        }
      >
        <Form id="domains-checkout-form" layout="bare" busy={buy.running} locked={last !== null} onSubmit={press}>
          <Stack gap={4}>
            {lost ? (
              <LostOrder
                sent={t('held.buy', { name })}
                found={seen === lost.hold ? t('lost.found') : null}
                checks={provable}
                hold={lost.hold}
                still={!buy.checking && !buy.running}
                onStop={() => {
                  settled.current.add(lost.hold);
                  return buy.stop(lost);
                }}
              />
            ) : heldBands}
            <RefusalBand refused={refused} onDismiss={refusal.clear} />
            {/* The web window's head names it already. */}
            {!web && <BuyName name={name} />}
            <Pair>
            {/* The question is asked only while it can be answered: the years are read first. */}
            <FormSection {...(years$ ? { title: parts.years } : {})}>
              {years$}
              {walletRow}
              <Checkbox isSelected={heldIdent ? heldIdent.ar : autoRenew} onChange={setAutoRenew} label={t('buy.renewal.auto', { days: 35 })} />
            </FormSection>
            <FormSection title={parts.owner} description={isNew ? undefined : t('buy.accuracy')}>
              {contactsBand}
              {saved !== undefined || contacts.error ? (
                <Select
                  label={t('buy.owner.label')}
                  options={ownerOptions}
                  value={ownerPick ?? undefined}
                  onChange={(v) => setPick(v)}
                  placeholder={t('buy.owner.pick')}
                  // A saved owner this ending can't take as it is: the field and its plain spelling, under the choice.
                  {...(ownerRuleText ? { errorMessage: ownerRuleText } : keptGone ? { errorMessage: t('buy.owner.gone') } : {})}
                />
              ) : (
                <Select label={t('buy.owner.label')} options={[]} value={undefined} onChange={() => undefined} placeholder={t('buy.off.owner')} isDisabled />
              )}
              {ownerRule && savedOwner ? <PageLinkTo href={`${links.contacts}?contact=${contactHandle(savedOwner, saved)}`}>{t('buy.owner.edit')}</PageLinkTo> : null}
              {isNew && saved !== undefined && (
                <Checkbox
                  isSelected={saving}
                  onChange={setSave}
                  label={t('buy.owner.save')}
                  isDisabled={contactsFull}
                  {...(contactsFull ? { description: t('buy.owner.saveFull', { max: limits.data?.contacts?.max ?? 0 }) } : {})}
                />
              )}
            </FormSection>
            </Pair>
            {isNew && (saved !== undefined || contacts.error) ? <OwnerFields f={fields} draft={{ country: phoneCountry, onCountry: setPhoneCountry }} onField={onField} err={err} problem={(k) => (shown ? problems[k] : undefined)} focus={focus} /> : null}
            {privacy === null ? null : (
            <FormSection title={t('privacy.title')}>
              {privacy === false ? (
                <>
                  <Band tone="warn" icon="eye" /* noDetails: what this ending offers, not a failed request */>{t('buy.privacy.none', { tld: tld?.tld ?? '' })}</Band>
                  <Checkbox isSelected={publicOk || heldIdent?.pw === true} onChange={setPublicOk} label={t('buy.privacy.accept')} isDisabled={last !== null} />
                </>
              ) : (
                // Off, its label says what that means (the details may be shown), so nothing else needs saying here.
                <Switch
                  label={!whoisOn ? t('buy.privacy.offNote') : privacy === true ? t('buy.privacy.included') : t('privacy.switch')}
                  isSelected={whoisOn}
                  onChange={setWp}
                  isDisabled={last !== null}
                />
              )}
            </FormSection>
            )}
            {summary}
          </Stack>
        </Form>
      </Drawer>
      <ConfirmDialog
        overlayId="domains-buy-again"
        isOpen={again}
        onOpenChange={(o) => (o ? undefined : setAgain(false))}
        title={t('buy.againTitle', { name })}
        body={t('buy.againBody', { price: heldIdent ? (cents(heldIdent.max) ?? '') : '' })}
        confirmLabel={t('buy.againGo')}
        busy={buy.running}
        onConfirm={sendAgain}
      />
    </>
  );
}
