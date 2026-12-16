// Subscriptions: one row per paid server: plan, server, state, dates, price, auto-renew, and the one action the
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
  EmptyState,
  FaqLink,
  RowNote,
  StatusPill,
  Switch,
  createColumnHelper,
  textWidth,
  useDataView,
  useGo,
  type RowActionEntry,
  type TextMetrics,
  type Tone,
} from '@kit';
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { type Held, useAutoRenew, usePlans, useSubs } from '../data';
import { anyBusy, displayHost, subRows, type SubRow } from '../logic';
import { links } from '../links';
import { pageFaq } from '../faq';
import { Band, Section, type T, say } from './Bits';
import { HoldDismiss } from './HoldDismiss';
import { MoneyHandoff, moneyInWebHub } from './moneyHandoff';
import { renewReasonKey } from './renewReason';
import { moneyActionInline } from './rowMoney';

const col = createColumnHelper<SubRow>();

/** Web rows are always list rows: line 2 is the plan, the place, the renewal sentence, the price and the auto-renew
 *  setting, in that order (the last three wrap, so the list's field cap keeps them). The terminal keeps its own plan. */
const webMeta = (inTerminal: boolean) => (inTerminal ? {} : { list: 'meta' as const });

/** Keep state labels aligned across subscriptions and bare-metal reservations. */
export function BillingState({ tone, busy, children, labels }: { tone: Tone; busy?: boolean; children: ReactNode; labels?: string[] }) {
  return (
    <StatusPill tone={tone} dot live={busy} columnLabels={labels}>
      {children}
    </StatusPill>
  );
}


/** How a row is named in a sentence about it: the plan and the server ("Plus n12"), or the readable unnamed label. */
const rowName = (r: SubRow, t: T, among?: readonly SubRow[]): string => (r.unnamed ? displayHost(r, t, among) : r.title ? `${r.title} ${r.host}` : r.host);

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
export function subsColumnFloors(rows: readonly SubRow[] | undefined, t: T): { price: number; action: number } {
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
}

