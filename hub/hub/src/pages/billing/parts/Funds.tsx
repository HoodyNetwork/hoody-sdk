import { ReceiptHead } from './ReceiptHead';
// Add funds: type or pick an amount, choose card or crypto, read what the wallet will hold, continue on the provider's
// own page. The wallet balance changes only after the provider confirms (the payment-return band on this page says so).
// No card data or secret is ever typed or shown here.
import {
  AmountField,
  type AmountPick,
  Button,
  ConfirmDialog,
  CutFrame,
  EmptyState,
  ErrorState,
  type Fact,
  Facts,
  Ledger,
  type LedgerRow,
  Link,
  LinkButton,
  OutcomeBanner,
  RadioGroup,
  RowNote,
  Skeleton,
  Stack,
  PanelNote,
  Why,
  formatTime,
  usePathname,
  useQuotePress,
  useSearch,
  useStrings,
} from '@kit';
import { commerceRules, type ErrorInfo, hostEnv, isStandalone, servedHubUrl } from '@core';
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { leaveTo, noteTopUpEnded, type TopUpIgnored, type TopUpResult, type TopUpShown, useBalance, useTopUp } from '../data';
import { pageFaq } from '../faq';
import { amountFits, boundsText, cents, centsFromUsd, isPresetAmount, narrowedRange, normalizeAmount, presets, usd } from '../logic';
import type { TopUpMethod, Word } from '../types';
import { Band, type T, say } from './Bits';
import { LostAnswer } from '@kit/states/LostAnswer';
import type { FundsStage } from './Bits.pure';
import { Resend } from './Resend';
import { useQuestion } from './Questions';
import { legalUrl } from './legal';
import { MoneyHandoff, moneyInWebHub } from './moneyHandoff';
import s from './parts.module.css';
import { PayWays } from './PayWays';
import strings from './Funds.strings.en.json';
import styles from './Funds.module.css';

/** What a request asked for: the receipt of a hand-off or of a payment that is not confirmed names exactly this. */
interface Sent {
  method: TopUpMethod['key'];
  amount: string;
  /** The wallet as read at the press, in cents; null when it was not read. The receipt projects from this one figure:
   *  a wallet read again later may already hold the payment. */
  before: number | null;
}

type Phase = { kind: 'form' } | { kind: 'resolved'; key?: string } | { kind: 'redirect'; url: string; sent: Sent | null } | { kind: 'error'; word: Word; unknown: boolean; info?: ErrorInfo };

/** A method's bounds: the interval an amount is checked against. */
type Bounds = Pick<TopUpMethod, 'min' | 'max'>;

export interface Funds {
  /** Both drawer headers describe the same payment stage. */
  stage: FundsStage;
  body: ReactNode;
  footer: ReactNode;
  /** Why the last press sent nothing: the drawer's `outcome`, beside the button. */
  changed: string | null;
  /** One quiet fact at the left of the window's foot; none where nothing is sent or awaited. */
  safe: string | undefined;
  /** What the form would start with for a shortfall in cents: raised to the provider's smallest payment, as it is read from
   *  the server. Null while that is not known, or while another payment is still open. */
  adds: (missing: number) => number | null;
  /** The way to pay that smallest payment belongs to; null while none is known. */
  by: TopUpMethod['key'] | null;
  /** The button that named this amount (in cents) was pressed: the form starts with it, whatever was typed or refused before. */
  begin: (amount: number) => void;
  /** The form holds an amount: leaving it asks nothing, but the drawer counts it as input. */
  dirty: boolean;
  /** A send or a read-back is in flight: nothing closes the drawer. */
  busy: boolean;
}

/** Where the form is shown, when its home has more to say than the form knows. */
export interface FundsHome {
  /** What the checkout is buying (a plan's or a listing's name): the "still needed" row names it. */
  subject?: string;
  /** The home shows the payment stage under its drawer title. Without it the body opens with that sentence, so it is never lost. */
  subtitleShown?: boolean;
  /** What the leave button says once there is nothing left to cancel (the payment page is next, or adding funds is
   *  not offered). Without it the button keeps `cancelLabel` (a checkout's "Back to checkout" is right in both). */
  closeLabel?: string;
  /** A home that keeps this hook while the form is away (a checkout's funds step) says whether it is shown now. Leaving
   *  it after a hand-off ends that hand-off: the next entry is a fresh form. Without it the form counts as shown. */
  open?: boolean;
  /** Called at the press that asks for the payment ("Continue to payment", or an open one sent again), before it leaves. What it
   *  returns takes that back: it runs when no payment was asked for after all (refused, or another window was sending). */
  onSend?: () => () => void;
}


