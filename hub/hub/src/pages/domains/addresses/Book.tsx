// The one set of parts both places draw: a list's columns and row actions (useAddressBook), and the drawers and questions
// they open (AddressDrawers).
import { CellLines, Link, RowNote, StatusPill, createColumnHelper, useStrings, type RowActionEntry } from '@kit';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ConfirmAsk, type Ask } from './Confirm';
import { CreateDrawer, type CreateAsk } from './Create';
import { EditDrawer } from './Edit';
import { addressLimits } from './limits';
import { shownOf, type Address } from './logic';
import strings from './strings.en.json';
import { useAddressChanges, useRefused } from './use';
import { STATE_TONE, at, createOffText, nameOf, needsPlan, noDomainText, noteOf, opensText, useComputers, useLimitsNow } from './words';

const col = createColumnHelper<Address>();

export interface BookInput {
  /** The page's own computer: its addresses only, so no computer is named and none is picked. */
  readonly computer?: string;
  /** The program that listens on a port of that computer, when the page knows it. */
  readonly appOf?: (port: number) => string | null;
  /** Why nobody reaches that port of it ("Blocked by the firewall"), when the page knows: said instead of "Live". */
  readonly blockedAt?: (port: number) => string | null;
  readonly rows: readonly Address[] | undefined;
  /** The open address by its host name (a page may keep it in its own address; the id never goes there). */
  readonly open: string | null;
  readonly setOpen: (host: string | null) => void;
  readonly create: CreateAsk | null;
  readonly setCreate: (ask: CreateAsk | null) => void;
  /** A create ended with this address: the form closes and the address opens, in one step. */
  readonly onMade: (a: Address) => void;
}

