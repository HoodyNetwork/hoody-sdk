// Extend rental (?extend=<the rental's whole id>, over Wallet & usage; `from`: where it closes to): adds days to one of
// the account's own bare-metal rentals, active or on hold (POST /rentals/{id}/extend). The lengths and prices are the
// rental's own price list (the list price, never a first-payment discount); the wallet check and Add funds are the
// checkout's. The confirm is bound to what it shows: the end date and the price are read again just before the send,
// and a rental that moved in between is shown again, never sent. The send names that end and that price, so the API can
// never extend twice or charge more. A send whose answer is lost "may have gone through": the dialog holds it, with
// Check again (a read of the rental only) and Stop tracking. The terminal and the standalone Hub send no payment: they
// show where to finish it.
import { type FormTile, FormTiles } from './FormTiles';
import { hostEnv, isFramed, isStandalone, sendProved, servedHubUrl } from '@core';
import {
  Button,
  Dialog,
  EmptyState,
  ErrorState,
  FormSection,
  InfoTip,
  Ledger,
  type LedgerRow,
  LinkButton,
  Row,
  RowNote,
  Skeleton,
  Stack,
  followPageLink,
  formatDate,
  showToast,
  useGateArm,
  useGo,
  usePageLink,
  usePathname,
  useSearch,
  useStrings,
  type OutcomeLike,
  type PageLink,
} from '@kit';
import { LostAnswer } from '@kit/states/LostAnswer';
import { useEffect, useRef, useState } from 'react';
import { links as supportLinks } from '../../support/links';
import { useBalance, useKindsRead, walletChanged } from '../data';
import { type ExtendBlock, type ExtendChoice, type ExtendRefusal, type ExtendRental, type ExtendSent, blockOf, choicesOf, endMoved, refusalOf, rereadsAfter, saidHolds, sentChoice, sentOf, shortBy } from '../extend-logic';
import { extendHolds, serverRowsChanged, useExtendRental, useExtendRentals } from '../extend.data';
import { links, returnPath } from '../links';
import { cents, spendOf } from '../logic';
import pageStrings from '../strings.en.json';
import { Band, Money } from './Bits';
import extendStrings from './ExtendDialog.strings.en.json';
import type { ShowReceipt } from './Receipt';
import { HoldDismiss } from './HoldDismiss';
import { useCannotBuy, useMayBuy } from './MayBuy';
import { MoneyHandoff, moneyInWebHub } from './moneyHandoff';

const strings = { ...pageStrings, ...extendStrings };
type TT = ReturnType<typeof useStrings<typeof strings>>;

/** Mounts the dialog when the address asks for one (?extend=<the rental's whole id>). */
export function ExtendDialog({ banned, onReceipt }: { banned: boolean; onReceipt?: ShowReceipt }) {
  const t = useStrings(strings);
  const q = useSearch();
  const go = useGo();
  const id = q.extend;
  if (!id) return null;
  const close = () => go(returnPath(q.from) ?? links.view('wallet'), { replace: true, gone: true });
  return <Extend key={id} onReceipt={onReceipt} t={t} id={id} banned={banned} onClose={close} />;
}

/** What the confirm is bound to: the rental's end and its price list as shown. */
// A pick that is never offered: nothing is checked, and the confirm waits for the person to pick.
const NO_PICK = 0;
// The hold tokens of the sends this page made (this tab, since it loaded). A dialog that opened behind a held send offers
// to send it again only when it is one of these: another tab's send, or one from before a reload, asks for a pick.
const ownHolds = new Set<string>();
const shownOf = (r: ExtendRental | null): string => (r ? `${r.status}|${r.rentalEnd}|${(r.tiers ?? []).map((x) => `${x.days}:${x.cents}`).join(',')}` : '');
const day = (ms: number): string => formatDate(new Date(ms));
/** A key the strings hook takes as it is (the plural forms are reached through their base key, ext.days). */
type Word = Exclude<keyof typeof extendStrings, 'ext.days_one' | 'ext.days_other'>;
const BLOCK_TITLE: Record<ExtendBlock, Word> = {
  free: 'ext.freeTitle',
  slice: 'ext.sliceTitle',
  ended: 'ext.endedTitle',
  noPrice: 'ext.noPriceTitle',
  noLength: 'ext.noLengthTitle',
};
const BLOCK_WORD: Record<ExtendBlock, Word> = {
  free: 'ext.free',
  slice: 'ext.slice',
  ended: 'ext.ended',
  noPrice: 'ext.noPrice',
  noLength: 'ext.noLength',
};

