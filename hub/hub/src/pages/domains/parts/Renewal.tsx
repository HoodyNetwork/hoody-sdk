// A domain's renewal, on its Overview: what renews when and for how much, and the person's two controls: Renew now (pay
// for more years today) and Renewal settings (auto-renew on or off, how many days before expiry it is charged).
//
// While buying and renewing are switched off (limits purchase_enabled false) the facts show with the sentence that says
// renewal can't be changed here yet, and no control. The terminal and the standalone Hub show the facts and say where
// renewing happens (money.tsx). A renewal is money like a purchase: one key per Renew now, its total the most it may
// charge, sent against the expiry the person saw (expected_expires_at), so it is never applied twice; a lost answer is
// held (Check again reads the domain: a moved expiry proves it) and repeated only as it was sent, after a question.
import { capture, commerce, hostEnv } from '@core';
import {
  Band, Button, CellLines, ConfirmDialog, Drawer, Facts, Form, FormSection, HeldBand, NumberField, PageLinkTo, RowNote, Select, SettingGroup, SettingRow, Stack, StatusLine, Switch, TextButton,
  focusSection, useDrawerParam, useGateArm, useGo, useSearch, useSearchParam, useStrings,
} from '@kit';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { links as billingLinks } from '../../billing/links';
import { links as supportLinks } from '../../support/links';
import { buyKey, invalidate, renewReached, renewReads, resendOf, useDomain, useLimits, useQuote, useSentElsewhere, useTlds, useWrite, type AutoRenewVars, type RenewIdent, type RenewVars } from '../data';
import { links } from '../links';
import { LEAD_DAYS, abuseHeld, cents, graceNeedsSupport, inGrace, renewYears, renewalTerms, renewalWindowClosed, tldFor, type Accepted, type AutoRenewAnswer, type Domain } from '../logic';
import strings from '../strings.en.json';
import { About } from './About';
import { useBuyParts } from './BuyPrice';
import { Amount } from './Collection';
import { RefusalBand, formatDay, heldFor, ofDomain, onOff, refusalText, useFocusHandOff, useRefusal } from './common';
import { FundsPress } from './funds';
import { MoneyElsewhere, moneyHere } from './money';

/** The renew refusals the API raises only after its replay probe found no earlier answer for the key: one of these for a
 *  held key is the first try's own refusal, recorded and answered again (permission, schema, rate-limit and deletion
 *  refusals can come before the probe, so they prove nothing). */
const RECORDED_RENEW: ReadonlySet<string> = new Set([
  'INSUFFICIENT_BALANCE', 'CHARGE_CONFIRMATION_REQUIRED', 'CHARGE_EXCEEDS_MAX', 'DOMAIN_TLD_NOT_SUPPORTED', 'DOMAIN_TERM_TOO_SHORT', 'DOMAIN_LIMIT_REACHED',
  'DOMAIN_NOT_RENEWABLE', 'DOMAIN_EXPIRY_CHANGED', 'DOMAIN_RENEW_TOO_LONG', 'DOMAIN_OPERATION_IN_PROGRESS',
]);
/** A refusal the API records under its key (every 4xx but 429): the next press needs a new key. */
const recorded = (status: number | undefined): boolean => status !== undefined && status >= 400 && status < 500 && status !== 429;
/** The domain can be renewed now: active, or expired and still in its grace period. */
const renewable = (d: Domain): boolean => d.status === 'active' || d.status === 'expired';

/** The renewal facts and controls of one domain. `unset` is the Overview's word for a value the API has not got. */
/** `readAt`: when the domain shown was read (ms): in grace, its renewal price is the current one only from a read made
 *  after the expiry. */
