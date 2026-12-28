import { FreePlanAvailability, Stack, Link, ownerStep } from '@kit';
import { useFreePlanStatus } from '@core';
// Wallet overview and one list for plans, dedicated rentals and free servers. Keep the renewal action the
// row needs (Pay now / Start it again / Upgrade). Turning auto-renew off asks first; turning it on is one change.
// A change that may have gone through is said in a band with a read-back, never as a plain failure.
// Where this Hub sends no money route (the live terminal, moneyHandoff), auto-renew cannot be changed here: each row
// shows its setting as a word, no switch and no menu item, and the section hands the change to the web Hub.
import {
  Button,
  CellLines,
  CountryFlag,
  SR_ONLY,
  ConfirmDialog,
  DataTable,
  FaqLink,
  RowNote,
  StatusPill,
  Switch,
  createColumnHelper,
  textWidth,
  useContainerNarrow,
  useDataView,
  useNow,
  useGo,
  type RowActionEntry,
  type TextMetrics,
  type Tone,
  type ViewFilter,
} from '@kit';
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { type Held, useAutoRenew, useBalance, useKindsRead, usePlans, useSubs, useUsage } from '../data';
import { anyBusy, cents, day, displayHost, priceShort, spendOf, type SubRow } from '../logic';
import { useHoldDays, useMetalRenew } from '../renew.data';
import { type MetalRenew, renewRateLimited } from '../renew-logic';
import { attention, inventory, type RentalServer, type ServerRow } from '../inventory';
import type { Receipt } from './Receipt';
import { WalletBand } from './WalletRail';
import { links } from '../links';
import { pageFaq } from '../faq';
import { Band, Section, type T, say } from './Bits';
import { HoldDismiss } from './HoldDismiss';
import { MoneyHandoff, moneyInWebHub } from './moneyHandoff';
import { renewReasonKey } from './renewReason';
import { moneyActionInline } from './rowMoney';

const col = createColumnHelper<ServerRow>();
/** The columns the list's search reads (one array for every render). */
const SUBS_SEARCH = ['plan', 'server'];

/** A switch send's own read-back, and when it arrived (epoch ms). */
export interface RenewEdit {
  renew: MetalRenew;
  at: number;
}
/** The rentals with each switch read-back laid over the rental it names, only while it is newer than the rentals read
 *  shown (`readAt`, when that read landed): any read that lands after it, a Refresh included, is the API's newer word and
 *  replaces it, so an old read-back never outlives a fresher price. */
export function withRenewEdits(list: readonly RentalServer[], edits: Readonly<Record<string, RenewEdit>>, readAt: number): readonly RentalServer[] {
  const live = Object.entries(edits).filter(([, e]) => e.at > readAt);
  if (!live.length) return list;
  const by = Object.fromEntries(live);
  return list.map((s) => (s.rental && Object.hasOwn(by, s.rental.id) ? { ...s, rental: { ...s.rental, renew: by[s.rental.id]!.renew } } : s));
}

function kindLabel(r: ServerRow, t: T) {
  if (r.kind === 'plan') return r.title ? t('servers.plan', { plan: r.title }) : t('servers.paid');
  if (r.kind === 'metal') return t('servers.dedicated');
  return r.kind === 'free' ? t('plans.free') : '';
}

/** What extends a rental that does not renew by itself. Past its end the row says "Rental ended", so no date to come. */
const byHand = (r: ServerRow, t: T) => t(r.dates?.k === 'servers.ends' ? 'servers.manualRow' : 'servers.fundsAlone');

/** The one sentence of a row beyond its columns: what to do next, or how it is paid. */
export function rowHint(r: ServerRow, t: T, banned: boolean) {
  if (r.kind === 'metal' && r.renew?.needsConfirm) return t('servers.renewConfirm');
  if (r.kind === 'metal' && r.paused) return t('servers.renewPaused');
  if (r.kind === 'metal' && (!r.renew || r.chip.k === 'subs.chipOnHold') && !r.price && r.rentalId) return t('servers.noPrice');
  if (r.kind === 'plan' && r.unknownSetting) return t('servers.unknownSetting');
  if (r.short && !banned) {
    const key = r.kind === 'metal'
      ? (r.renew && r.chip.k !== 'subs.chipOnHold' ? (r.renew.on ? 'servers.onShort' : 'servers.offShort') : 'servers.rentalShort')
      : r.kind === 'plan' && !r.renewOn ? 'servers.offShort' : r.kind === 'plan' && r.stopSoon ? 'servers.onShortSoon' : 'servers.onShort';
    const add = t(key, { amount: cents(r.short) });
    // Money in the wallet alone never extends a rental that is extended by hand, and never takes one off hold.
    return key === 'servers.rentalShort' ? `${add} ${r.chip.k === 'subs.chipOnHold' ? t('servers.hold') : byHand(r, t)}` : add;
  }
  if (r.kind === 'metal' && r.chip.k === 'subs.chipOnHold') return t('servers.hold');
  // A dedicated rental that renews by itself: the one line on how it is paid (the date and price are in the row).
  if (r.kind === 'metal' && r.renew?.on && r.dates?.k === 'servers.renewsOn') return t('servers.renewCard');
  // One extended by hand: the date and Extend rental stand in the row, so only what they don't say.
  if (r.kind === 'metal' && !r.renew?.on && r.rentalId) return byHand(r, t);
  return null;
}

/** A wide page is a table: plan, state, dates, price and the auto-renew switch each stand in a column of their own. A
 *  narrow one (a phone, a narrow terminal) draws list rows, whose line 2 is the plan, the place, the renewal sentence,
 *  the price and the auto-renew setting, in that order (the last three wrap, so the list's field cap keeps them; a list
 *  column that does not fit is dropped, and the price must show at every width). */
const listMeta = (compact: boolean) => (compact ? { list: 'meta' as const } : {});

/** Keep state labels aligned across subscriptions and bare-metal reservations. */
export function BillingState({ tone, busy, children, labels }: { tone: Tone; busy?: boolean; children: ReactNode; labels?: string[] }) {
  return (
    <StatusPill tone={tone} dot live={busy} columnLabels={labels}>
      {children}
    </StatusPill>
  );
}

/** Use the server name first, with the plan in parentheses. An unnamed label already includes the plan. */
const rowName = (r: SubRow, t: T, among?: readonly SubRow[]): string => (r.unnamed ? displayHost(r, t, among) : r.title ? t('subs.namedPlan', { name: r.host, plan: r.title }) : r.host);

/** What the turn-off dialog shows of a row (its name, the paid-through sentence, the hold after it) and whether it can
 *  be turned off: a change in any of it while the dialog is open needs a new confirmation. */
const offTerms = (r: SubRow): string => JSON.stringify([r.renewable, r.renewOn, r.title, r.host, r.dates, r.holdDays]);