export function useAddressBook({ computer, appOf, blockedAt, rows, open, setOpen, create, setCreate, onMade }: BookInput) {
  const t = useStrings(strings);
  const now = useLimitsNow();
  const changes = useAddressChanges();
  const computers = useComputers();
  const refused = useRefused();
  // The numbers move without this page: another tab, an access key, and the hours that pass.
  addressLimits.use(undefined, { refetchInterval: 60_000 });
  // A wait that ended leaves old numbers ("0 changes left"): read once more.
  const { passed } = now;
  useEffect(() => { if (passed) void addressLimits.invalidate(); }, [passed]);
  const [ask, setAsk] = useState<Ask | null>(null);
  // The open address stays open when its row leaves the list (moved, deleted elsewhere), and one just made opens before a
  // list has it.
  const [pin, setPin] = useState<Address | undefined>(undefined);
  const row = open === null ? undefined : rows?.find((r) => r.host === open);
  useEffect(() => { if (row) setPin(row); }, [row]);
  const current = row ?? (open !== null && pin?.host === open ? pin : undefined);
  const { byId } = computers;

  /** What keeps a live address from opening, when the page knows it. */
  const blockOf = useCallback((a: Address) => (shownOf(a) === 'live' && a.target.protocol !== 'exec' ? blockedAt?.(a.target.port) ?? null : null), [blockedAt]);
  const columns = useMemo(() => [
    col.accessor('host', {
      id: 'address', header: t('col.address'), meta: { pinned: true, minWidth: 264, wraps: true, listWraps: true, list: 'primary', label: t('col.address') },
      cell: (x) => (x.row.original.state === 'live' ? <Link href={x.row.original.url} variant="nav">{x.row.original.host}</Link> : x.row.original.host),
    }),
    // What it opens, then the one sentence a state needs.
    col.display({
      id: 'opens', header: t('col.opens'), meta: { minWidth: 220, wraps: true, listWraps: true, list: 'meta', label: t('col.opens') },
      cell: (x) => {
        const a = x.row.original;
        const what = opensText(t, a.target, a.target.protocol === 'exec' ? null : appOf?.(a.target.port));
        const note = noteOf(t, a, byId);
        const line = !computer && a.computerId ? t('opens.on', { what, name: nameOf(t, byId, a.computerId) }) : what;
        return note ? <CellLines>{line}<RowNote>{note}</RowNote></CellLines> : line;
      },
    }),
    col.accessor(shownOf, {
      id: 'state', header: t('col.state'), meta: { size: 'fit', fitText: (a) => blockOf(a) ?? t(`state.${shownOf(a)}`), fitPad: 24, cut: 'never', list: 'status', label: t('col.state') },
      cell: (x) => {
        const blocked = blockOf(x.row.original);
        if (blocked) return <StatusPill plain dot tone="warn">{blocked}</StatusPill>;
        const s = shownOf(x.row.original);
        return <StatusPill plain dot tone={STATE_TONE[s]}>{t(`state.${s}`)}</StatusPill>;
      },
    }),
  ], [t, computer, appOf, blockOf, byId]);

  const doOn = async (a: Address) => { refused.settle(t('fail.save'), await changes.update.run({ id: a.id, host: a.host, set: { enabled: true } })); };
  const doCancel = async (a: Address) => { refused.settle(t('fail.cancel'), await changes.cancelMove.run({ id: a.id, host: a.host, from: a.move?.from ?? null })); };
  const actions = (a: Address): RowActionEntry[] => {
    const wait = changes.heldOn(a.id) ? t('act.waiting') : changes.running ? t('act.running') : undefined;
    const off = wait ? { isDisabled: true, disabledReason: wait } : {};
    const on = wait ?? (now.changeAt ? t('limit.wait', { at: at(now.changeAt) }) : undefined);
    const state = shownOf(a);
    return [
      { id: 'change', label: t('act.changeName', { host: a.host }), short: t('act.change'), icon: 'pen', rowOpen: true, onAction: () => setOpen(a.host) },
      { id: 'copy', label: t('act.copy', { host: a.host }), icon: 'copy', hover: true, copy: a.url, onAction: () => undefined },
      ...(a.move?.canCancel ? [{ id: 'cancel', label: t('act.cancel'), icon: 'x' as const, ...off, onAction: () => void doCancel(a) }] : []),
      ...(state === 'off' && !a.domainOff ? [{ id: 'on', label: t('act.on'), icon: 'play' as const, ...(on ? { isDisabled: true, disabledReason: on } : {}), onAction: () => void doOn(a) }] : []),
      ...(a.enabled && state !== 'detached' ? [{ id: 'off', label: t('act.off'), icon: 'pause' as const, opens: true, ...off, onAction: () => setAsk({ kind: 'off', a }) }] : []),
      ...(a.computerId ? [{ id: 'detach', label: t('act.detach'), icon: 'computer' as const, opens: true, ...off, onAction: () => setAsk({ kind: 'detach', a }) }] : []),
      '-',
      { id: 'delete', label: t('act.delete'), icon: 'trash', tone: 'danger', opens: true, ...off, onAction: () => setAsk({ kind: 'delete', a }) },
    ];
  };

  /** Why no address can be made now; undefined: one can. */
  const createOff = createOffText(t, now);
  /** Said on the page while no domain takes a new address (a button that is off says it only when asked). */
  const noDomain = noDomainText(t, now.limits?.domains ?? []);
  const noNew = noDomain && rows?.some((r) => r.state === 'live') ? `${noDomain} ${t('need.yoursKeep')}` : noDomain;
  return {
    now, changes, computers, refused, columns, actions, createOff, noNew,
    /** A larger plan would change that. */
    noNewPlan: needsPlan(now.limits?.domains ?? []),
    ask, setAsk, create, setCreate, current, setOpen,
    made: (a: Address) => { setPin(a); onMade(a); },
    /** A drawer is open and shows refusals itself. */
    busyHere: create !== null || current !== undefined,
  };
}
export type AddressBook = ReturnType<typeof useAddressBook>;

export function AddressDrawers({ book }: { book: AddressBook }) {
  const { ask, setAsk, create, setCreate, current, setOpen, changes, computers, refused } = book;
  return (
    <>
      {create ? <CreateDrawer ask={create} changes={changes} computers={computers} onClose={() => setCreate(null)} onMade={book.made} /> : null}
      {current && !create ? (
        <EditDrawer key={current.id} first={current} changes={changes} refused={refused} computers={computers} onClose={() => { refused.clear(); setOpen(null); }} onAsk={(kind, a) => setAsk({ kind, a })} />
      ) : null}
      <ConfirmAsk ask={ask} changes={changes} refused={refused} onClose={() => setAsk(null)} onDeleted={(id) => { if (current?.id === id) setOpen(null); }} />
    </>
  );
}