export function RenewalSection({ d, unset, readAt }: { d: Domain; unset: string; readAt: number }) {
  const t = useStrings(strings);
  const limits = useLimits();
  const [drawer, openDrawer, closeDrawer] = useDrawerParam('renewal');
  const renew = useWrite<RenewVars, Accepted | null>('renew');
  const auto = useWrite<AutoRenewVars, AutoRenewAnswer | null>('autoRenew');
  const tlds = useTlds();
  // One note under the renewal's head: a lead time that makes it due within the hour (or due with a wallet that does not
  // cover it: it renews once funds are added), or a renewal a read proved.
  const [note, setNote] = useState<'withinHour' | 'dueShort' | 'renewed' | 'autoRefused' | null>(null);
  const refusal = useRefusal();
  // Auto-renew can always be turned off, also while buying and renewing are off (nothing is charged by it).
  const [turnOff, setTurnOff] = useState(false);
  const go = useGo();
  // A renewal's order: opened once Renew now has closed (a drawer with a send in flight is not navigated away from).
  const [placed, setPlaced] = useState<string | null>(null);
  useEffect(() => {
    if (placed && drawer !== 'now') go(links.order(placed));
  }, [placed, drawer, go]);
  const r = d.renewal;
  const pending = d.status === 'pending';
  const sales = limits.data?.purchase;
  const here = moneyHere();
  // The wallet's answer is hidden only when there is a price it would answer for; without a price there is nothing to cover.
  const coverage = (x: NonNullable<Domain['renewal']>): string =>
    x.coverage !== null ? t(`renew.coverage.${x.coverage}`) : x.chargeCents !== null ? t('renew.walletHidden') : unset;
  // A renewal already under way (paid, not done yet): no second one is offered; the row says so and leads to Orders.
  const renewing = r?.renewing === true;
  const controls = sales !== false && here && !pending;
  // In grace on an ending with no 1-year renewal (.ai), or one the catalogue no longer lists whose grace renewal has no
  // price: support renews it, there is no Renew now.
  // A renewal quote refused with DOMAIN_NOT_RENEWABLE (the domain left for another registrar): Renew now is no longer
  // offered on this page (the drawer said why).
  const [quoteRefused, setQuoteRefused] = useState(false);
  const terms = renewalTerms(d, tldFor(d.name, tlds.data));
  const supportRenews = graceNeedsSupport(d, terms) && !renewing;
  // The renewal window has closed (on the clock, whatever the status says yet): no Renew now, no settings to change.
  const closed = renewalWindowClosed(d, terms);
  // Seen moved to another registrar: nothing renews it here (no price, no Renew, no settings; the page's band says so).
  const movedAway = r?.movedAway === true;
  const offerRenew = !supportRenews && !renewing && !quoteRefused && !closed && !movedAway;
  const offOnly = sales === false && here && d.status === 'active' && r?.autoRenew === true;
  const heldRenew = heldFor(renew as never, ofDomain(d.name));
  const heldAuto = heldFor(auto as never, ofDomain(d.name));
  // The window closed while a drawer was open (or the address asks for one): the settings drawer closes, and so does
  // Renew now, unless a renewal of it may have gone through (its held send stays to be checked) or one is under way.
  // Renewal settings only before the expiry: past it nothing renews automatically, and the API refuses turning auto-renew
  // on (DOMAIN_NOT_RENEWABLE); the window closing ends them too.
  const settingsOpen = d.status === 'active' && !closed && !inGrace(d) && !movedAway;
  useEffect(() => {
    if (drawer === 'settings' && !settingsOpen && controls) closeDrawer();
    // A renewal under way (the section says so): Renew now closes for good. Left in the address, it would come back by
    // itself once that one is through, on the new expiry, with one more year to buy.
    if (drawer === 'now' && (renewing || ((closed || movedAway) && heldRenew.length === 0))) closeDrawer();
  }, [closed, movedAway, settingsOpen, controls, drawer, heldRenew.length, renewing, closeDrawer]);
  // An answer that comes after Renew now was closed closes nothing else (the settings opened since).
  const openNow = useRef(drawer);
  useEffect(() => {
    openNow.current = drawer;
  }, [drawer]);
  const closeRenew = () => {
    if (openNow.current === 'now') closeDrawer();
  };
  // Past the expiry (in grace or closed) nothing renews automatically: a note about the coming automatic renewal (wallet
  // short, renews within the hour) says nothing true any more; once closed, only "renewed" is left to say. A domain moved
  // away is treated the same (no automatic renewal here).
  const pastExpiry = closed || inGrace(d) || movedAway;
  // The renewal price shown is the one that applies NOW, never a cached one from another phase: none once closed, moved
  // away or renewed only through Support in grace; in grace, only from a read made after the expiry (a read before it, or
  // a boundary read that failed, carries the pre-expiry price).
  const readAfterExpiry = d.expiresAt !== null && readAt >= Date.parse(d.expiresAt);
  const priceNow = !closed && !movedAway && !(inGrace(d) && (supportRenews || r?.graceOnline === false || !readAfterExpiry));
  const shownNote = (note === 'withinHour' || note === 'dueShort') && pastExpiry ? null : closed && note !== 'renewed' ? null : note;
  // At most one visible button per card; on expired domains, the top band already carries Renew now.
  const renewNow = { id: 'renew', label: t('renew.now'), icon: 'reload' as const, opens: 'dialog' as const, onPress: () => openDrawer('now') };
  const settings = { id: 'settings', label: t('renew.settings'), icon: 'settings' as const, opens: 'dialog' as const, onPress: () => openDrawer('settings') };
  const settingsMenu = { id: 'settings', label: t('renew.settings'), icon: 'settings' as const, opens: true, onAction: () => openDrawer('settings') };
  const off = { id: 'autoOff', label: t('renew.turnOff'), icon: 'pause' as const, opens: 'dialog' as const, onPress: () => setTurnOff(true) };
  const actions = offOnly ? { secondary: [off] as const }
    : !controls ? undefined
      // Renewal settings only while they can change anything (before the expiry, window open, `settingsOpen`); a domain
      // still read "active" past its expiry keeps Renew now here (no top band says it until the status moves).
      // On the web a domain that renews by itself has no button for it: "Renew earlier" stands behind the dots.
      : settingsOpen && offerRenew && hostEnv().browserPage === true && r?.autoRenew === true && r.willRenew !== false && !pastExpiry
        ? { menu: [{ id: 'renew', label: t('renew.earlier'), icon: 'reload' as const, opens: true, onAction: () => openDrawer('now') }, settingsMenu] }
      : settingsOpen && offerRenew ? { secondary: [renewNow] as const, menu: [settingsMenu] }
        : settingsOpen ? { secondary: [settings] as const }
          : d.status === 'active' && offerRenew ? { secondary: [renewNow] as const }
            : undefined;
  const sendOff = async () => {
    const res = await auto.run({ domain: d.name, on: false });
    setTurnOff(false);
    if (res.outcome === 'done') return setNote(null);
    if (res.outcome === 'failed') refusal.settle(t('renew.settingsFailed'), res);
  };
  const autoRenewLine = (x: NonNullable<Domain['renewal']>) => {
    if (x.renewing) return { label: t('renew.auto'), value: t('renew.underway'), href: `${links.domain(d.name)}?tab=orders` };
    if (x.autoRenew === true) {
      // Past the expiry nothing renews automatically, whatever an earlier read said: no date, no promise.
      if (pastExpiry) return { label: t('renew.auto'), value: t('renew.autoOnUnscheduled') };
      if (x.willRenew === false) return { label: t('renew.auto'), value: abuseHeld(d) ? t('renew.autoPaused') : t('renew.autoNotNow') };
      return { label: t('renew.auto'), value: x.renewsAt ? t('renew.autoOnDate', { date: formatDay(x.renewsAt) }) : t('renew.autoOnUnscheduled') };
    }
    return { label: t('renew.auto'), value: x.autoRenew === null ? unset : onOff(t, x.autoRenew) };
  };
  // A term of more than a year shows its whole price and length (the wallet answer is about that total).
  const price = r !== null && r.chargeCents !== null && priceNow
    ? { label: t('renew.price'), value: r.years !== null && r.years > 1 ? t('renew.priceTerm', { price: cents(r.chargeCents) ?? '', years: r.years }) : t('renew.priceYear', { price: cents(r.chargeCents) ?? '' }) }
    : undefined;
  const facts = pending ? (r?.autoRenew != null ? [{ label: t('renew.auto'), value: onOff(t, r.autoRenew) }] : [])
    : r === null ? [{ label: t('ov.renewal'), value: unset }] : [
      autoRenewLine(r),
      ...(r.autoRenew === true && r.leadDays !== null ? [{ label: t('renew.lead'), value: t('renew.leadDays', { count: r.leadDays }) }] : []),
      ...(price ? [price] : []),
      // Past the expiry nothing renews automatically: no wallet answer for a renewal that will not come.
      ...(r.willRenew === false || pastExpiry ? [] : [{ label: t('renew.wallet'), value: coverage(r) }]),
    ];
  return (
    <About
      sign="wallet"
      title={t('ov.renewal')}
      // Registering: one line, not "After registration" in every row. Renewal switched off: a one-line note.
      description={pending ? t('domain.pendingDetails') : sales === false ? (offOnly ? t('ov.renewalNoteOff') : t('ov.renewalNote')) : undefined}
      // One form for every domain: whether it renews by itself (and when), then the price.
      line={r === null ? unset
        : pending ? (r.autoRenew === null ? t('domain.pendingDetails') : `${t('renew.auto')}: ${onOff(t, r.autoRenew)}`)
          : [`${t('renew.auto')}: ${autoRenewLine(r).value}`, price?.value].filter(Boolean).join(', ')}
      // Why the row has no Renew now: said where the button is missing, not only behind the dots.
      why={sales === false && !pending ? t(offOnly ? 'ov.renewalNoteOff' : 'ov.renewalNote') : undefined}
      actions={actions}
      facts={facts}
    >
      {sales !== false && !here && !pending ? <MoneyElsewhere path={links.domain(d.name)} /> : null}
      {heldRenew.map((h) => (
        <HeldBand
          key={h.hold}
          // Where Renew now is gone, the same renewal can't be sent again: the band only offers to check it.
          text={t(offerRenew && sales !== false ? 'held.renew' : 'held.renewClosed', { name: d.name })}
          readOnly={false}
          onCheck={() => renew.check(h)}
          onDismiss={() => renew.stop(h)}
          overlayId="domains-renew-held-stop"
          inFlight={renew.checking || renew.running || renew.sending.some((s) => ofDomain(d.name)(s.identity))}
          dismissBody={t('held.buyDismissBody')}
          attempt={h.hold}
        />
      ))}
      {heldAuto.map((h) => (
        <HeldBand
          key={h.hold}
          text={t('held.autoRenew', { name: d.name })}
          readOnly={false}
          onCheck={() => auto.check(h)}
          onDismiss={() => auto.stop(h)}
          overlayId="domains-autorenew-held-stop"
          inFlight={auto.checking || auto.running}
          attempt={h.hold}
        />
      ))}
      <RefusalBand refused={refusal.shown} onDismiss={refusal.clear} />
      {shownNote !== null ? (
        <Band
          tone={note === 'renewed' ? 'ok' : note === 'dueShort' || note === 'autoRefused' ? 'warn' : 'neutral'}
          icon={note === 'renewed' ? 'check' : note === 'dueShort' || note === 'autoRefused' ? 'warn' : 'hourglass'}
          onDismiss={() => setNote(null)}
          actions={note === 'dueShort' ? <PageLinkTo href={billingLinks.funds(links.domain(d.name))}>{t('renew.addFunds')}</PageLinkTo> : undefined}
          /* noDetails: what the change answered, not a failed request */
        >
          {note === 'renewed' ? t('renew.proved', { name: d.name })
            : note === 'dueShort' ? t('renew.dueShort', { name: d.name })
              : note === 'autoRefused' ? t('renew.autoRefused')
                : t('renew.withinHour', { name: d.name })}
        </Band>
      ) : supportRenews && controls ? (
        // One band: a note of the last change, else (in grace on an ending with no 1-year renewal) that support renews it.
        <Band tone="warn" icon="warn" actions={<PageLinkTo href={supportLinks.newTicket}>{t('contactSupport')}</PageLinkTo>} /* noDetails: a state of the domain, not a failed request */>
          {t('renew.graceSupport', { name: d.name })}
        </Band>
      ) : null}
      {controls && drawer === 'now' && renewable(d) && !supportRenews && !renewing && (!movedAway || heldRenew.length > 0) ? (
        <RenewDrawer
          key="now"
          d={d}
          write={renew}
          onClose={closeDrawer}
          onNotRenewable={() => setQuoteRefused(true)}
          onDone={(order) => {
            setPlaced(order);
            closeRenew();
          }}
          onProved={() => {
            // A read proved the held renewal: it went through. The drawer closes; its order is on the Orders tab.
            void invalidate(['orders', 'domain', 'domains', ...renewReads]);
            setNote('renewed');
            closeRenew();
          }}
        />
      ) : null}
      {controls && drawer === 'settings' && settingsOpen ? (
        <SettingsDrawer
          key="settings"
          d={d}
          write={auto}
          onClose={closeDrawer}
          // Every save clears the last note. "Within the hour" only when the API says so (it knows the next try, the
          // wallet and what stops a renewal). It says no for a short wallet too: a domain due by its dates that the
          // saved answer says will renew, with a wallet that doesn't cover it, is told to add funds (no time promised).
          onSaved={(a, on, lead) => {
            const dueNow = on && d.expiresAt !== null && Date.parse(d.expiresAt) - lead * 86_400_000 <= Date.now() + 3_600_000;
            const now = a?.domain?.renewal ?? null;
            const short = dueNow && now?.willRenew === true && now.coverage === 'covers_nothing';
            setNote(a?.withinHour === true ? 'withinHour' : short ? 'dueShort' : null);
          }}
          // Past the expiry only the automatic renewal is refused: said in the section (never "can't be renewed"), and the
          // domain read again so the section offers what is still possible (Renew now in an open grace window).
          onAutoRefused={() => {
            setNote('autoRefused');
            void invalidate(['domain', 'domains']);
          }}
        />
      ) : null}
      <ConfirmDialog
        overlayId="domains-autorenew-off"
        isOpen={turnOff}
        onOpenChange={(o) => (o ? undefined : setTurnOff(false))}
        title={t('renew.turnOffTitle', { name: d.name })}
        body={t('renew.turnOffBody', { name: d.name })}
        confirmLabel={t('renew.turnOffGo')}
        busy={auto.running}
        onConfirm={() => void sendOff()}
      />
    </About>
  );
}