/** The press asked for a payment, or may have: an answer that never came. */
const askedFor = (r: TopUpResult | TopUpIgnored): boolean => !('ignored' in r) && (r.ok || (r.unknown && !r.elsewhere));

/** Cents as the amount field's text ("300" is "3.00"). */
const amountText = (c: number): string => `${Math.floor(c / 100)}.${String(c % 100).padStart(2, '0')}`;

/**
 * One hook for both homes of the form: the Add funds drawer and the in-place step of a checkout. `need` is what the
 * checkout is short by, in cents: the amount starts there, raised to the chosen provider's
 * minimum and kept under its maximum, until the person picks or types another amount. `banned`: the page knows the
 * account is suspended, so nothing that sends is offered (no fresh payment, no "Send the same request again"); a held
 * top-up keeps its read-only Check again and its Forget.
 *
 * The body, top to bottom: the answer of a send (one banner), the offered methods, the amount (one field, its range,
 * quick picks that fill it), a summary that follows the amount (what is added, the
 * wallet now, the wallet after and, from a checkout, whether the purchase is covered), one Why, and the sentence on where
 * the payment is made with the terms. After a send the form gives way to a receipt of what was asked for: the hand-off
 * ("Open the payment page" in the footer), or a payment page that is not confirmed. The footer
 * then has Cancel, the confirmed resend and Check again; Stop tracking is in the menu of the shared bar.
 *
 * On the standalone Hub the body opens with a band that sends the person to the served Hub, and the footer has no
 * "Continue to payment".
 */
