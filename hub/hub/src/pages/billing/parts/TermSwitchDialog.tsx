// Change billing term (?termSwitch=<whole subscription id>, over Wallet & usage): the term the subscription's next
// renewal bills. Nothing is charged now (one PUT, no idempotency key, so a Dialog, never the Checkout drawer). The prices
// shown are the switch quote's only (what that term would charge at the next renewal, at today's rate). A send whose
// answer is unknown "may have gone through": the dialog holds it, with Check again (a read only) and Stop tracking.
import { Button, Dialog, EmptyState, ErrorState, Facts, FormSection, Ledger, Notice, Skeleton, Stack, useGo, useQuotePress, useSearch, useStrings } from '@kit';
import type { OutcomeLike } from '@kit';
import { LostAnswer } from '@kit/states/LostAnswer';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useBillingTerm, useSubs, useSwitchQuote } from '../data';
import { commerceRules } from '@core';
import { cents, day, hostLabel, subByWholeId, switchableTerms, utcMoment } from '../logic';
import { links, returnPath } from '../links';
import type { RawSub, SubTerms } from '../types';
import strings from '../strings.en.json';
import { Money, type T } from './Bits';
import extendStrings from './ExtendDialog.strings.en.json';
import { HoldDismiss } from './HoldDismiss';
import { MoneyHandoff, moneyInWebHub } from './moneyHandoff';
import { type TermChoice, TermField } from './TermField';

/** Mounts the dialog when the address asks for one (?termSwitch=<whole subscription id>). */
export function TermSwitchDialog({ banned }: { banned: boolean }) {
  const t = useStrings(strings);
  const q = useSearch();
  const go = useGo();
  const id = q.termSwitch;
  if (!id) return null;
  const close = () => go(returnPath(q.from) ?? links.view('wallet'), { replace: true, gone: true });
  return <TermSwitch key={id} t={t} id={id} banned={banned} onClose={close} />;
}

/** The API's refusal of a term's price and of a term change while another change of that server is unfinished. */
const PLAN_CHANGING = 'SUBSERVER_DORMANT';

/** What the subscription's schedule is now, as the dialog compares it: the term the next renewal would bill. */
const nextOf = (x: SubTerms): number => x.nextTermMonths ?? x.termMonths;
/** The schedule the dialog was opened on: a send goes out only while the row still shows it. The plan, the paid-through
 *  date and the renewal's charge belong to it: the price confirmed is that plan's, at that date. So do the offers of
 *  every term the plan sells: another term's price can change while the renewal's stays. */
const scheduleOf = (sub: RawSub | null): string =>
  sub?.terms
    ? [
        sub.state,
        sub.terms.termMonths,
        sub.terms.nextTermMonths ?? '',
        sub.plan_id ?? '',
        sub.paid_through ?? '',
        sub.terms.renewal?.chargeCents ?? '',
        sub.terms.planTerms.map((x) => `${x.termMonths}:${x.freeMonths}:${x.discountPercent}`).join(','),
      ].join('|')
    : '';

/** The price of every term shown, by its months: the same quote the picked term is confirmed by, read for each choice, so
 *  the terms compare before one is picked. A term whose price is not read (or failed to refresh) has none. */
function usePrices(terms: readonly number[], ask: ((term: number) => Parameters<typeof useSwitchQuote>[0]) | null): ReadonlyMap<number, number> {
  const at = (i: number) => (ask && terms[i] !== undefined ? ask(terms[i]) : null);
  // A plan sells five terms at most (a month, a quarter, half a year, a year, two years).
  const read = [useSwitchQuote(at(0)), useSwitchQuote(at(1)), useSwitchQuote(at(2)), useSwitchQuote(at(3)), useSwitchQuote(at(4))];
  return new Map(terms.flatMap((m, i) => (read[i]?.data && !read[i].isError ? [[m, read[i].data.chargeCents] as const] : [])));
}

/** In place of the terms while the plan is being changed: no term can be priced or picked until that is finished. */
function PlanChanging({ t, onCheck }: { t: T; onCheck: () => void }) {
  return (
    <Stack gap={3}>
      <Notice icon="hourglass">{t('switch.changing')}</Notice>
      <Button size="sm" onPress={onCheck}>
        {t('buy.checkAgain')}
      </Button>
    </Stack>
  );
}

