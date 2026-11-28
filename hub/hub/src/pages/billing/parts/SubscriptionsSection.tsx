// Subscriptions: one row per paid server: plan, server, state, dates, price, auto-renew, and the one action the
// row needs (Pay now / Start it again / Upgrade). Turning auto-renew off asks first; turning it on is one change.
// A change that may have gone through is said in a band with a read-back, never as a plain failure.
// Where this Hub sends no money route (the live terminal, moneyHandoff), auto-renew cannot be changed here: each row
// shows its setting as a word, no switch and no menu item, and the section hands the change to the web Hub.
import {
  Button,
  CellLines,
  ConfirmDialog,
  DataTable,
  EmptyState,
  FaqLink,
  RowNote,
  StatusPill,
  Switch,
  Tag,
  createColumnHelper,
  textWidth,
  useDataView,
  useGo,
  type RowActionEntry,
  type TextMetrics,
  type Tone,
} from '@kit';
import { useEffect, useMemo, useRef, useState } from 'react';
import { type Held, useAutoRenew, usePlans, useSubs } from '../data';
import { anyBusy, subRows, type SubRow } from '../logic';
import { links } from '../links';
import { pageFaq } from '../faq';
import { Band, Flag, Section, type T, say } from './Bits';
import { HoldDismiss } from './HoldDismiss';
import { MoneyHandoff, moneyInWebHub } from './moneyHandoff';
import { renewReasonKey } from './renewReason';
import { moneyActionInline } from './rowMoney';
import s from './parts.module.css';

const col = createColumnHelper<SubRow>();

/** How a row is named in a sentence about it: the plan and the server ("Small n12"). The plan alone names several rows
 *  of an account with two servers on one plan. */