const TONE: Record<SubRow['tone'], Tone> = {
  ok: 'ok',
  warn: 'warn',
  danger: 'danger',
  info: 'info',
  neutral: 'neutral',
  accent: 'accent',
  busy: 'info',
  muted: 'neutral',
};

// The type the Price and action cells draw in, for their floors (measured from the rows' own words, never the DOM): the
// table text's size in Geist Mono (.money), a Tag (the text face at --fs-xs, weight 500, --hx-tag-pad sides and its
// edge), and a small kit Button (Geist Mono 13 px caps with --btn-tracking, --btn-pad each side, its frame, and the end
// glyph's box with its gap). A cell adds its own padding (--sp-3 each side) and a little slack for a font that loads late.
const PRICE_TYPE: TextMetrics = { font: '400 13px "Geist Mono", ui-monospace, monospace', glyph: 7.8 };
const TAG_TYPE: TextMetrics = { font: '500 11px "Geist", system-ui, sans-serif', glyph: 6.6, pad: 2 * 7 + 2 };
const BUTTON_TYPE: TextMetrics = { font: '500 13px "Geist Mono", ui-monospace, monospace', glyph: 7.8, tracking: 0.3, caps: true, pad: 2 * 14 + 2 + 12 + 10 };
const CELL_ROOM = 24 + 6;
/** The least the Price column takes (as before): an empty table still has a Price header. */
const PRICE_MIN = 100;
/** The least the action column takes: the widest English action ("Try again") as a small button. */
const ACTION_MIN = 154;

/** The widths the Price and action columns need for the words these rows show: the Price column holds each row's renewal
 *  ("$290.00/yr", "290,00 $/Jahr") and the tag under it whole, the action column each row's button label
 *  ("Jetzt bezahlen") whole beside the ⋯. At least the English floors. */
export function subsColumnFloors(rows: readonly (Pick<SubRow, 'price'> & Partial<Pick<SubRow, 'priceTag' | 'pay' | 'upgrade'>>)[] | undefined, t: T): { price: number; action: number } {
  if (!rows || rows.length === 0) return { price: PRICE_MIN, action: ACTION_MIN };
  const prices = rows.map((r) => (r.price ? say(t, r.price) : ''));
  const tags = rows.map((r) => (r.priceTag ? t(r.priceTag === 'monthlyNext' ? 'subs.tagMonthlyNext' : 'subs.tagSwitching') : ''));
  const actions = rows.map((r) => (r.pay ? t(r.pay === 'retry' ? 'subs.retry' : 'subs.payNow') : r.upgrade === 'ok' ? t('up.button') : r.upgrade === 'busy' ? t('up.running') : ''));
  const price = Math.max(textWidth(prices, PRICE_TYPE), textWidth(tags, TAG_TYPE)) + CELL_ROOM;
  const action = textWidth(actions, BUTTON_TYPE) + CELL_ROOM;
  return { price: Math.max(PRICE_MIN, price), action: Math.max(ACTION_MIN, action) };
}

interface RenewNote {
  id: string;
  title: string;
  kind: 'unknown' | 'failed';
  /** Refused by the request limiter (turning a dedicated rental's auto-renew on too often): its own words. */
  rate?: boolean;
}