export function SubscriptionsSection({ t, banned }: { t: T; banned: boolean }) {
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
    if (!plansNow) void plans.refetch();
  };
  const termsNow = (r: SubRow | null): boolean => readNow && (!r?.termsFromCatalogue || plansNow);

  const rows = useMemo(
    () => (subs.data ? subRows(subs.data.subs, plans.data).map((r) => (r.id in edits ? { ...r, renewOn: edits[r.id] as boolean } : r)) : undefined),
    [subs.data, plans.data, edits],
  );
  // The rows each server is named among: two unnamed servers on one plan add their short ids (displayHost).
  const all = rows;

  // A change in flight (setting up, stopping, resuming, upgrading) is read again every 15 s, about ten minutes in all.
  // The count is per change: once nothing is in flight it starts again, so a later change in the same visit is polled too.
  const busy = rows ? anyBusy(rows) : false;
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
  const floors = useMemo(() => subsColumnFloors(rows, t), [rows, t]);
  const inTerminal = moneyActionInline();
  const columns = useMemo(
    () => [
      col.accessor((r) => displayHost(r, t, all), {
        id: 'server',
        header: t('col.server'),
        meta: { pinned: true, width: '18%', minWidth: 140, label: t('col.server'), priority: 1, wraps: true, listWraps: true },
        cell: (c) => {
          const r = c.row.original;
          const label = displayHost(r, t, all);
          if (!inTerminal) {
            return (
              <CountryFlag code={r.country}>
                {label}
                {!r.place && r.country ? <span className={SR_ONLY}> {r.country.toUpperCase()}</span> : null}
              </CountryFlag>
            );
          }
          return (
            <CellLines>
              <CountryFlag code={r.country}>
                {label}
                {!r.place && r.country ? <span className={SR_ONLY}> {r.country.toUpperCase()}</span> : null}
              </CountryFlag>
              {r.place && <RowNote>{r.place}</RowNote>}
            </CellLines>
          );
        },
      }),
      col.accessor('title', {
        id: 'plan',
        header: t('col.plan'),
        meta: { width: '12%', minWidth: 100, label: t('col.plan'), ...webMeta(inTerminal) },
        cell: (c) => {
          const r = c.row.original;
          if (!inTerminal && r.unnamed && r.title) return null;
          return r.title || t('buy.kicker');
        },
      }),
      ...(!inTerminal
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
            busy={c.row.original.busy}
          >
            {c.getValue()}
          </BillingState>
        ),
      }),
      col.accessor((r) => (r.dates ? say(t, r.dates) : ''), {
        id: 'dates',
        header: t('col.dates'),
        meta: { width: '18%', minWidth: 170, label: t('col.dates'), priority: 2, wraps: true, listWraps: true, ...webMeta(inTerminal) },
        cell: (c) => c.getValue() || (inTerminal ? '—' : null),
      }),
      col.accessor((r) => r.priceCents ?? -1, {
        id: 'price',
        header: t('col.price'),
        meta: {
          width: '10%',
          minWidth: floors.price,
          listWraps: true,
          align: 'end',
          label: t('col.price'),
          priority: 1,
          ...webMeta(inTerminal),
        },
        cell: (c) => {
          const r = c.row.original;
          if (!r.price) return inTerminal ? '—' : null;
          const amount = say(t, r.price);
          if (!r.priceTag) return amount;
          const note = t(r.priceTag === 'monthlyNext' ? 'subs.tagMonthlyNext' : 'subs.tagSwitching');
          return `${amount} · ${note}`;
        },
      }),
      col.accessor((r) => (r.renewable ? (r.renewOn ? 'on' : 'off') : ''), {
        id: 'renew',
        header: t('col.renew'),
        meta: {
          width: '12%',
          minWidth: 104,
          headerWraps: true,
          label: t('col.renew'),
          priority: 1,
          ...(inTerminal ? { list: false as const } : { list: 'meta' as const, listWraps: true }),
        },
        cell: (c) => {
          const r = c.row.original;
          // The web row says the setting in words; the change itself is the ⋯ menu's Turn off / Turn on auto-renew.
          if (!inTerminal) return r.renewable ? t(r.renewOn ? 'subs.renewIsOn' : 'subs.renewIsOff') : null;
          if (!r.renewable) return '—';
          if (handedOff) return r.renewOn ? t('on') : t('off');
          return (
            <Switch
              label={r.renewOn ? t('on') : t('off')}
              aria-label={t('subs.autoRenewFor', { name: rowName(r, t, all) })}
              isSelected={r.renewOn}
              isDisabled={banned || pending.has(r.id) || rowHeld(r.id)}
              {...(banned ? { disabledReason: t('mkt.suspended') } : {})}
              onChange={(on) => {
                if (!on) {
                  setOffOutcome(null);
                  setConfirmOff(r);
                } else void setRenewRef.current(r, true);
              }}
            />
          );
        },
      }),
    ],
    [t, banned, pending, rowHeld, handedOff, floors.price, inTerminal, all],
  );

  // The standard data view: search, the state filter, sort and the URL keys come from the kit, not from this page.
  const view = useDataView<SubRow>({
    rows,
    columns,
    getRowId: (r) => r.id,
    search: ['plan', 'server'],
    filters: [{ id: 'state', label: t('col.state'), value: (r) => say(t, r.chip) }],
    sort: 'plan',
    isLoading: subs.isPending,
    error: subs.isError ? subs.error : undefined,
  });

  const menu = (r: SubRow): RowActionEntry[] => {
    const items: RowActionEntry[] = [];
    // Pay now / Try again stays inline on held rows everywhere; on the web, Upgrade, Change billing term and Auto-renew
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
      const isDisabled = banned || pending.has(r.id) || renew.rowHeld(r.id);
      items.push({
        id: 'renew',
        label: r.renewOn ? t('subs.offConfirm') : t('subs.renewOn'),
        icon: 'reload',
        isDisabled,
        disabledReason: isDisabled
          ? t(renewReasonKey({ banned, unknown: r.id in unknowns, sending: renew.running, held: renew.rowHeld(r.id), locked: pending.has(r.id) }))
          : undefined,
        onAction: () => {
          if (!r.renewOn) void setRenewRef.current(r, true);
          else {
            setOffOutcome(null);
            setConfirmOff(r);
          }
        },
      });
    }
    return items;
  };

  return (
    <Section
      id="subscriptions"
      title={t('subs.heading')}
      description={
        <>
          {t('subs.lede')} <FaqLink item={pageFaq(t).byId.autoRenew}>{t('subs.renewMore')}</FaqLink>
        </>
      }
    >
      {handedOff && rows?.some((r) => r.renewable) ? <MoneyHandoff /> : null}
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
          <strong>{note.title}</strong> {t('subs.toggleErr')}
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
      <DataTable<SubRow>
        bare={!inTerminal && subs.isError && !subs.data && !view.isFiltered}
        onRefresh={refreshAll}
        label={t('subs.heading')}
        view={view}
        columns={columns}
        getRowId={(r) => r.id}
        onRetry={refreshAll}
        actions={menu}
        presentation={inTerminal ? 'auto' : 'list'}
        noViewMenu
        fill={false}
        empty={
          <EmptyState
            size="sm"
            icon="host"
            title={t('noSubs.title')}
            body={t('noSubs.body')}
            action={
              <Button variant="secondary" onPress={() => go(links.plans)}>
                {t('seePlans')}
              </Button>
            }
          />
        }
        countLabel={(n) => t('subs.count', { count: n })}
      />
      <ConfirmDialog
        overlayId="billing-subscription-off"
        isOpen={confirmOff !== null}
        onOpenChange={(o) => {
          if (o) return;
          setConfirmOff(null);
          setOffOutcome(null);
        }}
        title={t('subs.offTitle')}
        body={confirmOff && (confirmOff.dates?.v?.date
          ? t('subs.offBody', { plan: rowName(confirmOff, t, all), date: String(confirmOff.dates.v.date) })
          : t('subs.offBodyNoDate', { plan: rowName(confirmOff, t, all) }))}
        consequences={confirmOff && confirmOff.holdDays !== null ? [t('subs.offHold', { days: confirmOff.holdDays })] : undefined}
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
          const row = rows?.find((x) => x.id === shown.id);
          if (banned || !row || !row.renewable || !row.renewOn) {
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
    </Section>
  );
}