function TermSwitch({ t, id, banned, onClose: close }: { t: T; id: string; banned: boolean; onClose: () => void }) {
  // Left with Back while its send is out: the late answer leads nowhere, the person has chosen another view by then.
  const onScreen = useRef(true);
  useEffect(() => {
    onScreen.current = true;
    return () => {
      onScreen.current = false;
    };
  }, []);
  const onClose = () => {
    if (onScreen.current) close();
  };
  const subs = useSubs();
  const change = useBillingTerm();
  const handedOff = moneyInWebHub();
  // The subscription by its whole id only: a later read never retargets the dialog, and one that left the list is gone.
  const sub = subByWholeId(subs.data?.subs, id);
  const terms = sub?.terms ?? null;
  const switchable = sub?.state === 'active' && terms ? switchableTerms(terms) : [];
  // The schedule the person is looking at: a send compares the fresh row with it (a change made elsewhere is shown first).
  const [seen, setSeen] = useState<string | null>(null);
  useEffect(() => {
    if (seen === null && sub?.terms) setSeen(scheduleOf(sub));
  }, [seen, sub]);
  const [pick, setPick] = useState<number | null>(null);
  // The term the dialog opens on: the one the next renewal bills, while it is still a choice; one no longer sold (the
  // API renews it monthly) opens on what the renewal really bills, so a radio is checked and its quote reads.
  const base = terms ? (switchable.includes(nextOf(terms)) ? nextOf(terms) : (terms.renewal?.termMonths ?? 1)) : null;
  const picked = terms ? (pick !== null && switchable.includes(pick) ? pick : base) : null;
  const unchanged = !terms || picked === base;
  // The price is asked for the row as it is shown now, so it always belongs to the plan and date above it: once that row
  // moved, by a read in the background too, every term is priced anew, and Confirm waits for it. `seen` is only what a
  // send compares.
  const quote = useSwitchQuote(terms && picked !== null && !handedOff && switchable.length > 1 ? { id, term: picked, schedule: scheduleOf(sub) } : null);
  const prices = usePrices(switchable, terms && !handedOff && switchable.length > 1 ? (term) => ({ id, term, schedule: scheduleOf(sub) }) : null);
  // The last send's outcome, as the dialog shows it. A hold core kept from an earlier visit is "may have gone through".
  const [outcome, setOutcome] = useState<OutcomeLike | null>(null);
  const held = change.rowHeld(id);
  const shown: OutcomeLike | null = held ? { kind: 'pending', message: t('switch.unknownBody') } : outcome;

  const choices: TermChoice[] = useMemo(() => {
    if (!terms) return [];
    const byTerm = new Map(terms.planTerms.map((x) => [x.termMonths, x] as const));
    return switchable.map((m) => ({
      // Monthly is always offered for a renewal (the API's rule), even when the plan no longer sells it to new servers.
      term: byTerm.get(m) ?? { termMonths: m, freeMonths: 0, discountPercent: 0 },
      mark: m === terms.termMonths ? t('switch.current') : m === terms.nextTermMonths ? t('switch.scheduled') : null,
    }));
  }, [terms, switchable.join(','), t]); // eslint-disable-line react-hooks/exhaustive-deps

  // One press at a time, from the press itself (a ref) through the read before the send to its answer: a second press
  // while the first is out does nothing, never a "not sent" of its own over the first, and the dialog stays open.
  const sending = useRef(false);
  const [busy, setBusy] = useState(false);
  // The request itself is out. Before that, while the press still reads, leaving cancels: nothing is sent.
  const [out, setOut] = useState(false);
  const working = busy || change.running;
  const send = async () => {
    // No send without the price on screen: one that failed to refresh is hidden behind its error, though it was read once.
    if (sending.current || held || !sub || !terms || picked === null || unchanged || banned || !quote.data || quote.isError) return;
    sending.current = true;
    setBusy(true);
    try {
      await sendOnce(picked);
    } finally {
      sending.current = false;
      setOut(false);
      setBusy(false);
    }
  };
  // The read before a send, while it is out: a read that waits for the connection (paused offline) ends it at once as a
  // failed read, so nothing is sent when the connection comes back and the dialog is never left on "Saving".
  const readWaiting = useRef<(() => void) | null>(null);
  const paused = subs.fetchStatus === 'paused';
  useEffect(() => {
    if (paused) readWaiting.current?.();
  }, [paused]);
  const sendOnce = async (picked: number) => {
    // Bound to the schedule shown: a row gone or no longer active closes the dialog and sends nothing; a schedule that
    // moved while it was open is shown again, and only a second press sends.
    const read = await new Promise<Awaited<ReturnType<typeof subs.refetch>> | null>((done) => {
      readWaiting.current = () => done(null);
      if (paused) return done(null);
      subs.refetch().then(done, () => done(null));
    });
    readWaiting.current = null;
    // A read that failed proves nothing about the schedule (refetch keeps the older data): nothing is sent. It says the
    // read failed (the kit titles the outcome "Nothing was sent"), never that the subscription changed.
    if (!read || read.isError) {
      setOutcome({ kind: 'not_sent', message: t('subs.loadErr') });
      return;
    }
    const fresh = subByWholeId(read.data?.subs, id);
    if (!fresh || fresh.state !== 'active' || !fresh.terms) {
      setOutcome({ kind: 'failed', message: t('switch.gone') });
      return;
    }
    const moved = scheduleOf(fresh) !== seen;
    if (moved) setSeen(scheduleOf(fresh));
    // The price or the terms on screen changed while the read was out: said, and only another press sends.
    if (!order.recheck()) return;
    if (moved) {
      setOutcome({ kind: 'not_sent', message: t('switch.unread') });
      return;
    }
    // Left while the read was out: a dialog that has closed sends nothing.
    if (!onScreen.current) return;
    setOutcome(null);
    // What an earlier Check again found is over: it says nothing about this send.
    setLooked(false);
    setOut(true);
    const r = await change.run({ id, term_months: picked });
    if (r.outcome === 'done') {
      void subs.refetch();
      onClose();
      return;
    }
    if (r.outcome === 'pending' || r.code === 'READ_BACK_FIRST') {
      setOutcome({ kind: 'pending', message: t('switch.unknownBody') });
      return;
    }
    // The plan no longer sells that term: the subscriptions are read again, so the choices are what is sold now.
    if (r.code === 'BILLING_TERM_NOT_AVAILABLE') {
      void subs.refetch();
      setPick(null);
      setOutcome({ kind: 'failed', code: r.code, message: t('switch.termGone') });
      return;
    }
    // An upgrade of this server is under way: its term waits for it (the API refuses, nothing changed).
    if (r.code === PLAN_CHANGING) {
      void subs.refetch();
      setOutcome({ kind: 'failed', message: t('switch.changing') });
      return;
    }
    setOutcome({ kind: r.outcome === 'not_sent' ? 'not_sent' : 'failed', ...(r.code ? { code: r.code } : {}), message: t('switch.failed') });
  };

  // A change sent elsewhere is the news from here on: what this dialog said before it never comes back when it is settled.
  useEffect(() => {
    if (held && !busy) setOutcome(null);
  }, [held, busy]);

  const [looked, setLooked] = useState(false);
  const checkAgain = async (): Promise<boolean> => {
    setLooked(false);
    const ok = await change.readBackRow(id);
    if (!ok) {
      setLooked(true);
      return false;
    }
    void subs.refetch();
    setOutcome(null);
    return true;
  };

  // What the dialog holds: the subscriptions read (loading, failed, gone), the hand-off, else the switch itself.
  const until = sub ? day(sub.paid_through) : null;
  // The paid period is over and its computers still run for a day: the choice is charged as soon as the wallet covers it.
  const stop = commerceRules.stopAhead(sub);
  const q = quote.data;
  const isCurrent = !!terms && picked === terms.termMonths && terms.nextTermMonths === null;
  const changing = quote.isError && (quote.error as { code?: unknown } | null)?.code === PLAN_CHANGING;
  const isPending = shown?.kind === 'pending';
  const disabled = banned || unchanged || !q || quote.isError || isPending;
  const moves = useStrings(extendStrings);
  const order = useQuotePress(
    JSON.stringify([picked, scheduleOf(sub), stop?.at, sub?.auto_renew, q?.savingsCents, q?.paidThrough, q?.nextPaidThrough, disabled]),
    q?.chargeCents,
    disabled || working,
    () => !sending.current,
    () => void send(),
    (_, price) => {
      if (isPending) return;
      setOutcome({ kind: 'not_sent', message: price ? moves('ext.priceChanged', { from: cents(price.from), to: cents(price.to) }) : sending.current && !q ? t('switch.unread') : moves('switch.changed') });
    },
  );
  const serverLabel = sub ? hostLabel(sub) : '—';
  const planLabel = sub?.plan?.title || '—';
  const body = subs.isPending ? (
    <Skeleton variant="rows" rows={4} />
  ) : subs.isError && !sub ? (
    <ErrorState size="sm" title={t('switch.gone')} error={subs.error} onRetry={() => void subs.refetch()} />
  ) : !sub || !terms || switchable.length < 2 ? (
    <EmptyState size="sm" icon="calendar" title={t('switch.gone')} />
  ) : handedOff ? (
    <MoneyHandoff />
  ) : changing ? (
    <PlanChanging
      t={t}
      onCheck={() => {
        // The subscription too: one that is no longer active says so itself.
        void subs.refetch();
        void quote.refetch();
      }}
    />
  ) : (
    <Stack gap={4}>
      <FormSection label={t('switch.server')}>
        <Facts
          layout="line"
          label={t('switch.server')}
          items={[
            { label: t('switch.server'), value: serverLabel },
            { label: t('switch.plan'), value: planLabel },
            ...(until ? [{ label: t('switch.paidUntil'), value: until }] : []),
          ]}
        />
      </FormSection>
      <TermField
        label={t('term.label')}
        choices={choices.map((c) => ({ ...c, price: prices.has(c.term.termMonths) ? cents(prices.get(c.term.termMonths) as number) : null }))}
        value={picked ?? terms.termMonths}
        onChange={(m) => {
          setPick(m);
          if (outcome?.kind !== 'pending') setOutcome(null);
        }}
        disabled={banned || working || isPending}
      />
      {isCurrent ? null : quote.isError ? (
        <ErrorState size="sm" title={t('switch.quoteErr')} error={quote.error} onRetry={() => void quote.refetch()} />
      ) : !q ? (
        <Skeleton variant="rows" rows={3} />
      ) : (
        <Ledger
          label={t('switch.summary')}
          rows={[
            // The renewal is due already: it is charged within a minute once it can be, so "Charged now: $0.00" is left out.
            ...(stop ? [] : [{ id: 'now', label: t('switch.chargedNow'), amount: <Money cents={0} /> }]),
            // The saving alone: the term's offer is already said beside its choice above.
            ...(q.savingsCents > 0 ? [{ id: 'savings', label: t('buy.savings'), amount: <Money cents={q.savingsCents} sign="-" />, tone: 'ok' as const }] : []),
            ...(q.nextPaidThrough && day(q.nextPaidThrough) ? [{ id: 'until', label: t('switch.nextUntil'), amount: day(q.nextPaidThrough) as string }] : []),
          ]}
          total={{ label: stop ? t('switch.renewalDue') : t('switch.nextRenewal', { date: day(q.paidThrough) ?? until ?? '—' }), amount: <Money cents={q.chargeCents} /> }}
        />
      )}
      {sub.auto_renew === false && until && <Notice>{t('switch.autoRenewOff', { date: (stop && utcMoment(stop.at, true)) || until })}</Notice>}
    </Stack>
  );

  // Nothing to confirm while the plan is being changed: the body says so, once, and offers to look again.
  const ready = !!sub && !!terms && switchable.length > 1 && !handedOff && !changing;
  const keep = !!terms && picked === terms.termMonths && terms.nextTermMonths !== null;
  return (
    <Dialog
      sign="clock"
      overlayId="billing-term-switch"
      isOpen
      centered
      size="lg"
      onOpenChange={(open) => !open && !working && onClose()}
      title={t('switch.title')}
      why={ready && terms ? (stop ? ((picked ?? terms.termMonths) > 1 ? t('switch.whenDueLonger') : t('switch.whenDue')) : t('switch.when')) : undefined}
      {...(ready
        ? {
            primaryLabel: working ? t('switch.working') : keep ? t('switch.keepCurrent') : stop ? t('switch.title') : t('switch.confirm'),
            primaryPress: order.button,
            onPrimary: order.release,
            primaryDisabled: disabled,
          }
        : {})}
      {...(ready && (banned || unchanged || quote.isError || isPending)
        ? { primaryDisabledReason: banned ? t('mkt.suspended') : isPending ? t('switch.unknownBody') : unchanged ? t('switch.pick') : t('switch.quoteErr') }
        : {})}
      // Cancel beside the button that changes the term; Close where nothing is left to cancel.
      cancelLabel={t(ready && !isPending ? 'action.cancel' : 'action.close')}
      busy={working}
      // Back waits for the answer of a request that is out: the dialog is where it is said.
      dirty={out || change.running}
      guardParams={['termSwitch']}
      outcome={shown ?? undefined}
      onCheck={isPending ? checkAgain : undefined}
      pendingAbove
    >
      {isPending ? (
        <Stack gap={4}>
          {/* Stop tracking is offered whenever the outcome is unread, with or without the subscription row (a failed read,
              a server that has gone): the hold is core's, and this dialog can always release it. */}
          <HoldDismiss
            t={t}
            find={() => change.holds(id)}
            onDismiss={(h) => void change.dismissHeld(h).finally(() => void subs.refetch().then(() => setOutcome(null)))}
          >
            {(ask) => <LostAnswer sent={<span>{t('switch.unknownBody')}</span>} found={looked ? <span>{t('co.stillUnknown')}</span> : null} onStop={ask} stopWarned />}
          </HoldDismiss>
          {body}
        </Stack>
      ) : body}
    </Dialog>
  );
}