const rowName = (r: SubRow): string => (r.title ? `${r.title} ${r.host}` : r.host);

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

  // A change in flight (setting up, stopping, resuming, upgrading) is read again every 15 s, about ten minutes in all.
  // The count is per change: once nothing is in flight it starts again, so a later change in the same visit is polled too.
  const busy = rows ? anyBusy(rows) : false;
  const [beats, setBeats] = useState(0);
  useEffect(() => {
    if (!busy) setBeats(0);
  }, [busy]);
  useEffect(() => {
    if (!busy || beats >= 40) return;
    const id = setTimeout(() => {
      setBeats((n) => n + 1);
      void subs.refetch();
    }, 15_000);
    return () => clearTimeout(id);
  }, [busy, beats, subs]);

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
      setUnknowns((u) => ({ ...u, [row.id]: rowName(row) }));
      return 'pending';
    }
    setNote({ id: row.id, title: rowName(row), kind: 'failed' });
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
  const columns = useMemo(
    () => [
      col.accessor('title', {
        id: 'plan',
        header: t('col.plan'),
        meta: { pinned: true, width: '14%', minWidth: 130, label: t('col.plan') },
        cell: (c) => <span className={s.planNameCell}>{c.getValue() || t('buy.kicker')}</span>,
      }),
      col.accessor('host', {
        id: 'server',
        header: t('col.server'),
        meta: { width: '16%', minWidth: 140, label: t('col.server'), priority: 1, listWraps: true }, // a flag and a host name whole; in a list row the place keeps its own line
        cell: (c) => (
          // Under the name, where the server is (the subscription's own region); nothing when it names none.
          <CellLines>
            <span className={s.serverCell}>
              <Flag code={c.row.original.country} />
              <bdi className={s.mono}>{c.getValue()}</bdi>
            </span>
            {c.row.original.place && <RowNote>{c.row.original.place}</RowNote>}
          </CellLines>
        ),
      }),
      col.accessor((r) => say(t, r.chip), {
        id: 'state',
        header: t('col.state'),
        meta: {
          width: '14%',
          minWidth: 148, // the longest state pill (Resume failed) and the cell's padding
          label: t('col.state'),
          priority: 1,
          list: 'status',
        },
        cell: (c) => (
          <StatusPill tone={TONE[c.row.original.tone]} dot className={c.row.original.busy ? s.pulseDot : undefined}>
            <span title={say(t, c.row.original.words)}>{c.getValue()}</span>
          </StatusPill>
        ),
      }),
      col.accessor((r) => (r.dates ? say(t, r.dates) : ''), {
        id: 'dates',
        header: t('col.dates'),
        // A sentence ("Runs until Nov 19, 2026, then stops"): room for it in two lines, or the column drops by priority.
        // listWraps: in a list row (a phone) the sentence takes the lines it needs and the row grows, never over the next.
        meta: { width: '18%', minWidth: 170, label: t('col.dates'), priority: 2, listWraps: true }, // 170: the state, server and chip action floors still fit at 1100
        cell: (c) => <span className={s.datesCell}>{c.getValue() || '—'}</span>,
      }),
      col.accessor((r) => r.priceCents ?? -1, {
        id: 'price',
        header: t('col.price'),
        meta: {
          width: '10%',
          // The widest renewal these rows show ("$290.00/yr", "$12.00/Monat") and its tag ("Wechsel geplant"), whole: never
          // cut with an ellipsis. In a list row the price and its tag take the lines they need.
          minWidth: floors.price,
          listWraps: true,
          align: 'end',
          label: t('col.price'),
          // 1: kept over Dates; where both do not fit (1100), Dates drops first and the price stays (a money column).
          priority: 1,
        },
        // What the next renewal charges, for its period (the API's renewal); a server that renews nothing shows its plan's
        // monthly price; a live one whose renewal is not known shows a dash. A scheduled switch or a fall back to monthly
        // adds one short tag under it, so the change still shows where Dates has dropped.
        cell: (c) => {
          const r = c.row.original;
          if (!r.price) return '—';
          return (
            <CellLines>
              <span className={s.money}>{say(t, r.price)}</span>
              {r.priceTag && <Tag tone={r.priceTag === 'monthlyNext' ? 'warn' : 'neutral'}>{t(r.priceTag === 'monthlyNext' ? 'subs.tagMonthlyNext' : 'subs.tagSwitching')}</Tag>}
            </CellLines>
          );
        },
      }),
      col.accessor((r) => (r.renewable ? (r.renewOn ? 'on' : 'off') : ''), {
        id: 'renew',
        header: t('col.renew'),
        meta: { width: '12%', minWidth: 104, label: t('col.renew'), priority: 1, list: false }, // the switch and its On/Off word
        cell: (c) => {
          const r = c.row.original;
          if (!r.renewable) return <span className={s.faint}>—</span>;
          if (handedOff) return r.renewOn ? t('on') : t('off');
          return (
            <Switch
              label={r.renewOn ? t('on') : t('off')}
              aria-label={t('subs.autoRenewFor', { name: rowName(r) })}
              isSelected={r.renewOn}
              isDisabled={banned || pending.has(r.id) || rowHeld(r.id)}
              // A suspension is said here; a held or unknown change is said by its own band above the table.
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
      // Where the money action is the row's inline action (rowMoney), this column is not drawn: it would say it twice.
      ...(moneyActionInline() ? [] : [col.display({
        id: 'action',
        header: () => <span className={s.srOnly}>{t('col.action')}</span>,
        meta: {
          width: '10%',
          minWidth: floors.action, // the widest action these rows show ("Jetzt bezahlen") as a small chip button and the cell's padding
          label: t('col.action'),
          priority: 1,
          list: false,
        },
        cell: (c) => {
          const r = c.row.original;
          // A held server's retry shows Try again (the words every other retry uses), its name saying the rest: Start it again does not fit the action column
          // as a chip button, and the name starts with the visible word.
          const label = r.pay === 'retry' ? t('subs.retry') : t('subs.payNow');
          return (
            <span className={s.rowActions}>
              {r.pay && (
                <Button
                  size="sm"
                  variant="secondary"
                  isDisabled={banned}
                  disabledReason={t('mkt.suspended')}
                  onPress={() => go(links.checkout('pay', { sub: r.id, view: 'wallet' }))}
                  aria-label={
                    r.pay === 'retry'
                      ? t('subs.retryNamed', { title: r.title, host: r.host })
                      : t('subs.payNamed', {
                          action: label,
                          title: r.title,
                          host: r.host,
                        })
                  }
                >
                  {label}
                </Button>
              )}
              {!r.pay && r.upgrade === 'ok' && (
                <Button
                  size="sm"
                  isDisabled={banned}
                  disabledReason={t('mkt.suspended')}
                  onPress={() => go(links.checkout('upgrade', { sub: r.id, view: 'wallet' }))}
                  aria-label={t('up.buttonNamed', { server: r.host })}
                >
                  {t('up.button')}
                </Button>
              )}
              {r.upgrade === 'busy' && <StatusPill tone="info">{t('up.running')}</StatusPill>}
            </span>
          );
        },
      })]),
    ],
    [t, banned, pending, go, rowHeld, handedOff, floors.price, floors.action],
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
    // The row's inline action, where the money action is drawn inline (rowMoney): the first of pay, upgrade and the
    // word for a change under way, as the Actions column orders them. Elsewhere pay and upgrade are ⋯ menu items.
    const inline = moneyActionInline();
    if (r.pay)
      items.push({
        id: 'pay',
        label: r.pay === 'retry' ? t('subs.resumeRetry') : t('subs.payNow'),
        // Inline, a held server's retry shows Try again (the Actions column's words); its name says the rest and holds that word.
        ...(inline ? { inline: true, ...(r.pay === 'retry' ? { label: t('subs.retryNamed', { title: r.title, host: r.host }), short: t('subs.retry') } : {}) } : {}),
        icon: 'wallet',
        isDisabled: banned,
        disabledReason: banned ? t('mkt.suspended') : undefined,
        onAction: () => go(links.checkout('pay', { sub: r.id, view: 'wallet' })),
      });
    if (r.upgrade === 'ok')
      items.push({
        id: 'upgrade',
        label: t('up.button'),
        ...(inline ? { inline: true } : {}),
        icon: 'arrow-up',
        isDisabled: banned,
        disabledReason: banned ? t('mkt.suspended') : undefined,
        onAction: () => go(links.checkout('upgrade', { sub: r.id, view: 'wallet' })),
      });
    // A change under way has no press: its word stands where the action would, off, with what to do as its reason.
    if (inline && r.upgrade === 'busy')
      items.push({ id: 'changing', label: t('up.running'), inline: true, isDisabled: true, disabledReason: t('up.finishing', { server: r.host }), onAction: () => undefined });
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
        onRefresh={refreshAll}
        label={t('subs.heading')}
        view={view}
        columns={columns}
        getRowId={(r) => r.id}
        onRetry={refreshAll}
        actions={menu}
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
        body={
          confirmOff && (
            <>
              <p>
                {confirmOff.dates && confirmOff.dates.v?.date
                  ? t('subs.offBody', {
                      plan: rowName(confirmOff),
                      date: String(confirmOff.dates.v.date),
                    })
                  : t('subs.offBodyNoDate', {
                      plan: rowName(confirmOff),
                    })}
              </p>
              {confirmOff.holdDays !== null && <p className={s.muted}>{t('subs.offHold', { days: confirmOff.holdDays })}</p>}
            </>
          )
        }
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