export function useFunds(t: T, onCancel: () => void, cancelLabel: string, need: number | null, banned: boolean, home: FundsHome = {}): Funds {
  const topup = useTopUp();
  const f = useStrings(strings);
  const browser = hostEnv().browserPage === true;
  // The wallet row reads the page's one balance read; it gates nothing here (a top-up needs no balance).
  const balance = useBalance();
  // The standalone Hub opens a fresh Add funds drawer online. Never carry form values into that link.
  // Null on the served Hub, '' while the served address is unknown.
  const pathname = usePathname();
  const search = useSearch();
  const handoff = isStandalone() ? servedHubUrl(pathname + '?' + new URLSearchParams(search).toString()) : null;
  // The live terminal sends no payment either (moneyHandoff.term.tsx): the body says so with the web Hub's address, and
  // the footer has no "Continue to payment".
  const webHub = handoff === null && moneyInWebHub();
  // One availability answer: the machine that sends reads it and the form lists exactly its methods and bounds, so the two never disagree.
  const methods = topup.avail.methods;
  const readFailed = topup.avail.state === 'error';
  const recheck = (): void => {
    void topup.reload();
  };
  const [method, setMethod] = useState<TopUpMethod['key'] | null>(null);
  // The amount is one text: a quick pick fills it, the person types over it. It starts on a common amount.
  const [entry, setEntry] = useState('20');
  // The person typed it (a pick or a prefill is not typed): only typed text is input a close would lose.
  const [typed, setTyped] = useState(false);
  const [phase, setPhase] = useState<Phase>({ kind: 'form' });
  // The person's own amount wins over the prefilled shortfall; a new shortfall (another Add funds press) prefills again.
  const amountTouched = useRef(false);
  useEffect(() => {
    amountTouched.current = false;
  }, [need]);

  // A range the provider stated when it refused an amount narrows what that method accepts from then on: the bounds,
  // the quick amounts and the gate all follow it, within the range read with the method list (which can hold a lower
  // maximum than one payment's, and is read again at the refusal).
  const [stated, setStated] = useState<Partial<Record<TopUpMethod['key'], Bounds>>>({});
  const listed = methods.find((m) => m.key === method) ?? methods[0] ?? null;
  const chosen = useMemo(() => (listed ? { ...listed, ...narrowedRange(listed, stated[listed.key]) } : listed), [listed, stated]);
  // Only amounts the chosen provider takes are offered: a button for one it refuses would silently jump to another amount.
  const amounts = presets(chosen ? [chosen] : methods);
  const amount = normalizeAmount(entry);
  const fits = amountFits(amount, chosen);

  // A top-up left unknown (the drawer was closed, or the page reopened) comes back frozen on its own method and
  // amount, with only Check again: reopening never starts a second payment.
  const held = topup.pending;
  useEffect(() => {
    if (!held) return;
    setMethod(held.method);
    setEntry(held.amount);
    setTyped(false);
    setPhase((p) => (p.kind === 'form' ? { kind: 'error', word: { k: 'top.unknown' }, unknown: true } : p));
  }, [held?.method, held?.amount]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!method && methods[0]) setMethod(methods[0].key);
  }, [method, methods]);

  // A picked amount is one the chosen provider takes: a minimum above it (or another provider's bounds) moves it to the
  // first quick pick that fits, else leaves the field empty with its range under it. An amount the person typed stays
  // as typed, with the field's own error.
  useEffect(() => {
    // An amount the provider just refused stays as asked, with the field's error, until the person changes something.
    if (held || typed || phase.kind === 'error' || !chosen || !isPresetAmount(entry) || amountFits(normalizeAmount(entry), chosen)) return;
    const first = presets([chosen])[0];
    setEntry(first === undefined ? '' : String(first));
  }, [held, typed, entry, chosen, phase.kind]);

  // The home put the form away (a checkout went back to its review): a hand-off left behind is over, so the next entry
  // starts a fresh form. A payment that is not confirmed is core's record and comes back as it was.
  const shown = home.open !== false;
  useEffect(() => {
    if (!shown) setPhase((p) => (p.kind === 'redirect' ? { kind: 'form' } : p));
  }, [shown]);

  // A checkout's shortfall starts the amount: at least what is missing, within the chosen provider's bounds. An amount
  // the provider just refused stays as sent, with the field's error: the refusal is about that amount, never about one
  // the form put in its place.
  useEffect(() => {
    if (held || phase.kind === 'error' || need === null || need <= 0 || !chosen || amountTouched.current) return;
    // The same whole-cent interval the gate and the send check: an interval with no whole cent leaves the field alone.
    const range = commerceRules.topUpCents(chosen);
    if (range.min > range.max) return;
    const c = Math.min(Math.max(need, range.min), range.max);
    setEntry(amountText(c));
    setTyped(false);
  }, [held, need, chosen, phase.kind]);

  // A method switch or another amount after an attempt is another payment: the old error goes.
  const touch =
    <A,>(set: (a: A) => void) =>
    (a: A) => {
      // While the last payment page is unknown, the form is frozen: Check again only reads; the resend sends that same request.
      if (phase.kind === 'error' && phase.unknown) return;
      // While the request is out the form is frozen too: what was sent is what the payment page will ask for.
      if (topup.running) return;
      setPhase({ kind: 'form' });
      payment.forget();
      set(a);
    };

  const unknown = phase.kind === 'error' && phase.unknown;
  // A range the server refused is the amount field's own error: the field is where it is put right. It stands until
  // the amount or the method changes (touch), and until then the same request is not sent again. With the range the
  // refusal stated the sentence quotes it (the amount is outside it); with none it quotes no range.
  const rangeRefused = phase.kind === 'error' && phase.word.k === 'top.range';
  const refusedWords = !rangeRefused || !chosen ? undefined : !fits ? t('top.rangeRefused', boundsText(chosen)) : t('top.rangeRefusedPlain');
  // What the request on its way (or held) asks for: the held one's own record, else what the form holds (it is frozen
  // from the press to the answer).
  // The wallet as read, in cents; null while it is not read (its rows show a dash, never a guessed amount).
  const walletCents = balance.isPending || balance.isError || !balance.data ? null : centsFromUsd(balance.data.general);
  const asked: Sent | null = held ? { method: held.method, amount: held.amount, before: null } : chosen && amount ? { method: chosen.key, amount, before: walletCents } : null;
  const finish = (r: Awaited<ReturnType<typeof topup.submit>>) => {
    // A second press while this drawer's own send is out: the first one's answer is the outcome.
    if ('ignored' in r) return;
    // The key this send actually used (a fresh send has no `held` yet): its end is this tab's own.
    const key = r.key ?? held?.key;
    if (r.ok) {
      noteTopUpEnded(key);
      // The payment page itself is opened below, once this answer is drawn.
      setPhase({ kind: 'redirect', url: r.url, sent: asked });
    } else if (r.resolved) {
      // The band's own note stands in until this drawer's notice is really on screen (see the effect below).
      setPhase({ kind: 'resolved', key });
    } else {
      if (!r.unknown) noteTopUpEnded(key);
      if (r.word.k === 'top.range') {
        // The limits the form holds are not the provider's any more: they are read again. The range the refusal itself
        // states is what that method takes from then on, shown at once (the field quotes it only while the amount is
        // outside it: a range that holds the refused amount is never quoted against it).
        const range = r.range;
        if (asked && range) setStated((was) => ({ ...was, [asked.method]: range }));
        recheck();
      }
      setPhase({ kind: 'error', word: r.word, unknown: r.unknown, ...(r.info ? { info: r.info } : {}) });
    }
  };
  // The payment page opens once its answer is drawn, never in the turn the answer arrives. By then this panel has no
  // request out and no typed amount left to lose, so the leave question it asks while busy or edited has already stood
  // down and the browser has nothing to ask. Opened in the same turn, the panel still counted as busy and the browser
  // asked "leave this page?" on every top-up. A panel elsewhere that still holds unsaved work keeps its question.
  // Once per answer.
  const leftFor = useRef<Phase | null>(null);
  useEffect(() => {
    if (phase.kind !== 'redirect' || topup.running || leftFor.current === phase) return;
    leftFor.current = phase;
    try {
      leaveTo(phase.url);
    } catch {
      // The browser refused to navigate: the panel stays, and its notice keeps "Open the payment page" as the way on.
    }
  }, [phase, topup.running]);
  // The drawer's resolved notice is drawn only past its loading skeleton: only then does it stand in for the band's
  // "No longer waiting here". While it is hidden (or after the drawer closes) the band keeps its own.
  const drawerBusy = topup.avail.state === 'loading' || topup.loading;
  useEffect(() => {
    if (phase.kind === 'resolved' && !drawerBusy) noteTopUpEnded(phase.key);
  }, [phase, drawerBusy]);
  // The last answer about a payment page that is not confirmed came from Check again, not from a send.
  const [looked, setLooked] = useState(false);
  // When the request was sent again and that answer was lost too, so the person sees that the press did something. Only an
  // answer that names its request went out: core's refusal to send names none, and nothing is said about a send then.
  const [again, setAgain] = useState<number | null>(null);
  // After an unknown answer the default action only reads; the confirmed resend is separate (below).
  const go = async () => {
    if (unknown || held) {
      setLooked(true);
      return finish(await topup.checkAgain());
    }
    if (banned || !chosen || !amount || !fits) return;
    // What was found about an earlier payment is over: it says nothing about this one.
    setLooked(false);
    setAgain(null);
    const undo = home.onSend?.();
    const r = await topup.submit(chosen.key, amount);
    if (!askedFor(r)) undo?.();
    finish(r);
  };

  // The payment page is next: the form gives way to the receipt of what was asked for.
  const leaving = phase.kind === 'redirect';
  // An answer the form does not draw itself: shown wherever the body ends up, so a failing availability read never hides it.
  const done: ReactNode = phase.kind === 'resolved' ? <OutcomeBanner kind="stale" title={t('top.resolvedTitle')} body={t('top.resolved')} /> : null;

  // What the body is, decided once so the footer knows whether the pending banner is on screen.
  const noMethods = readFailed || methods.length === 0;
  const shape = leaving ? 'leaving' : drawerBusy ? 'loading' : done && noMethods ? 'done' : noMethods && (held || unknown) ? 'held' : readFailed ? 'readFailed' : methods.length === 0 ? 'none' : 'form';
  // A payment that is not confirmed keeps its banner while the form under it is still loading, so the banner's
  // actions are in one place from the first render on and never move under a press.
  const pendingShown = shape === 'held' || ((shape === 'form' || shape === 'loading') && unknown) || (shape === 'loading' && !!held);

  // Both actions ask first. A suspended account cannot resend, and an in-flight request cannot be forgotten.
  const canResend = (unknown || !!held) && !banned;
  const canForget = !!held && !!topup.forget;
  const { open: forgetAsk, setOpen: setForgetAsk, shown: forgetting } = useQuestion(
    'forgetFunds', shown && canForget && !topup.running && !held?.sending, () => held?.key,
  );
  const resendControl = canResend && (
    <Resend
      overlayId="billing-resend-funds"
      chargeOf={(sh) => ({ topUpAmount: sh?.amount ?? null })}
      busy={topup.running || topup.loading || held?.sending === true}
      prepare={(): TopUpShown | null => (topup.pending ? { key: topup.pending.key, method: topup.pending.method, amount: topup.pending.amount } : null)}
      // Only the held request whose amount the dialog stated is sent.
      onSend={(shown) => {
        const at = Date.now();
        setLooked(false);
        setAgain(null);
        // Sent again from here, it pays for what this checkout buys, whatever it was first meant for.
        const undo = home.onSend?.();
        void topup.resend(shown && shown.amount === (held?.amount ?? null) ? shown : null).then((r) => {
          if (!askedFor(r)) undo?.();
          if (!r.ok && 'info' in r && r.info?.outcome === 'pending' && r.info.route) setAgain(at);
          finish(r);
        });
      }}
    />
  );
  // The shared bar of an answer that did not arrive; Stop tracking is in its menu and asks in this page's own words. Under
  // it: that only this tab remembers the payment (the browser would not save it), and that it is still being sent (so it
  // can't be stopped). It never says that sending again can't charge twice: that opens a payment page, and one pays there.
  const pendingBanner = (found: ReactNode, info?: ErrorInfo): ReactNode => (
    <>
      <LostAnswer
        sent={asked ? f('sent', { amount: usd(asked.amount) }) : undefined}
        found={topup.running ? null : found}
        error={info}
        attempt={held?.key}
        {...(canForget && !topup.running && !held?.sending ? { onStop: () => setForgetAsk(true), stopWarned: true } : {})}
      />
      {held?.persisted === false && <RowNote>{t('top.notSaved')}</RowNote>}
      {held?.sending === true && <RowNote>{t('top.forgetSending')}</RowNote>}
    </>
  );

  const methodName = (k: TopUpMethod['key']): string => (k === 'card' ? t('top.card') : t('top.crypto'));
  const payPage = (k: TopUpMethod['key']): string => f(k === 'crypto' ? 'cryptoPage' : 'cardPage');
  const afterText = (add: number | null): string => (add === null ? usd('') : walletCents !== null ? cents(walletCents + add) : t('top.unknownAmount'));
  const afterLabel = (k: TopUpMethod['key']): string => t(k === 'crypto' ? 'top.sumAfterEst' : 'top.sumAfter');

  // What a request asked for, read-only: the hand-off to the payment page, or a payment page that is not confirmed.
  // The hand-off's balance after is the wallet at the press plus the amount, and stays that: the wallet as read now may
  // already hold the payment. A wallet that was not read at the press projects nothing.
  const sentAfter = (sent: Sent): number | null => {
    const add = centsFromUsd(sent.amount);
    return sent.before !== null && add !== null ? sent.before + add : null;
  };
  const sentTitle = (sent: Sent): string => t(sent.method === 'card' ? 'top.leaveTitleCard' : 'top.leaveTitleCrypto', { amount: usd(sent.amount) });
  const receipt = (sent: Sent, after = sentAfter(sent)): ReactNode => (
    <Stack gap={3}>
      <CutFrame className={styles.plateFrame} innerClassName={styles.receipt}>
        <ReceiptHead icon="external" label={t('top.leaveStatus')} value={sentTitle(sent)}>
          {f(sent.method === 'crypto' ? 'openingCrypto' : 'openingCard')}
        </ReceiptHead>
      </CutFrame>
      {after !== null ? <Ledger label={t('top.title')} rows={[]} total={{ label: afterLabel(sent.method), amount: cents(after) }} /> : null}
      <RowNote>{f(sent.method === 'crypto' ? 'coinTime' : 'continueCard')} {t('top.leaveFallback')}</RowNote>
    </Stack>
  );
  // Not confirmed: the bar above says the state, so this is no second card, only what was asked for and what not to do.
  const heldLines = (sent: Sent): ReactNode => (
    <Stack gap={1}>
      <strong>{sentTitle(sent)}</strong>
      <RowNote>{t('top.heldNote')}</RowNote>
    </Stack>
  );

  // One banner at the top (the answer of a send), then what the shape shows, then the one Why in every shape.
  let notice: ReactNode = done;
  let main: ReactNode = null;
  let closing: ReactNode = null;
  // What the last attempt said, when it said something (a framed page gets its way out).
  const errorWords: ReactNode =
    phase.kind !== 'error' ? null : phase.word.k === 'top.framed' ? (
      <>
        {say(t, phase.word)} <Link href={window.location.href}>{t('top.framedOpen')}</Link>
      </>
    ) : phase.word.k === 'top.handoff' ? (
      // The standalone Hub's refused resend: where payments are made, and this place in the served Hub.
      <>
        {say(t, phase.word)}
        {handoff ? (
          <>
            {' '}
            <Link href={handoff}>{t('co.standaloneOpen')}</Link>
          </>
        ) : null}
      </>
    ) : (
      say(t, phase.word)
    );
  // What the last answer said, when it said more than "unknown"; after a check that found nothing, that; after a second
  // send without an answer, when that was.
  const foundWords = unknown && phase.word.k !== 'top.unknown' ? errorWords : looked ? f('notFound') : again !== null ? f('sentAgain', { time: formatTime(again) }) : null;
  const pendingNotice = pendingBanner(foundWords, unknown ? phase.info : undefined);
  if (shape === 'leaving') {
    notice = null;
    main = phase.kind === 'redirect' && phase.sent ? receipt(phase.sent) : <OutcomeBanner kind="done" title={t('top.ledeLeaving')} body={t('top.leaveFallback')} />;
  } else if (shape === 'loading') {
    notice = pendingShown ? pendingNotice : null;
    main = <Skeleton variant="rows" rows={4} />;
  } else if (shape === 'held') {
    // Core reads and resends a held top-up from its own record, so neither needs a method list: never hide them behind one.
    notice = pendingNotice;
    main = asked ? heldLines(asked) : null;
  } else if (shape === 'readFailed') main = <ErrorState size="sm" title={t('top.availErr')} onRetry={recheck} />;
  else if (shape === 'none')
    main = (
      <EmptyState
        size="sm"
        icon="wallet"
        title={t('top.none')}
        action={
          <Button size="sm" icon="reload" busy={topup.loading} onPress={recheck}>
            {t('top.noneRetry')}
          </Button>
        }
      />
    );
  else if (shape === 'form' && unknown) {
    // Not confirmed: what was asked for, read-only, under the banner that holds its actions. No field invites a second payment.
    notice = pendingNotice;
    main = asked ? heldLines(asked) : null;
  } else if (shape === 'form' && chosen) {
    const terms = legalUrl('terms');
    const privacy = legalUrl('privacy');
    const bounds = boundsText(chosen);
    const crypto = chosen.key === 'crypto';
    if (phase.kind === 'error' && !rangeRefused) notice = <OutcomeBanner kind="failed" error={phase.info} body={errorWords} />;
    // Nothing is sent while a request is out or the account is suspended: the fields say so by their look.
    const locked = topup.running || banned;
    // From a checkout that is short, the first pick fills exactly what is missing (raised to the method's minimum).
    const range = commerceRules.topUpCents(chosen);
    const lead = need !== null && need > 0 && range.min <= range.max && need <= range.max ? Math.max(need, range.min) : null;
    const picks: AmountPick[] = [
      ...(lead !== null ? [{ value: amountText(lead), label: t(lead === need ? 'top.pickNeeded' : 'top.pickMinimum', { amount: cents(lead) }), wide: true }] : []),
      ...amounts.filter((n) => n * 100 !== lead).map((n) => ({ value: String(n), label: `$${n}` })),
    ];
    const add = amount && fits ? centsFromUsd(amount) : null;
    const needRow: LedgerRow[] =
      need !== null && need > 0
        ? [
            {
              id: 'need',
              label: home.subject ? t('top.neededFor', { name: home.subject }) : t('top.needed'),
              amount: cents(need),
              ...(add === null
                ? {}
                : add >= need
                  ? // A crypto payment settles after fees, so it is never said to cover the purchase: it should.
                    { note: crypto ? (home.subject ? t('top.sumCoversEst', { name: home.subject }) : t('top.sumCoversEstPlain')) : home.subject ? t('top.sumCovers', { name: home.subject }) : t('top.sumCoversPlain') }
                  : {
                      tone: 'warn' as const,
                      note: home.subject ? t('top.sumShort', { amount: cents(need - add), name: home.subject }) : t('top.sumShortPlain', { amount: cents(need - add) }),
                    }),
            },
          ]
        : [];
    // The summary follows the amount as it is typed. A balance that is not read is a dash with its sentence, never an amount.
    const summary: LedgerRow[] = [
      add === null ? { id: 'add', label: t('top.sumAdd'), amount: usd(''), tone: 'muted' } : { id: 'add', label: t('top.sumAdd'), amount: cents(add), ...(crypto ? { note: t('top.sumCryptoNote') } : {}) },
      balance.isPending
        ? { id: 'balance', label: t('top.sumNow'), amount: t('mkt.balanceLoading'), tone: 'muted' }
        : walletCents === null
          ? { id: 'balance', label: t('top.sumNow'), amount: t('top.unknownAmount'), note: t('mkt.balanceUnavailable'), tone: 'muted' }
          : { id: 'balance', label: t('top.sumNow'), amount: cents(walletCents) },
      ...needRow,
    ];
    const total = { label: afterLabel(chosen.key), amount: afterText(add) };
    // On the web the amount stands in its field right above: it is not said again, except with what a coin's network takes off.
    const ledger = <Ledger label={t('wallet')} rows={browser && !crypto ? summary.filter((r) => r.id !== 'add') : summary} totalInSummary total={total} />;
    const credit = walletCents !== null && balance.data ? balance.data : null;
    const hasReferral = (centsFromUsd(credit?.referral ?? null) ?? 0) > 0;
    const hasOwed = (centsFromUsd(credit?.owed ?? null) ?? 0) > 0;
    const methodFacts: Fact[] = [
      { label: t('top.methodOne'), value: methodName(chosen.key) },
      { label: t('top.methodHow'), value: t(crypto ? 'top.cryptoFact' : 'top.cardFact'), wide: true },
    ];
    main = (
      <>
        {!home.subtitleShown && <p className={s.hint}>{t('top.lede')}</p>}
        {browser ? (
          <PayWays t={t} methods={methods} value={chosen.key} onChange={touch(setMethod)} locked={locked} />
        ) : methods.length === 1 ? (
          <Facts layout="spec" label={t('top.method')} items={methodFacts} />
        ) : (
          <RadioGroup
            variant="cards"
            columns={2}
            label={t('top.method')}
            value={chosen.key}
            options={methods.map((m) => ({ value: m.key, label: methodName(m.key), description: t(m.key === 'crypto' ? 'top.cryptoFact' : 'top.cardFact') }))}
            onChange={touch(setMethod)}
            isDisabled={locked}
          />
        )}
        <div className={styles.amount}>
          <AmountField
            label={t('top.amount')}
            value={entry}
            onChange={touch((v: string) => {
              amountTouched.current = true;
              setTyped(true);
              setEntry(v);
            })}
            onPick={touch((v: string) => {
              amountTouched.current = true;
              setTyped(false);
              setEntry(v);
            })}
            sign="$"
            code="USD"
            picks={picks}
            picksLabel={t('top.picks')}
            description={t('top.bounds', bounds)}
            errorMessage={refusedWords ?? (entry.trim() !== '' && !fits ? t('top.rangeError', bounds) : undefined)}
            isDisabled={locked}
          />
        </div>
        {browser ? (
          <div className={styles.summary}>
            <CutFrame className={styles.plateFrame} innerClassName={styles.sheet} data-long={total.amount.length > 9 || undefined}>
              {ledger}
              <div className={styles.total} aria-hidden="true">
                <bdi>{total.label}</bdi>
                <bdi className={styles.amountAfter} dir="ltr">{total.amount}</bdi>
              </div>
            </CutFrame>
            {credit && (hasReferral || hasOwed) && (
              <div className={styles.credit}>
                {hasReferral && <RowNote>{t('referralLine', { amount: usd(credit.referral) })}</RowNote>}
                {hasOwed && <RowNote>{t('owedLine', { amount: usd(credit.owed) })}</RowNote>}
              </div>
            )}
          </div>
        ) : (
          <Stack gap={2}>
            <ReceiptHead tone="purchase" icon="wallet" label={t('top.methodOne')} value={methodName(chosen.key)}
              meta={{ label: total.label, value: total.amount, inLedger: true }} />
            {ledger}
          </Stack>
        )}
      </>
    );
    // Directly above the buttons: when the wallet gets the money, then the terms (where the payment is made is the
    // sheet's subtitle, the coin and its network the way's own line).
    const legal = (
      <p className={s.legal}>
        {browser && methods.length > 1 ? null : <>{crypto ? f('coinTime') : f('continueCard')} </>}{t('top.legalLead')} {terms ? <Link href={terms}>{t('market.legalTerms')}</Link> : t('market.legalTerms')} {t('top.legalAnd')}{' '}
        {privacy ? <Link href={privacy}>{t('market.legalPrivacy')}</Link> : t('market.legalPrivacy')}
        {t('top.legalEnd')}
      </p>
    );
    closing = browser ? legal : <PanelNote icon="lock">{legal}</PanelNote>;
  }
  const body = (
    <Stack gap={3}>
      {/* Never beside a payment that is not confirmed or held: its "nothing was sent" would contradict that banner. */}
      {webHub && !unknown && !held ? <MoneyHandoff to="/billing?sheet=funds" /> : null}
      {handoff !== null && (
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
      )}
      {notice}
      {main}
      {!pendingShown && held?.sending === true && <RowNote>{t('top.forgetSending')}</RowNote>}
      <Why question={t('top.why.q')} faq={{ item: pageFaq(t).byId.addFunds, label: t('top.more') }}>
        {t('top.why.a')}
      </Why>
      {closing}
    </Stack>
  );

  // A fresh payment starts only from a clean read; a held one keeps its own Check again.
  const ready = !banned && !!chosen && fits && !readFailed && !leaving && !rangeRefused;
  const fresh = !unknown && !held;
  // It asks for what stood there when the press began, never for an amount or a wallet that moved under it.
  const payment = useQuotePress(
    JSON.stringify([chosen?.key, fits, need, walletCents, home.subject]),
    amount ? centsFromUsd(amount) ?? undefined : undefined,
    !fresh || !ready || topup.loading || topup.running,
    () => true,
    () => void go(),
  );
  // Put away and opened again (a checkout keeps this form): it begins without the line of the last time.
  if (home.open === false && payment.change) payment.forget();
  // The form is on screen and can send: only then is there a Continue. Where adding funds is not offered (switched
  // off, options not read) or an answer stands alone, the body's own action is the way on: no dead button under it.
  const formShown = shape === 'form' || shape === 'loading';
  // An amount outside the range leaves Continue in place and says why, beside the field's own error.
  const whyNot = shape === 'form' && fresh && !banned && chosen && !topup.running ? (refusedWords ?? (!fits ? t('top.rangeError', boundsText(chosen)) : undefined)) : undefined;
  // "Cancel" beside a payment that may be under way would read as cancelling it.
  const leaveLabel = !fresh || leaving || shape === 'none' || shape === 'readFailed' || shape === 'done' ? (home.closeLabel ?? cancelLabel) : cancelLabel;
  const footer = (
    <>
      <ConfirmDialog
        sign="wallet"
        overlayId="billing-funds-forget"
        isOpen={forgetAsk && canForget && forgetting?.v === held?.key && !topup.running && !held?.sending}
        onOpenChange={setForgetAsk}
        title={t('top.forgetTitle')}
        body={t('top.forgetBody')}
        confirmIcon="x"
        confirmLabel={t('top.forgetConfirm')}
        tone="danger"
        onConfirm={() => {
          // Only after this confirm: core drops its held record and sends nothing; the form starts again.
          // Refused (still being sent, or another drawer holds a different key): not forgotten, the drawer stays as it is.
          const key = held?.key;
          if (key && forgetting?.v === key && topup.forget?.()) {
            setPhase({ kind: 'form' });
            // The page band follows core's record: this confirmed Forget is its own Dismiss, not "answered elsewhere".
            noteTopUpEnded(key);
          }
          setForgetAsk(false);
        }}
      />
      <Button variant="secondary" chip={false} isDisabled={topup.running} onPress={onCancel}>
        {leaveLabel}
      </Button>
      {resendControl}
      {/* The payment page is next: the footer's way on is its link, for the case that it did not open by itself. An
          address that holds an id is never put in the page (`secret`): the same button opens it. */}
      {leaving && fresh && phase.kind === 'redirect' && (
        <LinkButton variant="primary" href={phase.url} secret>
          {t('top.open')}
        </LinkButton>
      )}
      {/* On the standalone Hub no fresh payment starts here (the band in the body links to the served Hub): only a
          payment that is not confirmed keeps this button, as its read-only Check again. */}
      {((handoff === null && !webHub && formShown) || !fresh) && (
        <Button
          variant="primary"
          iconEnd={fresh ? 'external' : undefined}
          busy={topup.running}
          isDisabled={topup.loading || !(ready || !fresh) || (!fresh && held?.sending === true)}
          {...(whyNot ? { disabledReason: whyNot } : {})}
          {...(fresh ? payment.button : { onPress: () => void go() })}
        >
          {!fresh ? t('buy.checkAgain') : t('top.go')}
        </Button>
      )}
    </>
  );
  const stage = leaving ? 'leaving' : !fresh ? 'held' : topup.running ? 'sending' : 'form';
  // A typed amount that has not been sent is lost on close; a held top-up is not (it comes back on reopen).
  // The bar of an unconfirmed payment says itself that Check again only looks; its three buttons need the foot's width.
  const safe = stage === 'leaving' ? f('safeLeaving') : stage === 'held' ? undefined : formShown && handoff === null && !webHub ? f('safeForm') : undefined;
  const changed = shape !== 'form' || !fresh || !payment.change ? null
    : payment.change === 'terms' ? f('paymentChanged') : f('amountChanged', { from: cents(payment.change.from), to: cents(payment.change.to) });
  // The amount the form starts with for a shortfall (the effect above), for a button that names it before the form opens.
  const adds = (missing: number): number | null => {
    if (held || banned || readFailed || topup.avail.state === 'loading' || !chosen) return null;
    const range = commerceRules.topUpCents(chosen);
    return range.min > range.max ? null : Math.min(Math.max(missing, range.min), range.max);
  };
  const begin = (cents: number): void => {
    amountTouched.current = false;
    setEntry(amountText(cents));
    setTyped(false);
    setPhase((p) => (p.kind === 'error' && !p.unknown ? { kind: 'form' } : p));
  };
  return { stage, body, footer, changed, safe, adds, by: chosen?.key ?? null, begin, dirty: phase.kind === 'form' && typed && entry.trim() !== '' && !held, busy: topup.running };
}
