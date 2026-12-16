// A domain's renewal, on its Overview: what renews when and for how much, and the person's two controls: Renew now (pay
// for more years today) and Renewal settings (auto-renew on or off, how many days before expiry it is charged).
//
// While buying and renewing are switched off (limits purchase_enabled false) the facts show with the sentence that says
// renewal can't be changed here yet, and no control. The terminal and the standalone Hub show the facts and say where
// renewing happens (money.tsx). A renewal is money like a purchase: one key per Renew now, its total the most it may
// charge, sent against the expiry the person saw (expected_expires_at), so it is never applied twice; a lost answer is
// held (Check again reads the domain: a moved expiry proves it) and repeated only as it was sent, after a question.
import { capture, commerce, newKey } from '@core';
import {
  Band, Button, CellLines, ConfirmDialog, Drawer, Facts, Form, FormSection, HeldBand, NumberField, PageLinkTo, RowNote, Select, SettingGroup, SettingRow, Stack, SubSection, Switch, TextButton,
  useDrawerParam, useGo, useSearch, useSearchParam, useStrings,
} from '@kit';
import { useEffect, useRef, useState } from 'react';
import { links as billingLinks } from '../../billing/links';
import { links as supportLinks } from '../../support/links';
import { buyKey, invalidate, renewReached, renewReads, useDomain, useLimits, useQuote, useTlds, useWrite, type AutoRenewVars, type RenewIdent, type RenewVars } from '../data';
import { links } from '../links';
import { LEAD_DAYS, abuseHeld, cents, graceNeedsSupport, inGrace, renewYears, renewalTerms, renewalWindowClosed, tldFor, type Accepted, type AutoRenewAnswer, type Domain } from '../logic';
import strings from '../strings.en.json';
import { Amount } from './Collection';
import { RefusalBand, formatDay, heldFor, ofDomain, onOff, refusalText, useRefusal } from './common';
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
    if ((closed || movedAway) && drawer === 'now' && heldRenew.length === 0 && !renewing) closeDrawer();
  }, [closed, movedAway, settingsOpen, controls, drawer, heldRenew.length, renewing, closeDrawer]);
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
  return (
    <SubSection
      title={t('ov.renewal')}
      state={{ kind: 'ready' }}
      // Registering: one line, not "After registration" in every row. Renewal switched off: a one-line note.
      description={pending ? t('domain.pendingDetails') : sales === false ? (offOnly ? t('ov.renewalNoteOff') : t('ov.renewalNote')) : undefined}
      actions={actions}
    >
      {sales !== false && !here && !pending ? <MoneyElsewhere path={links.domain(d.name)} /> : null}
      {heldRenew.map((h) => (
        <HeldBand
          key={h.hold}
          text={t('held.renew', { name: d.name })}
          readOnly={false}
          onCheck={() => renew.check(h)}
          onDismiss={() => renew.stop(h)}
          overlayId="domains-renew-held-stop"
          inFlight={renew.checking || renew.running}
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
          icon={note === 'renewed' ? 'check' : note === 'dueShort' || note === 'autoRefused' ? 'warn' : 'clock'}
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
      {pending ? (
        r?.autoRenew != null ? (
          <Facts layout="spec" label={t('ov.renewal')} items={[{ label: t('renew.auto'), value: onOff(t, r.autoRenew) }]} />
        ) : null
      ) : (
        <Facts
          layout="spec"
          label={t('ov.renewal')}
          items={r === null ? [{ label: t('ov.renewal'), value: unset }] : [
            autoRenewLine(r),
            ...(r.autoRenew === true && r.leadDays !== null ? [{ label: t('renew.lead'), value: t('renew.leadDays', { count: r.leadDays }) }] : []),
            // A term of more than a year shows its whole price and length (the wallet answer is about that total).
            ...(r.chargeCents !== null && priceNow ? [{ label: t('renew.price'), value: r.years !== null && r.years > 1 ? t('renew.priceTerm', { price: cents(r.chargeCents) ?? '', years: r.years }) : t('renew.priceYear', { price: cents(r.chargeCents) ?? '' }) }] : []),
            // Past the expiry nothing renews automatically: no wallet answer for a renewal that will not come.
            ...(r.willRenew === false || pastExpiry ? [] : [{ label: t('renew.wallet'), value: coverage(r) }]),
          ]}
        />
      )}
      {controls && drawer === 'now' && renewable(d) && !supportRenews && !renewing && (!movedAway || heldRenew.length > 0) ? (
        <RenewDrawer
          key="now"
          d={d}
          write={renew}
          onClose={closeDrawer}
          onNotRenewable={() => setQuoteRefused(true)}
          onDone={(order) => {
            setPlaced(order);
            closeDrawer();
          }}
          onProved={() => {
            // A read proved the held renewal: it went through. The drawer closes; its order is on the Orders tab.
            void invalidate(['orders', 'domain', 'domains', ...renewReads]);
            setNote('renewed');
            closeDrawer();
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
    </SubSection>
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
  const expected = heldIdent?.exp ?? pinned ?? d.expiresAt;
  const ready = (tlds.data !== undefined || tlds.error !== null) && (limits.data !== undefined || limits.error !== null);
  const fits = span.max >= span.min;
  // Keyed on the expiry it renews from: after a renewal moved it, a reopened drawer reads a fresh quote. And on the phase
  // (before the expiry, or in grace at the late price): crossing the expiry reads a fresh quote, never the cached one.
  const quote = useQuote(ready && fits ? { name: d.name, years, action: 'renew', exp: d.expiresAt, phase: grace ? 'grace' : 'term' } : null);
  const q = quote.data;
  // A quote of the other phase (read before the expiry, shown after it, or the other way round) is not the price now.
  const phaseMismatch = q !== undefined && q.grace !== null && q.grace !== grace;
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
  useEffect(() => {
    if (wasHeld.current && held.length === 0) {
      if (!ending.current && lastHeld.current) setDeparted(lastHeld.current);
      ending.current = false;
    }
    wasHeld.current = held.length > 0;
    if (heldIdent) lastHeld.current = heldIdent;
  }, [held.length, heldIdent]);
  useEffect(() => {
    if (departed && renewReached(departed, d.expiresAt)) {
      setDeparted(null);
      onProved();
    }
  }, [departed, d.expiresAt, onProved]);
  // A held renewal is repeated as it was sent: every part of it is in its identity (domain, years, expiry, total, key).
  // No online renewal (in grace on a longer least term, or a least term longer than the account's longest order):
  // support renews it.
  // The quote was priced from another expiry than the one shown (a renewal elsewhere moved it): the drawer takes that
  // expiry and reads the domain again; Renew waits until both dates come from the same expiry.
  const base = q?.baseExpiresAt ?? null;
  const baseMoved = !last && base !== null && expected !== null && Date.parse(base) !== Date.parse(expected);
  useEffect(() => {
    if (!baseMoved || base === null) return;
    setPinned(base);
    void invalidate(['domain']);
  }, [baseMoved, base]);
  const off = span.why === 'movedAway' ? t('renew.movedAway')
    : span.why === 'closed' ? t('renew.off.closed')
    : span.why === 'graceTerm' || span.why === 'accountCap' ? t('renew.off.graceSupport')
    : !fits ? t('renew.off.tooLong')
    : !expected ? t('renew.off.noExpiry')
      : last ? undefined
        : !ready || quote.isPending || quote.isFetching || baseMoved || phaseMismatch ? t('buy.off.price')
          // A price whose read again failed is not the total to send (the last one stays on screen until then).
          : !q || quote.error ? t('buy.off.noPrice')
            : q.coverage === 'covers_nothing' ? t('buy.off.wallet')
              : undefined;
  const send = async (vars: RenewVars) => {
    if (pressing.current) return;
    pressing.current = true;
    setDeparted(null);
    try {
      const r = await write.run(vars);
      const sameKey = held.filter((h) => (h.identity as RenewIdent).key === vars.key);
      if (r.outcome === 'done') {
        ending.current = true;
        for (const h of sameKey) await write.settle(h);
        // The wallet is lower now: the prices and wallet answers kept for a minute are read again.
        void invalidate(renewReads);
        const order = (r.data as Accepted | null | undefined)?.order;
        return order ? onDone(order.id) : onClose();
      }
      // The key's first try reached Hoody with other choices, or its own refusal (recorded) is answered again: that try
      // is settled, the form opens again and the next press is a new renewal with a new key.
      const settles = r.outcome === 'failed' && !r.cancelled && (r.code === 'IDEMPOTENCY_INTENT_MISMATCH' || (vars.key === heldIdent?.key && r.code !== undefined && RECORDED_RENEW.has(r.code)));
      if (settles) {
        ending.current = true;
        for (const h of sameKey) await write.settle(h);
      }
      if (r.outcome === 'failed' && !r.cancelled && recorded(r.status)) setKey(buyKey());
      // The price moved or the wallet is short: the quote is read again, once.
      if (r.outcome === 'failed' && !r.cancelled && (r.code === 'CHARGE_EXCEEDS_MAX' || r.code === 'INSUFFICIENT_BALANCE')) void quote.refetch();
      // The expiry moved since this drawer opened: the refusal names the new one, which the next press is sent against;
      // the domain and the quote are read again.
      if (r.outcome === 'failed' && !r.cancelled && r.code === 'DOMAIN_EXPIRY_CHANGED') {
        setPinned(r.refusalData?.expires_at?.[0] ?? null);
        void invalidate(['domain', 'domains']);
        void quote.refetch();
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
    if (off !== undefined) return;
    setPresses((n) => n + 1);
    if (last) return setAgain(true);
    if (!q || !expected) return;
    void send({ domain: d.name, years, expected, maxCents: q.totalCents, key, press: newKey(), domainId: d.id });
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
        subtitle={span.why === 'movedAway' ? t('renew.movedAway') : span.why === 'closed' ? t('renew.closed', { name: d.name }) : span.why === 'graceTerm' ? t('renew.graceSupport', { name: d.name }) : span.why === 'accountCap' ? t('renew.accountCap', { name: d.name }) : !fits ? t('renew.tooLong', { name: d.name }) : grace ? t('renew.subtitleGrace') : t('renew.subtitle')}
        busy={write.running}
        reason={off ?? (fits && !last ? t('renew.noRefund') : undefined)}
        topNote={refusal.shown || last ? presses : null}
        primary={
          <Button variant="primary" literal={!last && q !== undefined} busy={write.running} isDisabled={off !== undefined} disabledReason={off} onPress={press}>
            {last ? t('renew.again') : q ? t('renew.cta', { price }) : t('renew.ctaNoPrice')}
          </Button>
        }
      >
        <Form layout="bare" busy={write.running} locked={last !== null} onSubmit={press}>
          <Stack gap={4}>
            {held.map((h) => (
              <HeldBand
                key={h.hold}
                text={t('held.renew', { name: d.name })}
                readOnly={false}
                onCheck={async () => {
                  if (await write.check(h)) onProved();
                }}
                onDismiss={() => {
                  ending.current = true;
                  void write.stop(h);
                }}
                overlayId="domains-renew-drawer-held-stop"
                inFlight={write.checking || write.running}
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
                ) : !ready || quote.isPending ? (
                  <Band tone="neutral" icon="clock">{t('quote.reading')}</Band>
                ) : quote.error || !q ? (
                  <Band tone="warn" icon="warn" error={quote.error} actions={<Button variant="secondary" size="sm" icon="reload" busy={quote.isFetching} onPress={() => void quote.refetch()}>{t('tryAgain')}</Button>}>
                    {failed ?? t('quote.failed')}
                  </Band>
                ) : (
                  <>
                    <Facts
                      layout="spec"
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
                    />
                    {walletShort ? (
                      <SettingGroup>
                        <SettingRow
                          label={t('quote.wallet')}
                          help={t('buy.walletShortHelp', { price: cents(q.totalCents) ?? '' })}
                          actions={
                            <>
                              {fundsHref ? (
                                <FundsPress href={fundsHref} onFunds={onFunds}>
                                  <PageLinkTo href={fundsHref}>{t('buy.addFunds')}</PageLinkTo>
                                </FundsPress>
                              ) : null}
                              <TextButton busy={quote.isFetching} onPress={() => void quote.refetch()}>
                                {t('buy.checkBalance')}
                              </TextButton>
                            </>
                          }
                        />
                      </SettingGroup>
                    ) : null}
                  </>
                )}
              </FormSection>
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
          if (!heldIdent || d.renewal?.movedAway === true) return;
          void send({ domain: d.name, years: heldIdent.y, expected: heldIdent.exp, maxCents: heldIdent.max, key: heldIdent.key, press: newKey(), domainId: heldIdent.i ?? d.id });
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
  const domainQ = useDomain(d.name);
  const refetchDomain = async () => (await domainQ.refetch()).data;
  const save = async () => {
    if (off !== undefined) return;
    if (on === startOn) {
      const fresh = await refetchDomain();
      const now = fresh?.renewal?.autoRenew;
      if (now !== undefined && now !== null && now !== startOn) return setMovedElsewhere(true);
    }
    // The setting the drawer opened with goes too: changed elsewhere since (in the moment after the read above), the API
    // changes nothing and says so.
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
      busy={write.running}
      reason={off}
      primary={
        <Button variant="primary" busy={write.running} isDisabled={off !== undefined} disabledReason={off} onPress={() => void save()}>
          {t('renew.save')}
        </Button>
      }
    >
      <Form layout="bare" busy={write.running} locked={waits} onSubmit={() => void save()}>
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