/** Renew now: the years, what it costs and the new expiry, the wallet, then Renew. In its grace period after expiry a
 *  domain renews for exactly 1 year at the post-expiry price. */
function RenewDrawer({ d, write, onClose, onDone, onProved, onNotRenewable }: {
  d: Domain; write: ReturnType<typeof useWrite<RenewVars, Accepted | null>>; onClose: () => void; onDone: (orderId: string) => void; onProved: () => void;
  /** The quote answered that the domain can't be renewed: the section stops offering Renew now. */
  onNotRenewable: () => void;
}) {
  const t = useStrings(strings);
  const parts = useBuyParts();
  const tlds = useTlds();
  const limits = useLimits();
  const tld = renewalTerms(d, tldFor(d.name, tlds.data));
  const grace = inGrace(d);
  // The years that fit: the 10-year ceiling, the ending's bounds and the account's longest order.
  const span = renewYears(d.expiresAt, tld, grace, Date.now(), limits.data?.yearsPerOrder ?? null);
  const held = heldFor(write as never, ofDomain(d.name));
  const last = held.length > 0 ? held[held.length - 1]! : null;
  const heldIdent = last ? (last.identity as RenewIdent) : null;
  // Back from Add funds: the term chosen before it (the quote is read again).
  const search = useSearch();
  const [, setCo] = useSearchParam('co');
  const [picked, setYears] = useState<number | null>(() => (search.co && /^\d{1,2}$/.test(search.co) ? Number(search.co) : null));
  useEffect(() => {
    if (search.co === undefined) return;
    setCo(undefined, { replace: true });
    void invalidate(['quote']);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, at the return
  }, []);
  const chosen = heldIdent?.y ?? picked;
  const years = chosen !== null && chosen >= span.min && chosen <= span.max ? chosen : span.min;
  // The expiry this renewal is sent against: the one shown when the drawer opened (a refusal that says it moved pins the
  // fresh one for the next press).
  const [pinned, setPinned] = useState<string | null>(() => d.expiresAt);
  const [dateMoved, setDateMoved] = useState(false);
  const expected = heldIdent?.exp ?? pinned ?? d.expiresAt;
  const ready = (tlds.data !== undefined || tlds.error !== null) && (limits.data !== undefined || limits.error !== null);
  const fits = span.max >= span.min;
  // Keyed on the expiry it renews from: after a renewal moved it, a reopened drawer reads a fresh quote. And on the phase
  // (before the expiry, or in grace at the late price): crossing the expiry reads a fresh quote, never the cached one.
  const quote = useQuote(ready && fits ? { name: d.name, years, action: 'renew', exp: d.expiresAt, phase: grace ? 'grace' : 'term' } : null);
  // A price for another number of years than the one shown is not this renewal's price: as if none was read (as in buying).
  const answer = quote.data?.years === years ? quote.data : undefined;
  // Nor is a price of the other phase (read before the expiry, shown after it, or the other way round): no total, no wallet
  // row, Renew off, and Try again. What it says of the expiry it was priced from is still heard (`base`).
  const q = answer && answer.grace !== null && answer.grace !== grace ? undefined : answer;
  const [key, setKey] = useState(buyKey);
  const pressing = useRef(false);
  const refusal = useRefusal();
  const [again, setAgain] = useState(false);
  const [presses, setPresses] = useState(0);
  // A held send that leaves without this drawer's own answer or Stop tracking left for some reason: a read proved it, or
  // another tab stopped tracking it or had its refusal answered. Only the domain's expiry says it went through: it is
  // "renewed" once the expiry reached the one it was sent against plus its years (as the proof rule), else nothing is said.
  const ending = useRef(false);
  const wasHeld = useRef(held.length > 0);
  const lastHeld = useRef<RenewIdent | null>(heldIdent);
  const [departed, setDeparted] = useState<RenewIdent | null>(null);
  // "Wait for its answer" (a press refused because that renewal was out) goes once the answer is here.
  const clearBusy = () => {
    if (refusal.shown?.r.code === 'BUSY') refusal.clear();
  };
  // Before the page is drawn without it: the dates and the price are read again, and Renew waits for them.
  // (`settling`: the reads start a moment after the order leaves, so their own "being read" is not enough.)
  const [settling, setSettling] = useState(false);
  const leave = (order: RenewIdent) => {
    clearBusy();
    setDeparted(order);
    setSettling(true);
    void invalidate(['domain', 'domains', ...renewReads]).finally(() => setSettling(false));
  };
  useLayoutEffect(() => {
    if (wasHeld.current && held.length === 0) {
      if (!ending.current && lastHeld.current) leave(lastHeld.current);
      ending.current = false;
    }
    wasHeld.current = held.length > 0;
    if (heldIdent) lastHeld.current = heldIdent;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- as the held renewals change
  }, [held.length, heldIdent]);
  // The domain or the price read says so, whichever answers first: the price is of the expiry it renews from. Taken as a
  // mere move of that expiry, it would offer one more renewal (one more payment) of a domain just renewed.
  const base = answer?.baseExpiresAt ?? null;
  // The domain as last read: `d`, handed down by the page, can be one drawing older, and Renew would be on in between.
  const latest = useDomain(d.name).data;
  const reached = (x: RenewIdent | null): boolean =>
    x !== null && (renewReached(x, d.expiresAt) || renewReached(x, latest?.expiresAt ?? null) || renewReached(x, base));
  const provedNow = reached(departed);
  const underWay = latest?.renewal?.renewing === true;
  // Made, and this panel about to close: Renew stays off until it is gone.
  const closed = useRef(false);
  const [made, setMade] = useState(false);
  const finish = (close: () => void) => {
    if (closed.current) return;
    closed.current = true;
    setMade(true);
    close();
  };
  useEffect(() => {
    if (provedNow) finish(onProved);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when a read shows it
  }, [provedNow]);
  // A renewal of this domain that is out from elsewhere (another tab, this drawer before it was opened again): Renew
  // waits for its answer, never beside it. Ended without a hold: the domain's expiry says whether it was made (as above).
  const sent = useRef(new Set<string>());
  const out = useSentElsewhere<RenewIdent>(write as never, ofDomain(d.name), (k) => sent.current.has(k), {
    onEnded: leave,
    onLost: (h) => {
      clearBusy();
      void write.check(h).then((proved) => {
        if (proved) finish(onProved);
      });
    },
  });
  // A held renewal is repeated as it was sent: every part of it is in its identity (domain, years, expiry, total, key).
  // No online renewal (in grace on a longer least term, or a least term longer than the account's longest order):
  // support renews it.
  // The quote was priced from another expiry than the one shown (a renewal elsewhere moved it): the drawer takes that
  // expiry and reads the domain again; Renew waits until both dates come from the same expiry.
  const baseMoved = !last && base !== null && expected !== null && Date.parse(base) !== Date.parse(expected);
  // (A renewal from elsewhere was just made: this panel closes, and offers no second one before it does.)
  useEffect(() => {
    if (!baseMoved || base === null || provedNow) return;
    // Renewed in another browser, or by someone else with the account: said, never a silent year more under the same button.
    // An older refusal (a short wallet, a price that moved) was about the year before: it never hides this.
    if (expected !== null && Date.parse(base) > Date.parse(expected) && refusal.shown?.r.code !== 'DOMAIN_EXPIRY_CHANGED') {
      refusal.clear();
      setDateMoved(true);
    }
    setPinned(base);
    void invalidate(['domain']);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per move of the price's expiry
  }, [baseMoved, base, provedNow]);
  const off = span.why === 'movedAway' ? t('renew.movedAway')
    : span.why === 'closed' ? t('renew.off.closed')
    : span.why === 'graceTerm' || span.why === 'accountCap' ? t('renew.off.graceSupport')
    : !fits ? t('renew.off.tooLong')
    : !expected ? t('renew.off.noExpiry')
      : out ? parts.out
        : last ? undefined
        : !ready || quote.isPending || quote.isFetching || settling || made || underWay || baseMoved || provedNow ? t('buy.off.price')
          // A price whose read again failed is not the total to send (the last one stays on screen until then).
          : !q || quote.error ? t('buy.off.noPrice')
            : q.coverage === 'covers_nothing' ? t('buy.off.wallet')
              : undefined;
  // What a press agrees to: the years, the expiry they are added to, and the total. Another one takes no press for a moment after it is
  // drawn: the second press was meant for the one before. While there is none to send, the last one still counts as the one before.
  const agreed = useRef('');
  if (off === undefined && !last && q && expected) agreed.current = `${years}|${expected}|${q.totalCents}`;
  const armed = useGateArm(agreed.current, { arrivals: false });
  const send = async (vars: RenewVars) => {
    if (pressing.current) return;
    pressing.current = true;
    sent.current.add(vars.key);
    setDeparted(null);
    setDateMoved(false);
    try {
      const r = await write.run(vars);
      const sameKey = held.filter((h) => (h.identity as RenewIdent).key === vars.key);
      if (r.outcome === 'done') {
        ending.current = true;
        setMade(true);
        for (const h of sameKey) await write.settle(h);
        // The wallet is lower now: the prices and wallet answers kept for a minute are read again.
        void invalidate(renewReads);
        const order = (r.data as Accepted | null | undefined)?.order;
        return finish(() => (order ? onDone(order.id) : onClose()));
      }
      // The key's first try reached Hoody with other choices, or its own refusal (recorded) is answered again: that try
      // is settled, the form opens again and the next press is a new renewal with a new key.
      const settles = r.outcome === 'failed' && !r.cancelled && (r.code === 'IDEMPOTENCY_INTENT_MISMATCH' || (vars.key === heldIdent?.key && r.code !== undefined && RECORDED_RENEW.has(r.code)));
      if (settles) {
        ending.current = sameKey.length > 0;
        for (const h of sameKey) await write.settle(h);
      }
      if (r.outcome === 'failed' && !r.cancelled && recorded(r.status)) setKey(buyKey());
      // The price moved or the wallet is short: the quote is read again, once.
      if (r.outcome === 'failed' && !r.cancelled && (r.code === 'CHARGE_EXCEEDS_MAX' || r.code === 'INSUFFICIENT_BALANCE')) void quote.refetch();
      // The expiry moved since this drawer opened: the refusal names the new one, which the next press is sent against;
      // the domain and the quote are read again.
      if (r.outcome === 'failed' && !r.cancelled && r.code === 'DOMAIN_EXPIRY_CHANGED') {
        const now = r.refusalData?.expires_at?.[0] ?? null;
        // Moved by just what this press asked for: it is renewed already (in another browser, by someone else with the
        // account, or by a send nobody tracks any more). Said, and closed: "press again" would buy one more year.
        if (renewReached({ exp: vars.expected, y: vars.years }, now)) return finish(onProved);
        setPinned(now);
        void invalidate(['domain', 'domains']);
        void quote.refetch();
      }
      // Another order of the domain is open, perhaps a renewal from elsewhere: the domain is read again, and Renew waits.
      // With a renewal under way this panel closes (above), so the press after it is never one more year.
      if (r.outcome === 'failed' && !r.cancelled && r.code === 'DOMAIN_OPERATION_IN_PROGRESS') {
        setSettling(true);
        void invalidate(['domain', 'domains']).finally(() => setSettling(false));
      }
      // A send of a held renewal again that is not placed now: its first try may still have gone through (the held band
      // says so), so only this one is said to have charged nothing.
      if (r.outcome === 'failed' && !r.cancelled && r.code === 'DOMAINS_TEMPORARILY_UNAVAILABLE' && vars.key === heldIdent?.key) {
        return refusal.show({ title: t('renew.failed', { name: d.name }), r, text: t('refusal.heldNotNow') });
      }
      // Switched off: said as money (nothing was charged), with the wait the API named.
      // "Switched off" only when the switch is off; otherwise it couldn't be placed now (one ending, a pause), try later.
      if (r.outcome === 'failed' && !r.cancelled && r.code === 'DOMAINS_TEMPORARILY_UNAVAILABLE') {
        return refusal.show({ title: t('renew.failed', { name: d.name }), r, text: limits.data?.purchase === false ? t('refusal.moneyOff') : t('refusal.moneyNotNow') });
      }
      refusal.settle(t('renew.failed', { name: d.name }), r);
    } finally {
      pressing.current = false;
    }
  };
  // Seen moved to another registrar: no renewal is sent from here, not even the same one again.
  const movedAway = d.renewal?.movedAway === true;
  useEffect(() => {
    if (movedAway && again) setAgain(false);
  }, [movedAway, again]);
  const press = () => {
    if (off !== undefined || !armed()) return;
    setPresses((n) => n + 1);
    if (last) return setAgain(true);
    if (!q || !expected) return;
    void send({ domain: d.name, years, expected, maxCents: q.totalCents, key, domainId: d.id });
  };
  const price = q ? (cents(q.totalCents) ?? '') : '';
  const walletShort = q?.coverage === 'covers_nothing';
  // The wallet's answer when it fits in a plain fact (covers the term, or unknown).
  const coverage = q?.coverage === 'covers_term' ? t('quote.covers') : q?.coverage === 'other' ? t('renew.coverage.other') : null;
  const fundsBack = `${links.domain(d.name)}?renewal=now&co=${years}`;
  const fundsHref = walletShort ? billingLinks.funds(fundsBack) : undefined;
  // After a provider payment, Billing's payment-return band offers the way back here (core's resume record). Written
  // when Add funds is pressed, never by showing a short wallet (a later top-up elsewhere keeps its own way back).
  const onFunds = () => void commerce.writeDomainResume(commerce.shownOwner(capture()), fundsBack, d.name);
  const failed = quote.error && quote.error.code !== 'DOMAINS_TEMPORARILY_UNAVAILABLE' ? refusalText(t, quote.error.code) : null;
  // A short wallet's row. It stays when Check again fails, with Try again on the same button (the focus stays on it); the
  // notice above it says why. A renewal refused for this domain (not a passing failure) invites no top-up.
  const invites = fundsHref !== undefined && !(quote.error && recorded(quote.error.status ?? undefined));
  // Check again that finds the wallet covers it: the row goes, and the heading over it (Price) takes the focus.
  const checkAgain = useFocusHandOff(() => void focusSection('domains-renew-form'));
  const walletRow = walletShort && q && !heldIdent && ready && !quote.isPending ? (
    <SettingGroup>
      <SettingRow
        label={t('quote.wallet')}
        help={quote.error ? undefined : t('buy.walletShortHelp', { price: cents(q.totalCents) ?? '' })}
        actions={
          <>
            {invites ? (
              <FundsPress href={fundsHref} onFunds={onFunds}>
                <PageLinkTo href={fundsHref}>{t('buy.addFunds')}</PageLinkTo>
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
  // The price is still being read. (A price of another expiry: that expiry is being taken over, and its price read.)
  const priceOut = !ready || quote.isPending || (!q && baseMoved);
  // The expiry moved since this opened, and nothing was charged: one notice above the price or its facts; a failed price
  // says it in its own notice (one notice, never two).
  const moved = dateMoved && refusal.shown?.r.code !== 'DOMAIN_EXPIRY_CHANGED' && !last ? t('refusal.DOMAIN_EXPIRY_CHANGED') : undefined;
  const withMoved = (text: string) => (moved ? `${moved} ${text}` : text);
  const notRenewable = quote.error?.code === 'DOMAIN_NOT_RENEWABLE';
  useEffect(() => {
    if (notRenewable) onNotRenewable();
  }, [notRenewable, onNotRenewable]);
  const options = fits ? Array.from({ length: span.max - span.min + 1 }, (_, i) => span.min + i).map((y) => ({ value: String(y), label: t('quote.years', { count: y }) })) : [];
  const fixedTerm = options.length <= 1;
  // The Term shown: a held send's own years, the ones Send the same renewal again sends (even outside today's range).
  const termYears = heldIdent ? heldIdent.y : years;
  const termOptions = heldIdent ? [{ value: String(heldIdent.y), label: t('quote.years', { count: heldIdent.y }) }] : options;
  return (
    <>
      <Drawer
        resizeKey="domains-renew"
        overlayId="domains-renew"
        size="sm"
        height="fit"
        isOpen
        onOpenChange={(o) => (o ? undefined : onClose())}
        title={t('renew.title', { name: d.name })}
        subtitle={span.why === 'movedAway' ? t('renew.movedAway') : span.why === 'closed' ? t('renew.closed', { name: d.name }) : span.why === 'graceTerm' ? t('renew.graceSupport', { name: d.name }) : span.why === 'accountCap' ? t('renew.accountCap', { name: d.name }) : !fits ? t('renew.tooLong', { name: d.name }) : !grace ? t('renew.subtitle') : last ? undefined /* "one year" may not be the held renewal's term */ : t('renew.subtitleGrace')}
        busy={write.running}
        reason={off ?? (fits && !last ? t('renew.noRefund') : undefined)}
        topNote={refusal.shown || last ? presses : null}
        primary={
          // A read again that failed: the last price is no price to renew at, so the button names none (`off` says why).
          <Button variant="primary" literal={!last && q !== undefined && !quote.error} busy={write.running} isDisabled={off !== undefined} disabledReason={off} onPress={press}>
            {last ? t('renew.again') : q && !quote.error ? t('renew.cta', { price }) : t('renew.ctaNoPrice')}
          </Button>
        }
      >
        <Form id="domains-renew-form" layout="bare" busy={write.running} locked={last !== null} onSubmit={press}>
          <Stack gap={4}>
            {held.map((h) => (
              <HeldBand
                key={h.hold}
                // Off for good (`off`: no term fits any more, the domain moved away): it can only be checked.
                text={t(fits && expected ? 'held.renew' : 'held.renewClosed', { name: d.name })}
                readOnly={false}
                onCheck={async () => {
                  if (await write.check(h)) finish(onProved);
                }}
                onDismiss={() => {
                  ending.current = true;
                  void write.stop(h);
                }}
                overlayId="domains-renew-drawer-held-stop"
                // Out again from another tab: nothing here checks it, or stops tracking it, until that answer.
                inFlight={write.checking || write.running || out !== null}
                dismissBody={t('held.buyDismissBody')}
                attempt={h.hold}
              />
            ))}
            <RefusalBand refused={refusal.shown} onDismiss={refusal.clear} />
            {fits && !fixedTerm ? (
              <FormSection>
                <Select label={t('quote.term')} options={termOptions} value={String(termYears)} onChange={(v) => setYears(Number(v))} isDisabled={last !== null} />
              </FormSection>
            ) : null}
            {fits ? (
              <FormSection title={t('quote.facts')}>
                {heldIdent ? (
                  // A held send is repeated as it was sent: its own expiry and the most it may charge (Term only when no select shows above).
                  <Facts
                    layout="spec"
                    label={t('quote.facts')}
                    items={[
                      { label: t('buy.heldMax'), value: cents(heldIdent.max) ?? t('notYet') },
                      ...(fixedTerm ? [{ label: t('quote.term'), value: t('quote.years', { count: heldIdent.y }) }] : []),
                      { label: t('renew.expiresNow'), value: formatDay(heldIdent.exp) },
                    ]}
                  />
                ) : priceOut && !moved ? (
                  <Band tone="neutral" icon="hourglass">{t('quote.reading')}</Band>
                ) : !priceOut && (quote.error || !q) ? (
                  // With the wallet row under it, Try again is that row's (one button, and the pressed one). Closing takes the
                  // moved date's words away; that the price could not be read stays, as long as it is so.
                  <Band tone="warn" icon="warn" error={quote.error} onDismiss={moved ? () => setDateMoved(false) : undefined} actions={walletRow ? undefined : <Button variant="secondary" size="sm" icon="reload" busy={quote.isFetching} onPress={() => void quote.refetch()}>{t('tryAgain')}</Button>}>
                    {withMoved(failed ?? t('quote.failed'))}
                  </Band>
                ) : (
                  <>
                    {/* The date that moved is one of the facts under it. The same notice stays while the price is read again
                        and once it is there, so it is read out once and can be closed all the time. */}
                    {moved ? (
                      <Band tone="warn" icon="warn" onDismiss={() => setDateMoved(false)} /* noDetails: what a newer read shows, not a failed request */>
                        {moved}
                      </Band>
                    ) : null}
                    {priceOut || !q ? <StatusLine>{t('quote.reading')}</StatusLine> : <Facts
                      layout="spec"
                      // The late price says so on a line of its own: whole in one column, broken in half of the wide terminal.
                      columns={q.grace === true ? 1 : 2}
                      label={t('quote.facts')}
                      items={[
                        {
                          label: t('renew.dueNow'),
                          value: q.grace === true ? (
                            <CellLines>
                              <Amount value={cents(q.totalCents) ?? t('notYet')} />
                              <RowNote>{t('renew.late')}</RowNote>
                            </CellLines>
                          ) : (
                            <Amount value={cents(q.totalCents) ?? t('notYet')} />
                          ),
                        },
                        ...(fixedTerm ? [{ label: t('quote.term'), value: t('quote.years', { count: years }) }] : []),
                        { label: t('renew.expiresNow'), value: expected ? formatDay(expected) : t('notYet') },
                        { label: t('renew.expiresAfter'), value: q.newExpiresAt ? formatDay(q.newExpiresAt) : t('notYet') },
                        ...(coverage ? [{ label: t('quote.wallet'), value: coverage }] : []),
                      ]}
                    />}
                  </>
                )}
                {walletRow}
              </FormSection>
            ) : moved ? (
              <Band tone="warn" icon="warn" onDismiss={() => setDateMoved(false)} /* noDetails: what a newer read shows, not a failed request */>
                {moved}
              </Band>
            ) : null}
          </Stack>
        </Form>
      </Drawer>
      <ConfirmDialog
        overlayId="domains-renew-again"
        // A domain read moved away meanwhile is not renewed here: the question goes, and a confirm sends nothing (Check
        // again on the earlier attempt stays).
        isOpen={again && !movedAway}
        onOpenChange={(o) => (o ? undefined : setAgain(false))}
        title={t('renew.againTitle', { name: d.name })}
        body={t('renew.againBody', { price: heldIdent ? (cents(heldIdent.max) ?? '') : '' })}
        confirmLabel={t('buy.againGo')}
        busy={write.running}
        onConfirm={() => {
          setAgain(false);
          // (Repeated in another tab while the question stood: that one is waited for.)
          if (!last || !heldIdent || out || d.renewal?.movedAway === true) return;
          void send({ domain: d.name, years: heldIdent.y, expected: heldIdent.exp, maxCents: heldIdent.max, key: heldIdent.key, resend: resendOf(last), domainId: heldIdent.i ?? d.id });
        }}
      />
    </>
  );
}

/** Renewal settings: auto-renew on or off, and how many days before expiry the renewal is charged. Nothing is charged by
 *  saving; a lead time that makes the domain due now says it renews within the hour. */
function SettingsDrawer({ d, write, onClose, onSaved, onAutoRefused }: {
  d: Domain; write: ReturnType<typeof useWrite<AutoRenewVars, AutoRenewAnswer | null>>; onClose: () => void; onSaved: (answer: AutoRenewAnswer | null, on: boolean, lead: number) => void;
  /** Turning auto-renew on was refused because the domain has expired: the section says so, and the drawer closes. */
  onAutoRefused: () => void;
}) {
  const t = useStrings(strings);
  // What the drawer opened with, kept while it is open: a read of a change made elsewhere never becomes its baseline (a
  // save of the lead alone would then send this drawer's switch over the other one).
  const [startOn] = useState(() => d.renewal?.autoRenew === true);
  const [startLead] = useState(() => d.renewal?.leadDays ?? LEAD_DAYS.default);
  const [on, setOn] = useState(startOn);
  const [lead, setLead] = useState<number>(startLead);
  const refusal = useRefusal();
  const leadOk = Number.isInteger(lead) && lead >= LEAD_DAYS.min && lead <= LEAD_DAYS.max;
  const dirty = on !== startOn || (on && lead !== startLead);
  const mine = ofDomain(d.name);
  const waits = heldFor(write as never, mine).length > 0;
  // A paused domain takes no save that leaves auto-renew on (the API refuses one, a new lead too); turning it off is fine.
  const blocked = on && abuseHeld(d);
  // Auto-renew switched elsewhere since this drawer opened: a save of the lead alone would send the old switch back.
  const [movedElsewhere, setMovedElsewhere] = useState(false);
  const off = waits ? t('renew.waiting')
    : movedElsewhere ? t('renew.off.movedElsewhere')
      : blocked ? t('renew.notWhilePaused')
        : !dirty ? t('contact.noChanges')
          : on && !leadOk ? t('renew.leadBounds', { min: LEAD_DAYS.min, max: LEAD_DAYS.max })
            : undefined;
  // Busy from the press to its end: a switch or a number of days changed in between would be shown and not saved, and a
  // close would look like "nothing saved".
  const [saving, setSaving] = useState(false);
  const pressed = useRef(false);
  const busy = saving || write.running;
  const save = async () => {
    if (off !== undefined || pressed.current) return;
    pressed.current = true;
    setSaving(true);
    try {
      await saveNow();
    } finally {
      pressed.current = false;
      setSaving(false);
    }
  };
  const saveNow = async () => {
    // The setting the drawer opened with goes too: changed elsewhere since, the API changes nothing and says so. No read of
    // the domain before it: it would prove less, and without a connection it waits, with this drawer locked.
    const r = await write.run({ domain: d.name, on, ...(on && lead !== startLead ? { leadDays: lead } : {}), expected: startOn });
    if (r.outcome === 'done') {
      onSaved((r.data as AutoRenewAnswer | null | undefined) ?? null, on, lead);
      return onClose();
    }
    // May have gone through: the band over the renewal says so, with Check again; the drawer closes.
    if (r.outcome === 'pending') return onClose();
    if (r.outcome === 'failed' && !r.cancelled && r.code === 'DOMAIN_AUTO_RENEW_CHANGED') {
      void invalidate(['domain', 'domains']);
      return setMovedElsewhere(true);
    }
    // Auto-renew turned on past the expiry: only the automatic renewal is refused, never "can't be renewed" (renewing it by
    // hand may still be open). The domain is read again, so the section offers what is still possible.
    if (r.outcome === 'failed' && !r.cancelled && r.code === 'DOMAIN_NOT_RENEWABLE') {
      onAutoRefused();
      return onClose();
    }
    refusal.settle(t('renew.settingsFailed'), r);
  };
  return (
    <Drawer
      resizeKey="domains-renew-settings"
      overlayId="domains-renew-settings"
      size="sm"
      height="fit"
      isOpen
      onOpenChange={(o) => (o ? undefined : onClose())}
      title={t('renew.settingsTitle', { name: d.name })}
      dirty={dirty}
      {...(busy ? {} : { guardParams: ['renewal'] })}
      busy={busy}
      reason={off}
      primary={
        <Button variant="primary" busy={busy} isDisabled={off !== undefined} disabledReason={off} onPress={() => void save()}>
          {t('renew.save')}
        </Button>
      }
    >
      <Form layout="bare" busy={busy} locked={waits} onSubmit={() => void save()}>
        <Stack gap={4}>
          {heldFor(write as never, mine).map((h) => (
            <HeldBand
              key={h.hold}
              text={t('held.autoRenew', { name: d.name })}
              readOnly={false}
              onCheck={() => write.check(h)}
              onDismiss={() => write.stop(h)}
              overlayId="domains-autorenew-drawer-held-stop"
              inFlight={write.checking || write.running}
              attempt={h.hold}
            />
          ))}
          <RefusalBand refused={refusal.shown} onDismiss={refusal.clear} />
          {movedElsewhere ? (
            <Band tone="warn" icon="warn" /* noDetails: a change made elsewhere, not a failed request */>{t('renew.movedElsewhere')}</Band>
          ) : null}
          <FormSection>
            <Switch
              label={t('renew.auto')}
              isSelected={on}
              onChange={setOn}
              isDisabled={!startOn && abuseHeld(d)}
              // A paused domain cannot be set to renew: said in the description, where the off switch is read.
              description={!startOn && abuseHeld(d) ? t('renew.pausedNote') : on ? t('renew.onNote') : d.expiresAt ? t('renew.offNote', { name: d.name, date: formatDay(d.expiresAt) }) : t('renew.offNoteUndated', { name: d.name })}
            />
            {on ? (
              <NumberField
                label={t('renew.leadField')}
                isDisabled={abuseHeld(d)}
                value={lead}
                minValue={LEAD_DAYS.min}
                maxValue={LEAD_DAYS.max}
                step={1}
                onChange={(v) => setLead(v)}
                errorMessage={leadOk ? undefined : t('renew.leadBounds', { min: LEAD_DAYS.min, max: LEAD_DAYS.max })}
              />
            ) : null}
          </FormSection>
        </Stack>
      </Form>
    </Drawer>
  );
}