const REFUSAL_WORD: Record<ExtendRefusal, Word> = {
  short: 'ext.refused.short',
  priceChanged: 'ext.refused.priceChanged',
  alreadyExtended: 'ext.refused.alreadyExtended',
  serverGone: 'ext.refused.serverGone',
  lengthGone: 'ext.refused.lengthGone',
  noPrice: 'ext.refused.noPrice',
  notFound: 'ext.refused.notFound',
  other: 'ext.refused.other',
};


function Extend({ t, id, banned, onClose, onReceipt }: { onReceipt?: ShowReceipt; t: TT; id: string; banned: boolean; onClose: () => void }) {
  const go = useGo();
  const pathname = usePathname();
  const search = useSearch();
  const support = usePageLink('support');
  // A session that may not extend, or a framed page, is refused unsent by core: say so before any press.
  const mayExtend = useMayBuy().extend && !isFramed();
  const cannot = useCannotBuy('extend');
  const rentals = useExtendRentals();
  const balance = useBalance();
  const servers = useKindsRead();
  const change = useExtendRental();
  // The rental by its whole id only, in the account's own list: a later read never retargets the dialog.
  const rental = rentals.data?.find((r) => r.id === id) ?? null;
  // The lengths are judged against the clock at every render, never a remembered one: a length whose new end has
  // passed is not offered (and send() checks again just before it sends).
  const now = Date.now();
  // A length the API said is no longer offered stays out of the list for this visit, whatever the clock here says.
  const [refusedDays, setRefusedDays] = useState<readonly number[]>([]);
  const choices = rental ? choicesOf(rental, now).filter((c) => !refusedDays.includes(c.days)) : [];
  // Nothing left to pick (the API refused every length offered) reads as no length offered, said as such, with the way
  // to Support.
  const ownBlock = rental ? blockOf(rental, now) : null;
  const block = rental ? (ownBlock ?? (choices.length === 0 ? 'noLength' : null)) : null;
  const allRefused = !ownBlock && block === 'noLength';
  // What the person is looking at: a send compares a fresh read with it.
  const [seen, setSeen] = useState<string | null>(null);
  useEffect(() => {
    if (seen === null && rental) setSeen(shownOf(rental));
  }, [seen, rental]);
  // Another end or price in the place of the one shown takes no press for a moment: the second half of a double-click was meant for
  // the one before. While the rental is not there, the last one still counts as the one before.
  const drawn = useRef('');
  if (rental) drawn.current = shownOf(rental).replaceAll(' ', '_');
  const armed = useGateArm(drawn.current, { arrivals: false });
  const [pick, setPick] = useState<number | null>(() => {
    // Back from Add funds: the length that was picked (only if it is still offered, checked below).
    const d = Number(search.days);
    return Number.isSafeInteger(d) && d > 0 ? d : null;
  });
  // The length the address asked for is taken once: the address drops it, so a reload or a later handoff never checks it
  // again (after a send, what is checked is the dialog's to decide).
  useEffect(() => {
    if (search.days === undefined) return;
    go(`${pathname}?${new URLSearchParams(Object.entries(search).filter(([k]) => k !== 'days')).toString()}`, { replace: true });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [outcome, setOutcome] = useState<OutcomeLike | null>(null);
  // The send this dialog waits on: this visit's (kept when its answer was lost), or the one a hold core kept names.
  const [sent, setSent] = useState<ExtendSent | null>(null);
  // The last send this dialog knows of that is not known to have failed (this visit's, or the one a hold names), with its
  // hold token. Kept until a success is said: any later read that shows the end moved past the end it carried finishes
  // as done, so a moved end never re-arms the confirm.
  const watch = useRef<(ExtendSent & { hold: string | null }) | null>(null);
  // Sends this dialog stopped showing when a hold from another end took over (another tab's send), kept until a read
  // shows the rental ending past the end each carried: that one went through, and is said.
  const older = useRef<Array<ExtendSent & { hold: string | null }>>([]);
  const holds = extendHolds(id);
  const heldSent = holds.length > 0 ? sentOf(holds[0]!.vars) : null;
  const heldToken = holds[0]?.hold ?? null;
  useEffect(() => {
    const old = watch.current;
    if (heldSent && old && old.expected !== heldSent.expected) {
      // A hold from another end (another tab's send): the line about the old send no longer matches what is shown, and
      // when the rental now ends later than the old send found it, that send went through (said once, here).
      setNotYet(null);
      if (rental && endMoved(old, rental)) say(rental.name, rental.endMs, null, old.hold);
      else older.current.push(old);
    }
    if (heldSent) watch.current = { ...heldSent, hold: heldToken };
    if (heldSent && (sent?.expected !== heldSent.expected || sent?.days !== heldSent.days || sent?.max !== heldSent.max)) setSent(heldSent);
  }, [heldToken, heldSent?.expected, heldSent?.days, heldSent?.max]); // eslint-disable-line react-hooks/exhaustive-deps
  // A freed hold is being checked against a fresh read: nothing is sent until it is settled.
  const settling = useRef(false);
  const [checking, setChecking] = useState(false);
  // The read after a freed hold showed the end unchanged: said beside the lengths (the send is not known to have failed).
  // retry: the length checked is that send's own, at the same end (a next send can't be charged twice); gone: that length
  // is no longer offered; choose: nothing is checked, a next send is a new purchase; extended: this dialog's own send
  // went through (said), so nothing is checked and no retry is offered.
  const [notYet, setNotYet] = useState<{ server: string; date: string; kind: 'retry' | 'gone' | 'choose' | 'extended'; days: number } | null>(null);
  // Whether the person saw the dialog's own pick: a draw of the rental with no held send (a length checked, or nothing).
  // A dialog that opened behind a held send (or took one in before its first such draw) never did: the month default it
  // sets there, and the length the address asked for, are not what a freed hold leaves checked.
  const pickSeen = useRef(false);
  // The length the address asked for (null when it named none), kept after the address drops it.
  const addressDays = useRef(pick);
  // A send this dialog watched was said to have gone through: a later freed hold offers no retry.
  const saidHere = useRef(false);
  const saidEnds = useRef(new Set<number>());
  const held = holds.length > 0;
  // Refused for this visit: the server is no longer part of the rental (the API says so; a reread shows nothing new).
  const [gone, setGone] = useState(false);
  // The press itself holds the send (a ref, before any await): two presses in one tick send once.
  const sending = useRef(false);
  const [busy, setBusy] = useState(false);
  // The request itself is out. Before that, while the press still reads, leaving cancels: nothing is sent.
  const [out, setOut] = useState(false);
  // A hold core keeps wins over an older outcome of this visit: the send may still have gone through.
  const shown: OutcomeLike | null = held ? { kind: 'pending', message: t('ext.unknown') } : outcome;
  const waiting = shown?.kind === 'pending';
  // While a send waits, the dialog shows that send (its length, price and end), never the default length.
  const waitingChoice = waiting && sent && rental ? sentChoice(sent, rental) : null;
  // The length it opens on is set once, on the first read with lengths: the one picked before (back from Add funds), else
  // a month where the price list offers one, else none. Never again: a length that leaves the list later (the clock moved,
  // a fresh read, another tab's send) leaves nothing picked, and the confirm waits for the person. Never a length the
  // person did not choose, beyond the month on opening.
  if (pick === null && choices.length > 0) setPick(choices.some((c) => c.days === 30) ? 30 : NO_PICK);
  const picked: ExtendChoice | null = waitingChoice ?? choices.find((c) => c.days === pick) ?? null;
  useEffect(() => {
    if (!held && !waiting && !sent && rental && pick !== null) pickSeen.current = true;
  });
  // The held send's own option (its length, price and end) stands in for the same length: one end per length.
  // A retry line whose length is no longer offered here (the clock took it, or the API refused it) says so instead.
  const notYetKind = notYet?.kind === 'retry' && !choices.some((c) => c.days === notYet.days) ? 'gone' : notYet?.kind;
  const offered = waitingChoice ? [...choices.filter((c) => c.days !== waitingChoice.days), waitingChoice].sort((a, b) => a.days - b.days) : choices;
  const spend = spendOf(balance.data);
  // The wallet is checked against the ceiling: the charge is that price or lower, never higher.
  const short = picked ? shortBy(picked.cents, balance.isError ? null : spend.spendableCents) : 0;
  const mounted = useRef(true);
  useEffect(() => {
    // Set in the setup too: StrictMode runs a cleanup and a setup again on the same mount.
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  // The terminal and the standalone Hub send no payment: where to finish it, instead of a confirm.
  // Only the dialog's own pick goes along, never a held send's length it shows meanwhile.
  const own = waitingChoice ? null : picked;
  const here = `${pathname}?${new URLSearchParams({ ...search, ...(own ? { days: String(own.days) } : {}) }).toString()}`;
  const standalone = isStandalone() ? servedHubUrl(here) : null;
  const webHub = standalone === null && moneyInWebHub();

  // It went through (a done answer, or a lost one a read proved): the money and server rows are read again, a toast
  // says the end the rental has now (and the charge when the answer says it), and the dialog closes.
  // Once per dialog (nothing is sent after it), and once per hold token across dialogs: a proof, Check again, Stop
  // tracking and another dialog can each arrive at the same read.
  const show = useRef(onReceipt).current;
  const finished = useRef(false);
  const [closing, setClosing] = useState(false);
  // The success toast, once per hold token; every dialog that sees the success still clears and closes.
  // An older send a read shows went through: said (once per token), and no longer kept. True when one was.
  const sayOlder = (fresh: ExtendRental): boolean => {
    const moved = older.current.filter((o) => endMoved(o, fresh));
    older.current = older.current.filter((o) => !moved.includes(o));
    for (const o of moved) say(fresh.name, fresh.endMs, null, o.hold);
    return moved.length > 0;
  };
  const say = (server: string, endMs: number, charged: number | null, hold: string | null) => {
    saidHere.current = true;
    // Once per token, and once per new end in this dialog: two sends from the same end apply at most once, so a second
    // proof of the same end is the same extension.
    if ((hold && saidHolds.has(hold)) || saidEnds.current.has(endMs)) return;
    if (hold) saidHolds.add(hold);
    saidEnds.current.add(endMs);
    const v = { server: server || '—', date: day(endMs) };
    if (charged !== null) show?.({ detail: t('ext.done', v), amount: cents(charged) });
    showToast({ tone: 'ok', title: charged === null ? t('ext.done', v) : t('ext.doneCharged', { ...v, amount: cents(charged) }) });
  };
  const finish = (server: string, endMs: number, charged: number | null, hold: string | null) => {
    if (finished.current) return;
    finished.current = true;
    watch.current = null;
    say(server, endMs, charged, hold);
    walletChanged(balance);
    serverRowsChanged();
    // Join an ongoing refresh from core. The wallet also has to follow a
    // change proved here by a later read, including on fixture accounts.
    void servers.refetch({ cancelRefetch: false });
    void rentals.refetch();
    // The unknown outcome is cleared first, so closing leaves no "may have gone through" behind.
    setOutcome(null);
    setSent(null);
    setNotYet(null);
    setClosing(true);
  };
  useEffect(() => {
    if (closing && outcome === null && mounted.current) onClose();
  }, [closing, outcome]); // eslint-disable-line react-hooks/exhaustive-deps
  // A lost answer that core's own read-back then proves applied: finished as a done answer would have been. A read
  // that fails proves nothing here (the freed hold is settled by settleFreed).
  const proved = (s: ExtendSent, hold: string) =>
    void rentals.refetch().then(
      (read) => {
        if (read.isError) return;
        const fresh = read.data?.find((r) => r.id === id) ?? null;
        if (fresh && endMoved(s, fresh)) finish(fresh.name, fresh.endMs, null, hold);
      },
      () => undefined,
    );

  // The read before a send, while it is out: a read that waits for the connection (paused offline) ends it at once as a
  // failed read, so nothing is sent or charged when the connection comes back, and the dialog is never left on
  // "Extending" (as in TermSwitchDialog).
  const readWaiting = useRef<(() => void) | null>(null);
  const paused = rentals.fetchStatus === 'paused';
  useEffect(() => {
    if (paused) readWaiting.current?.();
  }, [paused]);
  const send = async () => {
    if (sending.current || settling.current || finished.current || !rental || !picked || banned || held || waiting || block || gone || !mayExtend || !armed()) return;
    sending.current = true;
    setBusy(true);
    try {
      // Bound to what was shown: a read that fails sends nothing; a rental gone, ended or changed is shown again.
      const read = await new Promise<Awaited<ReturnType<typeof rentals.refetch>> | null>((done) => {
        readWaiting.current = () => done(null);
        if (paused) return done(null);
        rentals.refetch().then(done, () => done(null));
      });
      readWaiting.current = null;
      if (!read || read.isError) {
        setOutcome({ kind: 'not_sent', message: t('ext.readFailed') });
        return;
      }
      const fresh = read.data?.find((r) => r.id === id) ?? null;
      if (!fresh) {
        setOutcome({ kind: 'failed', message: t('ext.gone') });
        return;
      }
      // An earlier send of this dialog moved the end after all: it went through, and nothing is sent again.
      const w = watch.current;
      const o = older.current.find((x) => endMoved(x, fresh));
      if ((w && endMoved(w, fresh)) || o) {
        finish(fresh.name, fresh.endMs, null, w && endMoved(w, fresh) ? w.hold : o!.hold);
        return;
      }
      if (shownOf(fresh) !== seen) {
        setSeen(shownOf(fresh));
        setNotYet(null);
        setOutcome({ kind: 'not_sent', message: t('ext.changed') });
        return;
      }
      // The length must still end after now on the fresh read (the clock moves while the dialog is open).
      const length = choicesOf(fresh, Date.now()).find((c) => c.days === picked.days);
      if (!length) {
        // The picked length stays picked but is no longer offered: nothing is checked, the confirm waits for a pick.
        setOutcome({ kind: 'not_sent', message: t('ext.refused.lengthGone') });
        return;
      }
      // A success said while the read was out (a proof, another dialog) ends this press too, and so does leaving: a
      // dialog that has closed sends nothing.
      if (finished.current || !mounted.current) return;
      setOutcome(null);
      setNotYet(null);
      // What an earlier Check again found is over: it says nothing about this send.
      setLooked(false);
      const vars = { id, days: length.days, expected: fresh.rentalEnd, max: length.cents };
      setOut(true);
      const r = await change.run(vars);
      if (r.outcome === 'done') {
        const end = r.data?.rentalEnd ? Date.parse(r.data.rentalEnd) : length.newEndMs;
        finish(fresh.name, Number.isNaN(end) ? length.newEndMs : end, r.data?.chargedCents ?? null, null);
        return;
      }
      // Lost: it may have gone through. Nothing is resent; the dialog waits on this send.
      if (r.outcome === 'pending') {
        const s: ExtendSent = { expected: vars.expected, days: vars.days, max: vars.max };
        setSent(s);
        watch.current = { ...s, hold: r.hold ?? null };
        setOutcome({ kind: 'pending', message: t('ext.unknown') });
        if (r.hold) {
          const hold = r.hold;
          ownHolds.add(hold);
          void sendProved(hold).then((ok) => ok && proved(s, hold));
        }
        return;
      }
      // An earlier send of this rental is still unknown (its hold names what it sent): this one was not sent.
      if (r.code === 'READ_BACK_FIRST') {
        setOutcome({ kind: 'pending', message: t('ext.unknown') });
        return;
      }
      // Another extension of this rental is being sent right now (another tab): this press sent nothing.
      if (r.code === 'BUSY') {
        setOutcome({ kind: 'not_sent', code: 'BUSY', message: t('ext.busy') });
        return;
      }
      const why = refusalOf(r.code);
      setOutcome({ kind: r.outcome === 'not_sent' ? 'not_sent' : 'failed', ...(r.code ? { code: r.code } : {}), message: t(REFUSAL_WORD[why]) });
      if (why === 'short') walletChanged(balance);
      if (why === 'serverGone') setGone(true);
      if (why === 'lengthGone') setRefusedDays((x) => [...x, vars.days]);
      if (rereadsAfter(why)) {
        void servers.refetch();
        // The rental moved (another end, another price list): what it shows now is what a next press is bound to. The pick
        // stays: still offered, it stays checked; gone, nothing is.
        void rentals.refetch().then((x) => setSeen(shownOf(x.data?.find((y) => y.id === id) ?? null)));
      }
    } finally {
      sending.current = false;
      setOut(false);
      setBusy(false);
    }
  };

  // After a hold is freed (proved by a read, or by Stop tracking here or in another tab): it went through only when a
  // fresh read shows an end other than the one the send carried. Anything else claims nothing: the dialog shows the
  // rental as the read has it, and a next press is a new send.
  const settleFreed = async (): Promise<boolean> => {
    const s = sent;
    const w = watch.current;
    const hold = w?.hold ?? null;
    settling.current = true;
    setChecking(true);
    try {
      const read = await rentals.refetch().then(
        (r) => r,
        () => null,
      );
      // A newer hold came in while this read was out (another tab's send): the dialog shows that one, and this read
      // settles nothing of it. A send it shows went through is still said.
      if (extendHolds(id).length > 0 || watch.current !== w) {
        const seenNow = read && !read.isError ? (read.data?.find((r) => r.id === id) ?? null) : null;
        if (seenNow) {
          if (s && endMoved(s, seenNow)) say(seenNow.name, seenNow.endMs, null, hold);
          sayOlder(seenNow);
        }
        return false;
      }
      if (!read || read.isError) {
        // Unread, the send may still have gone through: it stays an unknown outcome (Check again reads it), and the
        // confirm stays locked.
        if (s) setOutcome({ kind: 'pending', message: t('ext.unknown') });
        return false;
      }
      const fresh = read.data?.find((r) => r.id === id) ?? null;
      const o = fresh ? older.current.find((x) => endMoved(x, fresh)) : undefined;
      if (fresh && ((s && endMoved(s, fresh)) || o)) {
        finish(fresh.name, fresh.endMs, null, s && endMoved(s, fresh) ? hold : o!.hold);
        return true;
      }
      setSeen(shownOf(fresh));
      setSent(null);
      walletChanged(balance);
      if (!fresh) {
        setOutcome({ kind: 'failed', message: t('ext.gone') });
        // A read with no row for it settles nothing for a closed dialog's warning.
        return mounted.current;
      }
      // The rental still ends where the send found it. A length stays checked only when it is that send's own and still
      // offered here, and only then does the line offer to send it again (the same end: the API applies at most one). It
      // is the person's own when it is the pick the dialog showed; a dialog that never showed one (it opened behind a held
      // send) counts only a send this page made, and only of the length the address asked for when it asked for one. After
      // this dialog's own send was said to have gone through, nothing is checked and no retry is offered. No outcome:
      // nothing failed.
      if (s) {
        const still = choicesOf(fresh, Date.now()).some((c) => c.days === s.days && !refusedDays.includes(c.days));
        const mine = pickSeen.current ? pick === s.days : hold !== null && ownHolds.has(hold) && (addressDays.current === null || addressDays.current === s.days);
        const kind = saidHere.current ? 'extended' : !still ? 'gone' : mine ? 'retry' : 'choose';
        setPick(kind === 'retry' ? s.days : NO_PICK);
        setNotYet({ server: fresh.name || '—', date: day(fresh.endMs), kind, days: s.days });
      }
      setOutcome(null);
      // A closed dialog's check (the "may have gone through" toast) has not settled the send: it may still land, so the
      // warning stays.
      return !s || mounted.current;
    } finally {
      settling.current = false;
      setChecking(false);
    }
  };

  // A hold freed while the dialog is open (core's read proved it, or another tab stopped tracking it): settled the same way.
  const wasHeld = useRef(held);
  useEffect(() => {
    if (wasHeld.current && !held) void settleFreed();
    wasHeld.current = held;
  }, [held]); // eslint-disable-line react-hooks/exhaustive-deps

  // Any read of the rental (a refetch, a focus, another page's) that shows the end moved off the watched send's end, with
  // no hold left to prove it: it went through.
  useEffect(() => {
    if (!rental) return;
    // While another send is held, an older send it shows went through is said, and the dialog stays on the held one.
    if (held) {
      sayOlder(rental);
      return;
    }
    // Not while a press is out: its own answer finishes it, with the amount charged.
    if (busy || settling.current) return;
    const w = watch.current;
    const o = older.current.find((x) => endMoved(x, rental));
    if ((w && endMoved(w, rental)) || o) finish(rental.name, rental.endMs, null, w && endMoved(w, rental) ? w.hold : o!.hold);
  }, [rental?.endMs, held, busy]); // eslint-disable-line react-hooks/exhaustive-deps

  // Check again reads the rental only; proved, the dialog says what the read shows.
  const [looked, setLooked] = useState(false);
  const checkAgain = async (): Promise<boolean> => {
    setLooked(false);
    const ok = await change.checkAgain(id);
    if (!ok) {
      setLooked(true);
      return false;
    }
    return settleFreed();
  };

  const addFunds = () => go(links.funds(here));
  const openSupport = (link: PageLink | null) => {
    if (!link) return;
    if (link.kind === 'hub') go(supportLinks.list);
    else followPageLink(link, go);
  };

  const facts = rental && !rental.free ? (
    <RowNote>
      {t(rental.endMs > now ? 'ext.endsOn' : 'ext.endedOn')}: <bdi>{day(rental.endMs)}</bdi>
    </RowNote>
  ) : null;

  // Locked while a send runs or its outcome is unknown (an outcome of this visit, or a hold core kept).
  const lock = busy || change.running || held || checking || closing || outcome?.kind === 'pending';
  // The balance is still being read: no confirm yet (the wallet check has nothing to judge).
  const balancePending = balance.isPending;
  const ledgerRows: LedgerRow[] = picked
    ? [
        { id: 'newEnd', label: t('ext.newEnd'), amount: day(picked.newEndMs) },
        {
          id: 'line',
          label: t('ext.chargeNow'),
          amount: (
            // The web's amounts share one end edge. In a terminal the line itself puts the amount at its end, and a row as
            // wide as the line would cut the label and the amount.
            <Row align="center" justify={hostEnv().browserPage === true ? 'end' : 'start'} gap={1}>
              {/* Before the amount, so every amount of the list ends on one edge. */}
              <InfoTip text={t('ext.priceRule')} subject={t('ext.chargeNow')} />
              <Money cents={picked.cents} />
            </Row>
          ),
        },
        ...(!balance.isError && spend.generalCents !== null
          ? [
              { id: 'wallet', label: t('ext.wallet'), amount: <Money cents={spend.generalCents} /> },
              ...(spend.referralCents > 0 ? [{ id: 'referral', label: t('ext.referral'), amount: <Money cents={spend.referralCents} /> }] : []),
              ...(short > 0
                ? [
                    {
                      id: 'short',
                      label: t('ext.shortBy'),
                      amount: <Money cents={short} />,
                      tone: 'warn' as const,
                      ...(banned || webHub || standalone !== null
                        ? {}
                        : {
                            note: (
                              <Button variant="secondary" size="sm" icon="plus" isDisabled={lock} onPress={addFunds}>
                                {t('ext.addFunds')}
                              </Button>
                            ),
                          }),
                    },
                  ]
                : []),
            ]
          : []),
      ]
    : [];
  const choiceOptions: FormTile<string>[] = offered.map((c) => ({
    value: String(c.days),
    name: t('ext.days', { count: c.days }),
    line: t('ext.choiceLine', { price: cents(c.cents), date: day(c.newEndMs) }),
  }));
  const body = rentals.isPending ? (
    <Skeleton variant="rows" rows={5} />
  ) : rentals.isError && !rental ? (
    <ErrorState size="sm" title={t('ext.loadErr')} error={rentals.error} onRetry={() => void rentals.refetch()} />
  ) : !rental || !mayExtend ? (
    <EmptyState
      size="sm"
      icon="calendar"
      title={rental && cannot ? cannot : t(rental ? 'ext.mayNot' : 'ext.gone')}
      {...(rental
        ? {}
        : {
            action: (
              <Button variant="secondary" size="sm" onPress={() => go(links.subscriptions, { replace: true })}>
                {t('ext.yourServers')}
              </Button>
            ),
          })}
    />
  ) : block && !held ? (
    <EmptyState
      size="sm"
      icon="calendar"
      title={allRefused ? t('ext.noneLeftTitle') : t(BLOCK_TITLE[block])}
      body={allRefused ? t('ext.noneLeft') : t(BLOCK_WORD[block])}
      {...(support && (block === 'noPrice' || block === 'noLength')
        ? {
            action: (
              <Button variant="secondary" size="sm" onPress={() => openSupport(support)}>
                {t('ext.openSupport')}
              </Button>
            ),
          }
        : {})}
    />
  ) : (
    <Stack gap={4}>
      {standalone !== null ? (
        <Band
          tone="info"
          dataAttr="handoff"
          actions={
            standalone ? (
              <LinkButton variant="primary" size="sm" href={standalone}>
                {t('co.standaloneOpen')}
              </LinkButton>
            ) : undefined
          }
        >
          {t('co.standalone')}
        </Band>
      ) : webHub ? (
        <MoneyHandoff />
      ) : null}
      {facts}
      {notYet && (
        <Band tone="info" dataAttr="not-yet" /* noDetails: a fact the read just showed (the end did not move), no error behind it */>
          {notYetKind === 'retry'
            ? t('ext.notYet', { server: notYet.server, date: notYet.date })
            : notYetKind === 'gone'
              ? t('ext.notYetPick', { server: notYet.server, date: notYet.date })
              : notYetKind === 'choose'
                ? t('ext.notYetChoose', { server: notYet.server, date: notYet.date })
                : t('ext.endsNow', { server: notYet.server, date: notYet.date })}
        </Band>
      )}
      {offered.length > 0 && (
        <FormTiles<string>
          label={t('ext.lengthLabel')}
          options={choiceOptions}
          value={picked ? String(picked.days) : undefined}
          onChange={(v) => {
            setPick(Number(v));
            setNotYet(null);
            if (shown?.kind !== 'pending') setOutcome(null);
          }}
          isDisabled={lock || banned}
        />
      )}
      {picked && (
        <FormSection label={t('ext.summary')} kind="summary">
          <Ledger label={t('ext.summary')} rows={ledgerRows} />
          {(balance.isError || (!balance.isPending && spend.generalCents === null)) && (
            <Band tone="warn" dataAttr="balance" /* noDetails: the balance is unknown (no amount), the extension's own check decides */>
              {t('ext.balanceUnknown')}
            </Band>
          )}
        </FormSection>
      )}
    </Stack>
  );

  const ready = !!rental && mayExtend && !block && pick !== null && !webHub && standalone === null;
  return (
    <Dialog
      sign="clock"
      overlayId="billing-extend-rental"
      isOpen
      centered
      size="lg"
      onOpenChange={(open) => !open && !busy && !change.running && onClose()}
      title={rental?.name ? t('ext.titleOf', { server: rental.name }) : t('ext.title')}
      why={rental?.status === 'hold' && mayExtend && (!block || held) ? t('ext.holdNote') : undefined}
      {...(ready
        ? {
            primaryLabel: busy || change.running ? t('ext.working') : t('ext.confirm'),
            onPrimary: () => void send(),
            primaryDisabled: banned || held || short > 0 || lock || balancePending || gone || !picked,
          }
        : {})}
      {...(ready && (banned || held || short > 0 || gone || !picked) ? { primaryDisabledReason: banned ? t('mkt.suspended') : held ? t('ext.whyHeld') : gone ? t('ext.refused.serverGone') : !picked ? t('ext.whyPick') : t('ext.whyShort') } : {})}
      // Cancel beside the button that charges; Close where nothing is left to cancel.
      cancelLabel={t(ready && shown?.kind !== 'pending' ? 'ext.cancel' : 'ext.close')}
      busy={busy || change.running}
      // Back waits for the answer of a request that is out: the dialog is where it is said.
      dirty={out || change.running}
      guardParams={['extend']}
      outcome={shown ?? undefined}
      onCheck={shown?.kind === 'pending' ? checkAgain : undefined}
      checking={checking}
      pendingAbove
    >
      {shown?.kind === 'pending' ? (
        <Stack gap={4}>
          <HoldDismiss
            t={t}
            find={() => Promise.resolve(extendHolds(id))}
            // Stop tracking frees the hold, then reads the rental: it never re-arms the confirm for a send that
            // went through (the read shows the moved end, and the dialog says so).
            // Settled only once the hold is really gone: a Stop tracking that failed keeps the send as it was.
            onDismiss={(h) =>
              void change.dismissHeld(h).then(
                (freed) => (freed || extendHolds(id).length === 0) && void settleFreed(),
                () => undefined,
              )
            }
          >
            {(ask) => (
              <LostAnswer
                sent={<span>{t('ext.unknown')}</span>}
                found={looked && !checking ? <span>{t('co.stillUnknown')}</span> : null}
                onStop={ask}
                stopWarned
              />
            )}
          </HoldDismiss>
          {body}
        </Stack>
      ) : body}
    </Dialog>
  );
}