export function SubscriptionsSection({ t, banned, receipts }: { t: T; banned: boolean; receipts: readonly Receipt[] }) {
  const rentals = useKindsRead();
  const usage = useUsage();
  const balance = useBalance();
  const spendable = spendOf(balance.isError ? null : balance.data).spendableCents;
  const now = useNow(true, 60_000);
  const subs = useSubs();
  const plans = usePlans();
  const go = useGo();
  const renew = useAutoRenew();
  const [edits, setEdits] = useState<Record<string, boolean>>({});
  const [confirmOff, setConfirmOff] = useState<SubRow | null>(null);
  const [offOutcome, setOffOutcome] = useState<'pending' | 'failed' | null>(null);
  const [note, setNote] = useState<RenewNote | null>(null);
  // One recovery per unresolved row: a later result never replaces it and only a successful read-back ends it.
  const [unknowns, setUnknowns] = useState<Readonly<Record<string, string>>>({});
  const [pending, setPending] = useState<ReadonlySet<string>>(new Set());
  // Dedicated rentals' auto-renew (PUT /rentals/{id}/auto-renew): its own held change, one lock per rental.
  const metal = useMetalRenew();
  // The rental whose switch asks first (row id, and the value it would send), and how its send ended when not done.
  // A turn-on holds the term, price and end date it showed when it opened (what the person approves); its Confirm sends
  // only while the row still reads exactly those, else it shows the new ones and asks again.
  const [metalDialog, setMetalDialog] = useState<{ id: string; on: boolean; price: number | null; term: number | null; date: string | null } | null>(null);
  const [metalOutcome, setMetalOutcome] = useState<'pending' | 'failed' | 'rate' | 'moved' | null>(null);
  // The switch's own read-back by rental, shown until the rentals are read again (a failed read keeps it).
  const [metalEdits, setMetalEdits] = useState<Readonly<Record<string, RenewEdit>>>({});
  // Rows an Accept new price may have left off (its first send went through or may have, its second did not): the band
  // says so while the row reads off, and turns it on again.
  const [leftOff, setLeftOff] = useState<Readonly<Record<string, string>>>({});
  // Core's own holds of the change outlive this section (leaving and returning): each locks its own row until a read
  // shows the sent value (renew.rowHeld), never the other rows.
  const rowHeld = renew.rowHeld;
  // Core holds with no recovery band of their own (restored after a reload, another tab): a row this visit's band does
  // not show. A hold that names no row is recovered by the setting-wide band while no row band is shown.
  const orphans = renew.heldIds.filter((id) => !(id in unknowns));
  const orphanBand = renew.pending && (orphans.length > 0 || (renew.heldAll && Object.keys(unknowns).length === 0));
  const checkOrphans = async (): Promise<void> => {
    const ok = orphans.length > 0 && !renew.heldAll ? (await Promise.all(orphans.map((id) => renew.readBackRow(id)))).every(Boolean) : await renew.readBack();
    if (ok) void subs.refetch();
  };
  const orphanHolds = async (): Promise<Held[]> =>
    orphans.length > 0 && !renew.heldAll ? (await renew.holds()).filter((h) => orphans.includes(String(h.vars.id))) : renew.holds();
  const handedOff = moneyInWebHub();
  // The subscriptions as read now: the last read answered and none is failing (cached rows after a failed refresh are
  // an older answer).
  const readNow = subs.data !== undefined && !subs.isError;
  // The terms a row shows are read now only when every source they came from is: a row whose terms come from the plan
  // catalogue needs the plans read too (after a failed plans refresh its hold period is an older answer).
  const plansNow = plans.data !== undefined && !plans.isError;
  // The table's Refresh and Try again read the plans too while their read failed or never answered: a turn-off of a
  // row whose terms come from the catalogue waits for both, and nothing else on this view reads the plans again.
  const refreshAll = () => {
    void subs.refetch();
    void rentals.refetch();
    // AI usage only names servers here and its read is rate limited: read it again only when it never answered.
    if (usage.data === undefined || usage.isError) void usage.refetch();
    void balance.refetch();
    if (!plansNow) void plans.refetch();
  };
  const termsNow = (r: SubRow | null): boolean => readNow && (!r?.termsFromCatalogue || plansNow);

  // Apply a confirmed setting to the whole sentence, including the dates, until the server answers again.
  const { rows, planRows: all, usageIncomplete } = useMemo(() => inventory(
    (subs.data?.subs ?? []).map((r) => Object.hasOwn(edits, r.id) ? { ...r, auto_renew: edits[r.id] } : r),
    plans.data, withRenewEdits(rentals.data?.servers ?? [], metalEdits, rentals.dataUpdatedAt ?? 0), usage.data, spendable, now,
  ), [subs.data, plans.data, rentals.data, rentals.dataUpdatedAt, usage.data, spendable, now, edits, metalEdits]);
  const loading = subs.isPending || rentals.isPending || usage.isPending;
  const incomplete = !subs.data || !!subs.data.partial || !rentals.data || rentals.data.incomplete || usageIncomplete;
  // AI usage only names servers here. When its read was refused (this account may not read it) and the plans and the
  // rentals were both read whole, an empty list is truly empty: show the normal empty state, never a Refresh that a
  // refusal answers the same way every time.
  const availability = useFreePlanStatus();
  const listsWhole = !!subs.data && !subs.data.partial && !subs.isError && !!rentals.data && !rentals.data.incomplete && !rentals.isError;
  const unsure = (incomplete || usage.isError) && !(listsWhole && usage.isError && usage.error?.kind === 'forbidden');
  const hasPlans = all.some((r) => r.renewable);
  const hasMetal = rows.some((r) => r.kind === 'metal');
  // The API reports auto-renew on a dedicated rental: the section says how it is paid, not that it never renews.
  const metalRenews = rows.some((r) => r.kind === 'metal' && r.renew);
  const canExtend = !banned && !rentals.isError && rows.some((r) => r.kind === 'metal' && r.rentalId && r.price);
  const upcoming = rows.filter((r) => r.dates && r.paidThrough && Date.parse(r.paidThrough) > now &&
    (r.kind === 'plan'
      ? readNow && !subs.data?.partial && r.renewable && !rowHeld(r.id)
      // A rental whose switch send is unconfirmed shows no date: either value may hold.
      : r.kind === 'metal' && !rentals.isError && !(r.rentalId && metal.heldFor(r.rentalId))));

  // A change in flight (setting up, stopping, resuming, upgrading) is read again every 15 s, about ten minutes in all.
  // The count is per change: once nothing is in flight it starts again, so a later change in the same visit is polled too.
  const busy = anyBusy(all);
  const [beats, setBeats] = useState(0);
  useEffect(() => {
    if (!busy) setBeats(0);
  }, [busy]);
  // The read's result is a new object on every render, so the timer reads the latest refetch through a ref and is set
  // again only per beat: a section that renders more often than every 15 s still reads again on time (an async upgrade
  // shows its new plan without a reload).
  const refetchSubs = useRef(subs.refetch);
  refetchSubs.current = subs.refetch;
  useEffect(() => {
    if (!busy || beats >= 40) return;
    const id = setTimeout(() => {
      setBeats((n) => n + 1);
      void refetchSubs.current();
    }, 15_000);
    return () => clearTimeout(id);
  }, [busy, beats]);

  // A suspension that arrives while the turn-off dialog is open closes it (nothing was sent from it yet).
  useEffect(() => {
    if (banned && offOutcome === null) setConfirmOff(null);
  }, [banned, offOutcome]);
  // A left-off band ends once its row reads on again at an accepted price (or is gone): a later turn-off is the person's
  // own. A row still read on with the price to accept is the read from before the send: it ends nothing.
  const leftOffDone = Object.keys(leftOff).filter((id) => {
    const r = rows.find((x) => x.id === id);
    return !r || (r.kind === 'metal' && !!r.renew?.on && !r.renew.needsConfirm && !(r.rentalId && metal.heldFor(r.rentalId)));
  }).join(',');
  useEffect(() => {
    if (!leftOffDone) return;
    setLeftOff((l) => Object.fromEntries(Object.entries(l).filter(([id]) => !leftOffDone.split(',').includes(id))));
  }, [leftOffDone]);

  const mark = (id: string, on: boolean) => setPending((p) => (on ? new Set(p).add(id) : new Set([...p].filter((x) => x !== id))));

  const setRenew = async (row: SubRow, on: boolean): Promise<'done' | 'pending' | 'failed'> => {
    mark(row.id, true);
    const r = await renew.run({ id: row.id, auto_renew: on });
    if (r.outcome !== 'pending') mark(row.id, false);
    if (r.outcome === 'done') {
      // Shown at once, but the server's own answer wins: the override ends when the fresh read arrives.
      setEdits((e) => ({ ...e, [row.id]: on }));
      setNote(null);
      void subs.refetch().finally(() =>
        setEdits((e) => {
          const { [row.id]: _gone, ...rest } = e;
          return rest;
        }),
      );
      return 'done';
    }
    // Core refused to send while an earlier change is unread. This row sent nothing, but the earlier change may have
    // gone through and holds the setting, so it reads as unknown (its own band and lock stay), never as a failure.
    if (r.code === 'READ_BACK_FIRST') {
      mark(row.id, false);
      return 'pending';
    }
    if (r.outcome === 'pending') {
      // May have gone through: the row stays locked until a read-back settles it.
      setUnknowns((u) => ({ ...u, [row.id]: rowName(row, t, all) }));
      return 'pending';
    }
    setNote({ id: row.id, title: rowName(row, t, all), kind: 'failed' });
    return 'failed';
  };
  // The lock ends only when a fresh read shows the value that was sent: a failed read, or a row still showing the old value, proves nothing.
  const checkAgain = async (id: string): Promise<boolean> => {
    // This row's own holds, each read back on its own: another row's change that the read cannot prove never keeps
    // this row unknown. The row clears only when its own change was freed (here or elsewhere).
    const ok = await renew.readBackRow(id);
    if (!ok) return false;
    void subs.refetch();
    setUnknowns((u) => {
      const { [id]: _gone, ...rest } = u;
      return rest;
    });
    mark(id, false);
    return true;
  };
  // The columns are memoised; the ref keeps their handlers on the latest closure.
  const setRenewRef = useRef(setRenew);
  setRenewRef.current = setRenew;

  // The Price and action floors, from the words these rows show (measured, never the DOM): numbers, so the columns are
  // built again only when a floor moves.
  // The plans' prices are held whole; the longer words of a rental ("Up to $35.00 for 30 more days") take two lines, so the
  // server names keep their room. A wide terminal holds those whole too; a narrower one gives that room to the auto-renew
  // switches, which would drop.
  const inTerminal = moneyActionInline();
  const tight = useContainerNarrow(1040);
  const allWhole = inTerminal && !tight;
  const floors = useMemo(() => subsColumnFloors(allWhole ? rows : rows.filter((r) => r.kind === 'plan'), t), [allWhole, rows, t]);
  // Below this the table has no room for every column, and list rows say all of it: a row always says when it renews, runs
  // out or has been unpaid since. A terminal's narrower columns fit earlier.
  const compact = useContainerNarrow(inTerminal ? 840 : 1150);
  // Both ways to change a setting use the same guards and confirmation.
  const renewAction = useCallback((r: SubRow) => {
    const held = rowHeld(r.id);
    const locked = pending.has(r.id);
    const disabled = banned || locked || held || !readNow;
    return {
      isDisabled: disabled,
      disabledReason: !readNow ? t('subs.offUnread') : disabled
        ? t(renewReasonKey({ banned, unknown: r.id in unknowns, sending: renew.running, held, locked })) : undefined,
      onAction: () => {
        if (disabled || handedOff || !r.renewable) return;
        if (!r.renewOn) void setRenewRef.current(r, true);
        else {
          setOffOutcome(null);
          setConfirmOff(r);
        }
      },
    };
  }, [banned, handedOff, pending, readNow, renew.running, rowHeld, t, unknowns]);
  const metalName = (r: ServerRow): string => r.host || t('servers.unnamed');
  const rentalIdOf = (r: ServerRow): string | null => (r.kind === 'plan' ? null : r.rentalId);
  // The switch dialog's rental as read now (a row gone or changed closes it on confirm): turning off asks, and so does
  // turning on, with the term and price the API will renew for (what the person approves is what was shown).
  const dialogRow = metalDialog ? (rows.find((r) => r.id === metalDialog.id && r.kind === 'metal') ?? null) : null;
  const dialogRenew = dialogRow?.kind === 'metal' ? dialogRow.renew : null;
  const dialogRental = dialogRow ? rentalIdOf(dialogRow) : null;
  // Turning off names when the data is deleted: the hold's days come from the rental's own answer, read while it asks.
  const holdDays = useHoldDays(metalDialog && !metalDialog.on ? dialogRental : null);
  /** The dialog's snapshot of what a row shows now. */
  const snapOf = (r: ServerRow, on: boolean) => ({
    id: r.id,
    on,
    price: r.kind === 'metal' ? (r.renew?.priceCents ?? null) : null,
    term: r.kind === 'metal' ? (r.renew?.termDays ?? null) : null,
    date: day(r.paidThrough),
  });
  const openMetalDialog = (r: ServerRow, on: boolean): void => {
    setMetalOutcome(null);
    setMetalDialog(snapOf(r, on));
  };
  // One switch send for a dedicated rental. A send that may have gone through (or that core refused while an earlier one
  // of it is unread, READ_BACK_FIRST) is held by core and its band reads it back; a refusal says so, with the request
  // limiter's own words when that was the cause. A done send shows its own read-back at once, until the rentals are read again.
  const setMetal = async (
    r: ServerRow,
    on: boolean,
    o: { quiet?: boolean; reread?: boolean } = {},
  ): Promise<{ outcome: 'done' | 'pending' | 'failed' | 'rate' | 'busy'; data?: MetalRenew }> => {
    if (r.kind !== 'metal' || !r.rentalId) return { outcome: 'failed' };
    const rid = r.rentalId;
    const res = await metal.run({ id: rid, auto_renew: on });
    if (res.outcome === 'not_sent' && res.code === 'BUSY') return { outcome: 'busy' };
    // The send's own read-back shows at once; any rentals read that lands after it replaces it (withRenewEdits).
    if (res.outcome === 'done' && res.data) setMetalEdits((e) => ({ ...e, [rid]: { renew: res.data as MetalRenew, at: Date.now() } }));
    // The row shows what the API holds now: read the rentals again whatever the answer (core also invalidates them).
    // Not between the two sends of an Accept new price: that read could land after the second and show the first.
    if (res.outcome !== 'not_sent' && o.reread !== false) void rentals.refetch();
    if (res.outcome === 'done') return { outcome: 'done', ...(res.data ? { data: res.data } : {}) };
    if (res.outcome === 'pending' || res.code === 'READ_BACK_FIRST') return { outcome: 'pending' };
    const rate = renewRateLimited(res.code);
    if (!o.quiet) setNote({ id: r.id, title: metalName(r), kind: 'failed', ...(rate ? { rate: true } : {}) });
    return { outcome: rate ? 'rate' : 'failed' };
  };
  // A new price is accepted by turning auto-renew off and on again (the API's rule). The second send goes only after the
  // first is done, and only at the price and term the person accepted: when the first send's own answer offers another
  // price or term (the quote moved, or the term was withdrawn), it stops with auto-renew off and the band shows the new
  // price to turn on at. Whenever the first went through (or may have) and the second did not, a band says auto-renew is
  // off and turns it on again: never a silent off, never a price the person did not see.
  const acceptPrice = async (r: ServerRow): Promise<void> => {
    if (r.kind !== 'metal' || !r.renew) return;
    const shown = { price: r.renew.priceCents, term: r.renew.termDays };
    const off = await setMetal(r, false, { reread: false });
    if (off.outcome === 'failed' || off.outcome === 'rate' || off.outcome === 'busy') return;
    const offered = off.data;
    if (off.outcome === 'done' && offered && offered.priceCents === shown.price && offered.termDays === shown.term) {
      if ((await setMetal(r, true, { quiet: true })).outcome === 'done') return;
    } else void rentals.refetch();
    setLeftOff((l) => ({ ...l, [r.id]: metalName(r) }));
  };
  const metalHeld = (r: ServerRow): boolean => r.kind === 'metal' && !!r.rentalId && metal.heldFor(r.rentalId);
  // The held rentals now (core's holds re-read on each change of them): the columns are built again when it moves.
  const metalHeldKey = rows.filter(metalHeld).map((r) => r.id).join(',');
  const metalAction = (r: ServerRow) => {
    const on = r.kind === 'metal' && !!r.renew?.on;
    // Turning on needs the price it renews for: no price shown, nothing to approve.
    const noPrice = !on && (r.kind !== 'metal' || r.renew?.priceCents == null || r.renew.termDays == null);
    const rid = rentalIdOf(r);
    const busyRow = !!rid && (metal.running.has(rid) || metalHeld(r));
    const disabled = banned || rentals.isError || busyRow || noPrice;
    return {
      on,
      isDisabled: disabled,
      disabledReason: banned
        ? t('mkt.suspended')
        : rentals.isError
          ? t('servers.failedRentals')
          : busyRow
            ? t('servers.renewBusy')
            : noPrice
              ? t('servers.renewNoPrice')
              : undefined,
      onAction: () => {
        if (disabled || handedOff) return;
        openMetalDialog(r, !on);
      },
    };
  };
  // A cell with nothing to say: a dash in the table (an empty one reads as missing), nothing in a list row.
  const none = compact ? null : '—';
  const columns = useMemo(
    () => [
      col.accessor((r) => r.kind === 'plan' ? displayHost(r, t, all) : r.host || t('servers.unnamed'), {
        id: 'server',
        header: t('col.server'),
        meta: { pinned: true, width: '24%', minWidth: 140, label: t('col.server'), priority: 1, wraps: true, listWraps: true },
        cell: (c) => {
          const r = c.row.original;
          const label = c.getValue();
          const hint = compact ? null : rowHint(r, t, banned);
          // List rows (a narrow page) give the place its own field on line 2: a second line in this cell would only show
          // as "…" after the name.
          if (compact) {
            return (
              <CountryFlag code={r.country}>
                <bdi>{label}</bdi>
                {!r.place && r.country ? <span className={SR_ONLY}> {r.country.toUpperCase()}</span> : null}
              </CountryFlag>
            );
          }
          return (
            <CellLines>
              <CountryFlag code={r.country}>
                <bdi>{label}</bdi>
                {!r.place && r.country ? <span className={SR_ONLY}> {r.country.toUpperCase()}</span> : null}
              </CountryFlag>
              {r.place && <RowNote>{r.place}</RowNote>}
              {hint && <RowNote>{hint}</RowNote>}
            </CellLines>
          );
        },
      }),
      col.accessor((r) => kindLabel(r, t), {
        id: 'plan',
        header: t('col.plan'),
        meta: { width: '10%', minWidth: 100, label: t('col.plan'), wraps: true, listWraps: true, list: 'meta' },
        // A list row's state already says "Free"; the table names the plan as every other row does.
        cell: (c) => (c.row.original.kind === 'free' ? (compact ? null : t('servers.freePlan')) : c.getValue() || none),
      }),
      ...(compact
        ? [
            col.accessor((r) => r.place ?? '', {
              id: 'place',
              header: t('col.server'),
              meta: { table: false as const, list: 'meta' as const, priority: 2 },
              cell: (c) => c.getValue() || null,
            }),
          ]
        : []),
      col.accessor((r) => say(t, r.chip), {
        id: 'state',
        header: t('col.state'),
        meta: {
          width: '14%',
          minWidth: 148,
          label: t('col.state'),
          priority: 1,
          list: 'status',
        },
        cell: (c) => (
          <BillingState
            labels={
              inTerminal
                ? [
                    t('subs.chipSettingUp'), t('subs.chipActive'), t('subs.chipStopping'), t('subs.chipUnpaid'),
                    t('subs.chipResuming'), t('subs.chipResumeFailed'), t('subs.chipOnHold'), t('subs.chipDeleting'),
                    t('subs.chipEnded'), t('subs.chipSetupFailed'), t('subs.chipFinishing'), t('subs.chipUnavailable'),
                  ]
                : undefined
            }
            tone={TONE[c.row.original.tone]}
            busy={c.row.original.kind === 'plan' && c.row.original.busy}
          >
            {c.getValue()}
          </BillingState>
        ),
      }),
      col.accessor((r) => (r.dates ? say(t, r.dates) : ''), {
        id: 'dates',
        header: t('col.dates'),
        meta: { width: '20%', minWidth: 170, label: t('col.dates'), priority: 1, wraps: true, listWraps: true, ...listMeta(compact) },
        cell: (c) => {
          const r = c.row.original;
          if (c.getValue()) return c.getValue();
          // A free server on hold: "No renewal needed" would hide that it is held (the state says so).
          if (r.kind === 'free' && r.chip.k !== 'subs.chipOnHold') return t('servers.free');
          return r.kind === 'plan' && r.renewable ? t('servers.unknownDate') : none;
        },
      }),
      col.accessor((r) => r.priceCents ?? -1, {
        id: 'price',
        header: t('col.price'),
        meta: {
          width: '16%',
          // The web's words of a rental take two lines at 168; a terminal's columns keep the room of the words they hold.
          minWidth: inTerminal ? floors.price : Math.max(floors.price, 168),
          wraps: true,
          listWraps: true,
          align: 'end',
          label: t('col.price'),
          priority: 1,
          ...listMeta(compact),
        },
        cell: (c) => {
          const r = c.row.original;
          if (r.kind === 'free') return priceShort(0);
          if (!r.price) return r.kind === 'plan' && r.renewable ? t('servers.unknownPrice') : none;
          const amount = say(t, r.price);
          if (r.kind !== 'plan' || !r.priceTag) return amount;
          const note = t(r.priceTag === 'monthlyNext' ? 'subs.tagMonthlyNext' : 'subs.tagSwitching');
          return compact ? `${amount} · ${note}` : <CellLines>{amount}<RowNote>{note}</RowNote></CellLines>;
        },
      }),
      col.accessor((r) => (r.kind === 'plan' && r.renewable ? (r.renewOn ? 'on' : 'off') : r.kind === 'metal' && r.renew ? (r.renew.on ? 'on' : 'off') : ''), {
        id: 'renew',
        header: t('col.renew'),
        meta: {
          width: '12%',
          minWidth: 104,
          headerWraps: true,
          label: t('col.renew'),
          priority: 1,
          list: 'meta',
          listWraps: true,
        },
        cell: (c) => {
          const r = c.row.original;
          // A plan, or a dedicated rental whose API reports auto-renew: the same switch.
          const metalRow = r.kind === 'metal' && !!r.renew && !!r.rentalId;
          if (!metalRow && (r.kind !== 'plan' || !r.renewable)) return none;
          const on = r.kind === 'plan' ? r.renewOn : !!(r.kind === 'metal' && r.renew?.on);
          const full = t(on ? 'subs.renewIsOn' : 'subs.renewIsOff');
          if (metalRow ? metalHeld(r) : r.id in unknowns || rowHeld(r.id)) return t('servers.unconfirmed');
          if (handedOff) return full;
          const action = r.kind === 'plan' ? renewAction(r) : metalAction(r);
          return (
            <Switch
              label={compact ? full : t(on ? 'on' : 'off')}
              aria-label={t('subs.autoRenewFor', { name: r.kind === 'plan' ? rowName(r, t, all) : metalName(r) })}
              isSelected={on}
              isDisabled={action.isDisabled}
              disabledReason={action.disabledReason}
              onChange={action.onAction}
            />
          );
        },
      }),
      col.display({
        id: 'hint',
        meta: { table: false, list: 'meta', listWraps: true },
        cell: (c) => (compact ? rowHint(c.row.original, t, banned) : null),
      }),
      col.accessor(attention, {
        id: 'attention',
        header: t('servers.sort'),
        meta: { table: false, list: false },
      }),
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps -- metalAction and metalHeld read metal, rentals and banned, listed here
    [t, banned, renewAction, rowHeld, unknowns, handedOff, floors.price, inTerminal, compact, none, all, metal.running, metalHeldKey, rentals.isError],
  );

  // The standard data view: search, the state filter, sort and the URL keys come from the kit, not from this page.
  // The filter is stable between renders (the kit's contract): matches and chip counts are worked out again only when
  // the rows or the words change.
  const filters = useMemo<readonly ViewFilter<ServerRow>[]>(() => [{ id: 'state', label: t('col.state'), value: (r) => say(t, r.chip) }], [t]);
  const view = useDataView<ServerRow>({
    rows: loading && !rows.length ? undefined : rows,
    columns,
    getRowId: (r) => r.id,
    search: SUBS_SEARCH,
    filters,
    sort: 'attention',
    isLoading: loading && !rows.length,
    error: subs.isError ? subs.error : rentals.isError ? rentals.error : undefined,
  });

  const menu = (r: ServerRow): RowActionEntry[] => {
    if (r.kind !== 'plan') {
      const id = r.rentalId;
      if (!id || rentals.isError) return [];
      const items: RowActionEntry[] = [];
      // A new renewal price to accept: inline, since renewals wait for it. Where this Hub sends no money route the
      // section hands the change to the web Hub, as for a plan.
      // A price the row cannot show (no billing read) is never accepted from here.
      if (r.kind === 'metal' && r.renew?.needsConfirm && r.renew.priceCents !== null && !handedOff) {
        const busyRow = metal.running.has(id) || metalHeld(r);
        items.push({
          id: 'accept',
          label: t('servers.acceptPriceNamed', { name: metalName(r) }),
          short: t('servers.acceptPrice'),
          inline: true,
          isDisabled: banned || busyRow || rentals.isError,
          disabledReason: banned ? t('mkt.suspended') : busyRow ? t('servers.renewBusy') : rentals.isError ? t('servers.failedRentals') : undefined,
          onAction: () => void acceptPrice(r),
        });
      }
      // The switch, mirrored in the menu as on a plan (a narrow table drops its column).
      if (r.kind === 'metal' && r.renew && !handedOff) {
        const a = metalAction(r);
        items.push({
          id: 'renew',
          label: a.on ? t('subs.offConfirm') : t('subs.renewOn'),
          icon: 'reload',
          isDisabled: a.isDisabled,
          disabledReason: a.disabledReason,
          onAction: a.onAction,
        });
      }
      // Extend rental stays: inline while the rental renews only by hand, in the menu while auto-renew is on.
      items.push({
        id: 'extend',
        label: r.price || r.renew ? t('servers.extendNamed', { name: r.host || t('servers.unnamed') }) : t('servers.help'),
        short: r.price || r.renew ? t('servers.extend') : undefined,
        ...(r.kind === 'metal' && r.renew?.on ? {} : { inline: true }),
        isDisabled: banned,
        disabledReason: banned ? t('mkt.suspended') : undefined,
        onAction: () => go(links.extend(id, { from: links.subscriptions })),
      });
      return items;
    }
    const items: RowActionEntry[] = [];
    // Pay now / Try again stays inline on held rows everywhere; on the web, Upgrade and Change billing term
    // live cleanly inside the frameless ⋯ menu. On the terminal, rowMoney keeps Upgrade and Changing… inline too.
    const inlineAll = moneyActionInline();
    const host = displayHost(r, t, all);
    if (r.pay) {
      const short = r.pay === 'retry' ? t('subs.retry') : t('subs.payNow');
      items.push({
        id: 'pay',
        label: r.pay === 'retry' ? t('subs.retryNamed', { title: r.title, host }) : t('subs.payNamed', { action: short, title: r.title, host }),
        short,
        inline: true,
        icon: 'wallet',
        isDisabled: banned,
        disabledReason: banned ? t('mkt.suspended') : undefined,
        onAction: () => go(links.checkout('pay', { sub: r.id, view: 'wallet' })),
      });
    }
    if (r.upgrade === 'ok')
      items.push({
        id: 'upgrade',
        label: t('up.button'),
        ...(inlineAll ? { inline: true } : {}),
        icon: 'arrow-up',
        isDisabled: banned,
        disabledReason: banned ? t('mkt.suspended') : undefined,
        onAction: () => go(links.checkout('upgrade', { sub: r.id, view: 'wallet' })),
      });
    if (inlineAll && r.upgrade === 'busy')
      items.push({ id: 'changing', label: t('up.running'), inline: true, isDisabled: true, disabledReason: t('up.finishing', { server: host }), onAction: () => undefined });
    // Change billing term: an active server whose plan sells more than one term (monthly always among them). Nothing
    // is charged by it; where this Hub sends no money route it is the web Hub's (the section's hand-off says so).
    if (r.switchable.length > 1 && !handedOff)
      items.push({
        id: 'term',
        label: t('subs.changeTerm'),
        icon: 'calendar',
        isDisabled: banned,
        disabledReason: banned ? t('mkt.suspended') : undefined,
        onAction: () => go(links.termSwitch(r.id)),
      });
    if (r.renewable && !handedOff) {
      items.push({
        id: 'renew',
        label: r.renewOn ? t('subs.offConfirm') : t('subs.renewOn'),
        icon: 'reload',
        ...renewAction(r),
      });
    }
    return items;
  };

  return (
    <>
      <WalletBand t={t} upcoming={upcoming} receipts={receipts} />
      <Section
        id="subscriptions"
        title={t('subs.heading')}
        description={hasMetal || hasPlans ? (
          <>
            {/* One line: with plans in the list, a bare-metal row says itself that funds alone don't extend it (rowHint). */}
            {hasPlans ? t('servers.planHint') : t(metalRenews ? 'servers.renewHint' : canExtend ? 'servers.manualHint' : 'servers.manualOnly')}
          </>
        ) : undefined}
        actions={hasPlans || metalRenews ? <FaqLink item={pageFaq(t).byId.autoRenew}>{t('subs.renewMore')}</FaqLink> : undefined}
      >
        {/* Where this Hub sends no money route, every auto-renew change (a plan's, a dedicated rental's) is the web Hub's. */}
        {handedOff && (hasPlans || metalRenews) ? <MoneyHandoff /> : null}
        {!!rows.length && loading && <RowNote>{t('servers.reading')}</RowNote>}
        {!!rows.length && !loading && (rentals.data?.incomplete || (usageIncomplete && !usage.isError)) &&
          <Band
            tone="warn" /* noDetails: the list was truncated or contained an incomplete record */
            actions={<Button size="sm" onPress={refreshAll}>{t('action.tryAgain')}</Button>}
          >
            {t('servers.incomplete')}
          </Band>}
        {orphanBand && (
          // Core still holds an unread change (the page was left and reopened): the row is unknown, so recover it.
          <Band
            tone="warn"
            dataAttr="renew-unknown"
            actions={
              <>
                <Button size="sm" icon="reload" onPress={() => void checkOrphans()}>
                  {t('buy.checkAgain')}
                </Button>
                <HoldDismiss t={t} find={orphanHolds} onDismiss={(h) => void renew.dismissHeld(h).finally(() => void subs.refetch())} />
              </>
            }
          >
            {t('renewUnknown')}
          </Band>
        )}
        {Object.entries(unknowns).map(([id, title]) => (
          <Band
            key={id}
            tone="warn"
            dataAttr="renew-unknown"
            actions={
              <>
                <Button size="sm" icon="reload" onPress={() => void checkAgain(id)}>
                  {t('buy.checkAgain')}
                </Button>
                <HoldDismiss
                  t={t}
                  find={() => renew.holds(id)}
                  onDismiss={(h) =>
                    void renew.dismissHeld(h).then((freed) => {
                      // No hold left (freed elsewhere): nothing is held for this row, so it is read again and cleared. A hold that moved on
                      // (sent again) frees nothing: the row stays unknown and is read again.
                      if (!freed && h.length > 0) return void subs.refetch();
                      setUnknowns((u) => {
                        const { [id]: _gone, ...rest } = u;
                        return rest;
                      });
                      mark(id, false);
                      if (!freed) void subs.refetch();
                    })
                  }
                />
              </>
            }
          >
            <strong>{title}</strong> {t('renewUnknown')}
          </Band>
        ))}
        {metal.heldRentals.map((rid) => {
          // A dedicated rental's switch send that may have gone through (this visit's, or one core still holds after a
          // reload, even when the rentals read failed): Check again reads the rentals; only the value sent, or the warned
          // Stop tracking, frees the switch. Its row, when listed, names it.
          const r = rows.find((x) => x.kind === 'metal' && x.rentalId === rid);
          return (
            <Band
              key={'held-' + rid}
              tone="warn"
              dataAttr="metal-renew-unknown" /* noDetails: an outcome not known yet, no rejection to show */
              actions={
                <>
                  <Button size="sm" icon="reload" onPress={() => void metal.checkAgain(rid).then((ok) => { if (ok) void rentals.refetch(); })}>
                    {t('buy.checkAgain')}
                  </Button>
                  <HoldDismiss
                    t={t}
                    find={() => metal.holds(rid)}
                    onDismiss={(h) =>
                      void metal.dismissHeld(h).finally(() => {
                        // Stopped tracking: an Accept new price's left-off band for it ends too (nothing is known of it).
                        if (r) setLeftOff(({ [r.id]: _gone, ...rest }) => rest);
                        void rentals.refetch();
                      })
                    }
                  />
                </>
              }
            >
              {/* Named by its row when listed; without one (its read failed) the sentence stands alone. */}
              {r && <strong>{metalName(r)}</strong>} {t('renewUnknown')}
            </Band>
          );
        })}
        {rows.filter((r) => Object.hasOwn(leftOff, r.id) && r.kind === 'metal' && r.renew && !r.renew.on && !metalHeld(r)).map((r) => {
          // An Accept new price that turned auto-renew off and could not turn it on again: the truth (off), and the way back.
          const a = metalAction(r);
          const offered = r.kind === 'metal' && r.renew && r.renew.priceCents !== null && r.renew.termDays !== null ? r.renew : null;
          return (
            <Band
              key={'left-' + r.id}
              tone="danger"
              dataAttr="metal-renew-left-off" /* noDetails: the row's own state (read back off), not a rejection */
              actions={
                <>
                  <Button
                    size="sm"
                    literal
                    isDisabled={a.isDisabled}
                    disabledReason={a.disabledReason}
                    // The band's own way back: the turn-on dialog, at the price the row reads now (named on the button).
                    onPress={() => openMetalDialog(r, true)}
                  >
                    {offered ? t('servers.renewOnAt', { price: cents(offered.priceCents as number) }) : t('subs.renewOn')}
                  </Button>
                  <Button size="sm" variant="ghost" onPress={() => setLeftOff(({ [r.id]: _gone, ...rest }) => rest)}>
                    {t('dismiss')}
                  </Button>
                </>
              }
            >
              <strong>{metalName(r)}</strong> {offered
                ? t('servers.renewLeftOffAt', { price: cents(offered.priceCents as number), count: offered.termDays as number })
                : t('servers.renewLeftOff')}
            </Band>
          );
        })}
        {note && (
          <Band
            tone="danger"
            dataAttr="renew-failed"
            actions={
              <Button size="sm" variant="ghost" onPress={() => setNote(null)}>
                {t('dismiss')}
              </Button>
            }
          >
            {/* A limiter refusal is only ever a dedicated rental's switch here (nothing is charged by it): its own words. */}
            <strong>{note.title}</strong> {t(note.rate ? 'servers.renewTooMany' : 'subs.toggleErr')}
          </Band>
        )}
        {subs.data?.partial && (
          <Band
            tone="warn"
            dataAttr="partial"
            actions={
              <Button size="sm" onPress={() => void subs.refetch()}>
                {t('action.tryAgain')}
              </Button>
            }
          >
            {t('subs.partial', { shown: subs.data.partial.shown, total: subs.data.partial.total })}
          </Band>
        )}
        {/* A confirmed empty list with a settled new-API answer (or a failed read with no answer) gets the choices; the
            old API and a read still running keep today's empty table ("No servers to manage", See plans). */}
        {!loading && !rows.length && !unsure && listsWhole && availability.active && !banned &&
          (availability.status ? availability.status.policy !== 'legacy' : availability.failed) ?
          // A terminal draws a state at the left edge, so the link under it starts there too. Refresh reads the list as well:
          // a server that arrived shows in it.
          <Stack gap={2} align={inTerminal ? 'start' : 'center'}>
            <FreePlanAvailability size="sm" accent={false} here="subscriptions" title={t('noSubs.title')} onRefresh={() => { refreshAll(); return availability.refresh(); }} mode={ownerStep(availability.status) ?? 'choices'} />
            <Link variant="nav" href={links.servers({ tab: 'reservations' })}>{t('inventory.reservations')}</Link>
          </Stack> :
        <DataTable<ServerRow>
          bare={!inTerminal && !rows.length && (subs.isError || rentals.isError) && !view.isFiltered}
          onRefresh={refreshAll}
          label={t('subs.heading')}
          view={view}
          columns={columns}
          getRowId={(r) => r.id}
          onRetry={refreshAll}
          actions={menu}
          errorBody={subs.isError ? t('servers.failedPlans') : rentals.isError ? t('inventory.failed') : undefined}
          presentation={compact ? 'list' : 'auto'}
          noViewMenu
          fill={false}
          emptySpec={unsure ? {
            icon: 'host',
            title: t('servers.check'),
            body: t('servers.incomplete'),
            action: { id: 'retry', label: t('action.tryAgain'), icon: 'reload', onPress: refreshAll },
          } : {
            icon: 'host',
            title: t('noSubs.title'),
            body: t('noSubs.body'),
            action: { id: 'plans', label: t('seePlans'), onPress: () => go(links.plans) },
          }}
          countLabel={(n) => t('subs.count', { count: n })}
        />}
        <ConfirmDialog
          overlayId="billing-subscription-off"
          isOpen={confirmOff !== null}
          onOpenChange={(o) => {
            if (o) return;
            setConfirmOff(null);
            setOffOutcome(null);
          }}
          title={t('subs.offTitle')}
          // On the extra day the row's date is the time its computers stop, not the end of a period still running.
          body={confirmOff && (confirmOff.stopSoon && confirmOff.dates?.v?.date
            ? t('subs.offBodySoon', { plan: rowName(confirmOff, t, all), date: String(confirmOff.dates.v.date) })
            : confirmOff.dates?.v?.date
              ? t('subs.offBody', { plan: rowName(confirmOff, t, all), date: String(confirmOff.dates.v.date) })
              : t('subs.offBodyNoDate', { plan: rowName(confirmOff, t, all) }))}
          consequences={confirmOff && confirmOff.holdDays !== null ? [confirmOff.holdDays <= 1 ? t('subs.offHoldDay') : t('subs.offHold', { days: confirmOff.holdDays })] : undefined}
          consequenceIcons={['calendar']}
          confirmLabel={renew.running ? t('subs.offWorking') : t('subs.offConfirm')}
          busy={renew.running}
          // The terms shown are only as good as the last read: after a failed refresh they are an older answer, and
          // nothing is sent on it (a later read that succeeds gives Confirm back).
          confirmDisabled={!termsNow(confirmOff)}
          {...(termsNow(confirmOff) ? {} : { confirmDisabledReason: t('subs.offUnread') })}
          // A send whose answer is unknown (or refused) keeps the dialog: it locks on pending and reads back from here.
          outcome={offOutcome ? { kind: offOutcome } : undefined}
          onCheck={
            confirmOff
              ? async () => {
                  const ok = await checkAgain(confirmOff.id);
                  if (ok) {
                    setConfirmOff(null);
                    setOffOutcome(null);
                  }
                  return ok;
                }
              : undefined
          }
          onConfirm={() => {
            const shown = confirmOff;
            if (!shown || !termsNow(shown)) return;
            // Bound to the row that opened it, read now: a suspension, or a row gone or no longer renewing, closes it and
            // sends nothing; terms that moved while it was open are shown again, and only a second press sends.
            const row = all.find((x) => x.id === shown.id);
            if (banned || !row || !row.renewable || !row.renewOn || rowHeld(row.id) || pending.has(row.id)) {
              setConfirmOff(null);
              setOffOutcome(null);
              return;
            }
            if (offTerms(row) !== offTerms(shown)) {
              setConfirmOff(row);
              return;
            }
            void setRenew(row, false).then((r) => {
              if (r === 'done') setConfirmOff(null);
              else setOffOutcome(r);
            });
          }}
        />
        <ConfirmDialog
          overlayId="billing-metal-renew"
          isOpen={dialogRow !== null}
          onOpenChange={(o) => {
            if (o) return;
            setMetalDialog(null);
            setMetalOutcome(null);
          }}
          title={metalDialog?.on ? t('servers.renewOnTitle') : t('subs.offTitle')}
          // Turning on names the term and the price it opened with (what the person approves) and the end date; never a
          // made-up price, term or date (without a price it never opens; without a date the sentence names none).
          body={dialogRenew && dialogRow && metalDialog && (metalDialog.on
            ? metalDialog.price !== null && metalDialog.term !== null
              ? metalDialog.date
                ? t('servers.renewOnBody', { name: metalName(dialogRow), price: cents(metalDialog.price), count: metalDialog.term, date: metalDialog.date })
                : t('servers.renewOnBodyNoDate', { name: metalName(dialogRow), price: cents(metalDialog.price), count: metalDialog.term })
              : null
            : metalDialog.date
              ? t('servers.renewOffBody', { name: metalName(dialogRow), date: metalDialog.date })
              : t('servers.renewOffBodyNoDate', { name: metalName(dialogRow) }))}
          consequences={metalDialog && !metalDialog.on
            ? [holdDays !== null ? t('servers.renewOffHold', { count: holdDays }) : t('servers.renewOffHoldNoDays')]
            : undefined}
          consequenceIcons={['calendar']}
          confirmLabel={metal.running.size > 0
            ? (metalDialog?.on ? t('servers.renewOnWorking') : t('subs.offWorking'))
            : (metalDialog?.on ? t('subs.renewOn') : t('subs.offConfirm'))}
          // Busy while a switch send is out (the dialog sends for its one rental).
          busy={metal.running.size > 0}
          confirmDisabled={rentals.isError}
          {...(rentals.isError ? { confirmDisabledReason: t('servers.failedRentals') } : {})}
          // A send that may have gone through keeps the dialog: it locks on pending and reads back from here.
          outcome={metalOutcome === 'pending'
            ? { kind: 'pending' }
            : metalOutcome
              ? { kind: 'failed', message: metalOutcome === 'rate' ? t('servers.renewTooMany') : metalOutcome === 'moved' ? t('servers.renewPriceMoved') : t('subs.toggleErr') }
              : undefined}
          onCheck={dialogRental
            ? async () => {
                const ok = await metal.checkAgain(dialogRental);
                if (ok) {
                  void rentals.refetch();
                  setMetalDialog(null);
                  setMetalOutcome(null);
                }
                return ok;
              }
            : undefined}
          onConfirm={() => {
            // Bound to the rental that opened it, read now: gone, already at the value, held, its read failing, or a
            // suspension, it closes and sends nothing. Turning on needs the price it showed.
            const want = metalDialog;
            const row = dialogRow;
            if (!want || !row || row.kind !== 'metal' || !row.renew || banned || rentals.isError || row.renew.on === want.on || metalHeld(row)
              || (want.on && (row.renew.priceCents === null || row.renew.termDays === null))) {
              setMetalDialog(null);
              return;
            }
            // A turn-on sends only at the term and price it showed: a read that moved them while it was open shows the
            // new ones and asks again (nothing sent).
            const now = snapOf(row, true);
            if (want.on && (now.price !== want.price || now.term !== want.term || now.date !== want.date)) {
              setMetalDialog(now);
              setMetalOutcome('moved');
              return;
            }
            void setMetal(row, want.on, { quiet: true }).then(({ outcome }) => {
              if (outcome === 'done' || outcome === 'busy') {
                setMetalDialog(null);
                setMetalOutcome(null);
              } else setMetalOutcome(outcome);
            });
          }}
        />
      </Section>
    </>
  );
}
