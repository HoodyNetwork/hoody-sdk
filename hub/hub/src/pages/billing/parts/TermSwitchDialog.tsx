// Change billing term (?termSwitch=<whole subscription id>, over Wallet & usage): the term the subscription's next
// renewal bills. Nothing is charged now (one PUT, no idempotency key, so a Dialog, never the Checkout drawer). The prices
// shown are the switch quote's only (what that term would charge at the next renewal, at today's rate). A send whose
// answer is unknown "may have gone through": the dialog holds it, with Check again (a read only) and Stop tracking.
import { Dialog, EmptyState, ErrorState, Facts, Ledger, Notice, RowNote, Skeleton, Stack, useGo, useSearch, useStrings } from '@kit';
import type { OutcomeLike } from '@kit';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useBillingTerm, useSubs, useSwitchQuote } from '../data';
import { day, hostLabel, subByWholeId, switchableTerms } from '../logic';
import { links, returnPath } from '../links';
import type { RawSub, SubTerms } from '../types';
import strings from '../strings.en.json';
import { Money, type T } from './Bits';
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
  const close = () => go(returnPath(q.from) ?? links.view('wallet'), { replace: true });
  return <TermSwitch key={id} t={t} id={id} banned={banned} onClose={close} />;
}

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

function TermSwitch({ t, id, banned, onClose }: { t: T; id: string; banned: boolean; onClose: () => void }) {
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
  // The last send's outcome, as the dialog shows it. A hold core kept from an earlier visit is "may have gone through".
  const [outcome, setOutcome] = useState<OutcomeLike | null>(null);
  const held = change.rowHeld(id);
  const shown: OutcomeLike | null = outcome ?? (held ? { kind: 'pending', message: t('switch.unknownBody') } : null);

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
  const working = busy || change.running;
  const send = async () => {
    // No send without the price on screen: one that failed to refresh is hidden behind its error, though it was read once.
    if (sending.current || !sub || !terms || picked === null || unchanged || banned || !quote.data || quote.isError) return;
    sending.current = true;
    setBusy(true);
    try {
      await sendOnce(picked);
    } finally {
      sending.current = false;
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
    if (scheduleOf(fresh) !== seen) {
      setSeen(scheduleOf(fresh));
      setOutcome({ kind: 'not_sent', message: t('switch.unread') });
      return;
    }
    setOutcome(null);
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
    setOutcome({ kind: r.outcome === 'not_sent' ? 'not_sent' : 'failed', ...(r.code ? { code: r.code } : {}), message: t('switch.failed') });
  };

  const checkAgain = async (): Promise<boolean> => {
    const ok = await change.readBackRow(id);
    if (!ok) return false;
    void subs.refetch();
    setOutcome(null);
    return true;
  };

  // What the dialog holds: the subscriptions read (loading, failed, gone), the hand-off, else the switch itself.
  const until = sub ? day(sub.paid_through) : null;
  const q = quote.data;
  const isCurrent = !!terms && picked === terms.termMonths && terms.nextTermMonths === null;
  const isPending = shown?.kind === 'pending';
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
  ) : (
    <Stack gap={4}>
      <Stack gap={2}>
        <Facts
          layout="line"
          label={t('switch.server')}
          items={[
            { label: t('switch.server'), value: serverLabel },
            { label: t('switch.plan'), value: planLabel },
            ...(until ? [{ label: t('switch.paidUntil'), value: until }] : []),
          ]}
        />
        <RowNote>{t('switch.when')}</RowNote>
      </Stack>
      <TermField
        label={t('term.label')}
        choices={choices}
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
            { id: 'now', label: t('switch.chargedNow'), amount: <Money cents={0} /> },
            // The saving alone: the term's offer is already said beside its choice above.
            ...(q.savingsCents > 0 ? [{ id: 'savings', label: t('buy.savings'), amount: <Money cents={q.savingsCents} sign="-" />, tone: 'ok' as const }] : []),
            ...(q.nextPaidThrough && day(q.nextPaidThrough) ? [{ id: 'until', label: t('switch.nextUntil'), amount: day(q.nextPaidThrough) as string }] : []),
          ]}
          total={{ label: t('switch.nextRenewal', { date: day(q.paidThrough) ?? until ?? '—' }), amount: <Money cents={q.chargeCents} /> }}
        />
      )}
      {sub.auto_renew === false && until && <Notice>{t('switch.autoRenewOff', { date: until })}</Notice>}
    </Stack>
  );

  const ready = !!sub && !!terms && switchable.length > 1 && !handedOff;
  const keep = !!terms && picked === terms.termMonths && terms.nextTermMonths !== null;
  return (
    <Dialog
      overlayId="billing-term-switch"
      isOpen
      centered
      size="lg"
      onOpenChange={(open) => !open && !working && onClose()}
      title={t('switch.title')}
      {...(ready
        ? {
            primaryLabel: working ? t('switch.working') : keep ? t('switch.keepCurrent') : t('switch.confirm'),
            onPrimary: () => void send(),
            primaryDisabled: banned || unchanged || !quote.data || quote.isError || isPending,
          }
        : {})}
      {...(ready && (banned || unchanged || quote.isError || isPending)
        ? { primaryDisabledReason: banned ? t('mkt.suspended') : isPending ? t('switch.unknownBody') : unchanged ? t('switch.pick') : t('switch.quoteErr') }
        : {})}
      cancelLabel={t('action.close')}
      busy={working}
      outcome={shown ?? undefined}
      onCheck={isPending ? checkAgain : undefined}
      // Stop tracking is offered whenever the outcome is unread, with or without the subscription row (a failed read,
      // a server that has gone): the hold is core's, and this dialog can always release it.
      outcomeActions={
        isPending ? (
          <HoldDismiss
            t={t}
            find={() => change.holds(id)}
            onDismiss={(h) => void change.dismissHeld(h).finally(() => void subs.refetch().then(() => setOutcome(null)))}
          />
        ) : undefined
      }
    >
      {body}
    </Dialog>
  );
}
