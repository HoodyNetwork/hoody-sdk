// The one set of parts both places draw: a list's columns and row actions (useAddressBook), and the drawers and questions
// they open (AddressDrawers).
import { computerSel, hostEnv } from '@core';
import { CellLines, ComputerLink, ComputerMark, InfoTip, Link, MarkCell, PixelSign, RowNote, StatusPill, createColumnHelper, openOutside, useCellPlace, useStringParts, useStrings, type RowActionEntry, type Tone } from '@kit';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import { ThingLink } from '../../../kit/thing';
import { links as computerLinks } from '../../computers/links';
import { useLogsEntry } from '../../logs/links';
import { links as scriptLinks } from '../../scripts/links';
import { links } from '../links';
import { Say } from '../parts/Say';
import pageStrings from '../strings.en.json';
import s from './Book.module.css';
import { ConfirmAsk, type Ask } from './Confirm';
import { CreateDrawer, type CreateAsk } from './Create';
import { EditDrawer } from './Edit';
import { Fix } from './Fix';
import { addressLimits } from './limits';
import { shownOf, type Address } from './logic';
import strings from './strings.en.json';
import { useAddressChanges, useRefused } from './use';
import { asleepOn, at, createOffText, detachText, nameOf, needsPlan, noDomainText, noteOf, opensText, saysOf, useComputers, useLimitsNow } from './words';

const col = createColumnHelper<Address>();
/** The longest text the kit's InfoTip takes. */
const TIP_MAX = 200;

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
  const tp = useStringParts(strings);
  const p = useStrings(pageStrings);
  const now = useLimitsNow();
  const changes = useAddressChanges();
  const computers = useComputers();
  const refused = useRefused();
  const logs = useLogsEntry();
  // The numbers move without this page: another tab, an access key, and the hours that pass.
  addressLimits.use(undefined, { refetchInterval: 60_000 });
  // A wait that ended leaves old numbers ("0 changes left"): read once more.
  const { passed } = now;
  useEffect(() => { if (passed) void addressLimits.invalidate(); }, [passed]);
  // "Take off <computer>" names one computer: once the list says the address went to another one, the question closes. What
  // the list said at the press is kept, because it may lack the address (just made, a list cut short) or lag behind the drawer.
  const [asked, setAsked] = useState<(Ask & { readonly listed: string | null | undefined }) | null>(null);
  const listedOn = (id: string): string | null | undefined => rows?.find((r) => r.id === id)?.computerId;
  const setAsk = (next: Ask | null) => setAsked(next && { ...next, listed: listedOn(next.a.id) });
  const nowOn = asked ? listedOn(asked.a.id) : undefined;
  const moved = asked?.kind === 'detach' && nowOn !== undefined && nowOn !== asked.listed && nowOn !== asked.a.computerId;
  const ask = moved ? null : asked;
  useEffect(() => { if (moved) setAsked(null); }, [moved]);
  // The list caught up with the question: from here on any other computer it says is a move.
  const caughtUp = asked !== null && nowOn !== undefined && nowOn === asked.a.computerId && asked.listed !== nowOn;
  useEffect(() => { if (caughtUp) setAsked((x) => x && { ...x, listed: x.a.computerId }); }, [caughtUp]);
  // The open address stays open when its row leaves the list (moved, deleted elsewhere), and one just made opens before a
  // list has it.
  const [pin, setPin] = useState<Address | undefined>(undefined);
  const row = open === null ? undefined : rows?.find((r) => r.host === open);
  useEffect(() => { if (row) setPin(row); }, [row]);
  const current = row ?? (open !== null && pin?.host === open ? pin : undefined);
  const { byId } = computers;

  /** What keeps a live address from opening, when the page knows it. */
  const blockOf = useCallback((a: Address) => (shownOf(a) === 'live' && a.target.protocol !== 'exec' ? blockedAt?.(a.target.port) ?? null : null), [blockedAt]);
  /** Its state in a word: a stopped computer first, then what the page knows of its port. */
  const says = useCallback((a: Address): { readonly word: string; readonly tone: Tone } => {
    const blocked = asleepOn(a, byId) ? null : blockOf(a);
    return blocked ? { word: blocked, tone: 'warn' } : saysOf(t, a, byId);
  }, [t, byId, blockOf]);
  /** The page of all free addresses in a browser: rows as on Addresses, with a sign, and on a phone the state under the name. */
  const browser = hostEnv().browserPage === true;
  const large = browser && !computer;
  /** The state in a row of that page; what it means opens from its word. */
  const stateOf = useCallback((a: Address): ReactElement => {
    const say = says(a);
    const note = noteOf(t, a, byId);
    if (!note) return <Say tone={say.tone} word={say.word} />;
    // A tip is short: Hoody's reason can be long, and stands whole in the opened address.
    const text = note.length <= TIP_MAX ? note : a.frozenReason ? t('note.frozenPlain') : `${note.slice(0, TIP_MAX - 1)}…`;
    return <span className={s.state}><Say tone={say.tone} /><InfoTip text={text} subject={say.word}>{say.word}</InfoTip></span>;
  }, [t, says, byId]);
  /** Why no address can be turned on now, and which one waits for an answer: the columns are made anew only when these change. */
  const waits = changes.running ? t('act.running') : now.changeAt ? t('limit.wait', { at: at(now.changeAt) }) : undefined;
  const heldIds = rows?.filter((r) => changes.heldOn(r.id)).map((r) => r.id).join(' ') ?? '';
  // The column of buttons is there only while a row has one.
  const anyFix = rows?.some((r) => !r.domainOff && (asleepOn(r, byId) !== null || ['off', 'detached', 'frozen'].includes(shownOf(r)))) ?? false;
  const press = useRef({ on: (_: Address): void => undefined, open: (_: Address): void => undefined });
  const fixOf = useCallback((a: Address): ReactElement => (
    <Fix a={a} byId={byId} onOff={heldIds.split(' ').includes(a.id) ? t('act.waiting') : waits} onTurnOn={() => press.current.on(a)} onOpen={() => press.current.open(a)} />
  ), [t, byId, heldIds, waits]);
  const columns = useMemo(() => [
    ...(large ? [col.display({ id: 'mark', meta: { list: 'lead', table: false }, cell: () => <PixelSign name="web" size={24} /> })] : []),
    col.accessor('host', {
      id: 'address', header: t('col.address'), meta: { pinned: true, minWidth: large ? 316 : 264, wraps: true, listWraps: true, list: 'primary', label: t('col.address') },
      cell: function HostCell({ row: { original: a } }) {
        const table = useCellPlace() === 'table';
        // In a phone's row the whole address, on two lines where it is long.
        if (large && !table) return <CellLines>{a.host}</CellLines>;
        const name = a.state === 'live' && !asleepOn(a, byId) ? <Link href={a.url} variant={large || (browser && !table) ? 'plain' : 'nav'}>{a.host}</Link> : a.host;
        if (browser && !table) return <CellLines>{name}</CellLines>;
        return large ? <MarkCell weight="strong" mark={<PixelSign name="web" size={24} />}><span className={s.host}>{name}</span></MarkCell> : <>{name}</>;
      },
    }),
    // What it opens, then the one sentence a state needs.
    col.display({
      id: 'opens', header: t('col.opens'), meta: { minWidth: 220, wraps: true, listWraps: true, list: 'meta', label: t('col.opens') },
      cell: function OpensCell(x) {
        const a = x.row.original;
        const table = useCellPlace() === 'table';
        const words =opensText(t, a.target, a.target.protocol === 'exec' ? null : appOf?.(a.target.port));
        // What it opens leads to the script, or to the programs of its computer (an address knows only its port).
        const c = a.computerId ? byId.get(a.computerId) : undefined;
        const sel = c ? computerSel(c) : '';
        const script = a.target.protocol === 'exec';
        const to = !sel ? null : a.target.protocol === 'exec' ? scriptLinks.script(sel, a.target.path) : computer ? null : computerLinks.programs(sel);
        const what: string | ReactElement = to ? <ThingLink inText sign={false} kind={script ? 'script' : 'program'} name={words} href={to} /> : words;
        if (large && !table) {
          return (
            <span className={s.under}>
              <span>{stateOf(a)}<RowNote>{a.computerId ? t('opens.on', { what: words, name: nameOf(t, byId, a.computerId) }) : words}</RowNote></span>
              {fixOf(a)}
            </span>
          );
        }
        // The computer with its colour, then what is opened on it, on a line of its own in every row. What a state means stands behind its word.
        if (large) {
          const name = a.computerId ? nameOf(t, byId, a.computerId) : null;
          return (
            <span className={s.behind}>
              {name === null ? null : <><ComputerMark color={c?.color ?? null} size="md" /><b>{c ? <ComputerLink name={name} id={c.id} variant="nav" sign={false} /> : name}</b></>}
              <RowNote>{to ? <Link href={to} variant="plain">{words}</Link> : words}</RowNote>
            </span>
          );
        }
        const note = noteOf(t, a, byId);
        const line = !computer && a.computerId ? tp('opens.on', { what, name: c ? <ComputerLink name={c.name} id={c.id} underlined /> : nameOf(t, byId, a.computerId) }) : what;
        // On a phone a computer's own list has the state under the name too: beside it, name and note kept no room.
        if (browser && !table) {
          const say = says(a);
          return <CellLines><StatusPill plain dot tone={say.tone}>{say.word}</StatusPill>{line}{note ? <RowNote>{note}</RowNote> : null}</CellLines>;
        }
        return note ? <CellLines>{line}<RowNote>{note}</RowNote></CellLines> : line;
      },
    }),
    col.accessor(shownOf, {
      id: 'state', header: t('col.state'), meta: { size: 'fit', fitText: (a) => says(a).word, fitPad: 24, cut: 'never', list: browser ? false : 'status', label: t('col.state') },
      cell: (x) => {
        const say = says(x.row.original);
        return large ? stateOf(x.row.original) : <StatusPill plain dot tone={say.tone}>{say.word}</StatusPill>;
      },
    }),
    ...(large && anyFix ? [col.display({ id: 'fix', header: t('col.fix'), meta: { list: false, minWidth: 150, label: t('col.fix') }, cell: (x) => fixOf(x.row.original) })] : []),
  ], [t, tp, computer, appOf, says, byId, browser, large, stateOf, fixOf, anyFix]);

  const doOn = async (a: Address) => { refused.settle(t('fail.save'), await changes.update.run({ id: a.id, host: a.host, set: { enabled: true } })); };
  const doCancel = async (a: Address) => { refused.settle(t('fail.cancel'), await changes.cancelMove.run({ id: a.id, host: a.host, from: a.move?.from ?? null })); };
  useEffect(() => { press.current = { on: (a) => void doOn(a), open: (a) => setOpen(a.host) }; });
  const actions = (a: Address): RowActionEntry[] => {
    const wait = changes.heldOn(a.id) ? t('act.waiting') : changes.running ? t('act.running') : undefined;
    const off = wait ? { isDisabled: true, disabledReason: wait } : {};
    const on = wait ?? (now.changeAt ? t('limit.wait', { at: at(now.changeAt) }) : undefined);
    const state = shownOf(a);
    const on1 = a.computerId ? byId.get(a.computerId) : undefined;
    return [
      { id: 'change', label: t('act.changeName', { host: a.host }), short: t('act.change'), icon: 'pen', rowOpen: true, onAction: () => setOpen(a.host) },
      // The name opens the address too; its own entry says so, as on Addresses.
      ...(large && a.state === 'live' && !asleepOn(a, byId) ? [{ id: 'visit', label: p('adr.visit', { name: a.host }), icon: 'external' as const, hover: true, onAction: () => { openOutside(a.url); } }] : []),
      { id: 'copy', label: t('act.copy', { host: a.host }), icon: 'copy', hover: true, copy: a.url, onAction: () => undefined },
      ...logs(on1 ? { computer: computerSel(on1), host: a.host, from: `${links.addresses}?address=${encodeURIComponent(a.host)}`, ...(a.target.protocol === 'exec' ? {} : { behind: a.target.port }) } : null),
      ...(a.move?.canCancel ? [{ id: 'cancel', label: t('act.cancel'), icon: 'x' as const, ...off, onAction: () => void doCancel(a) }] : []),
      ...(state === 'off' && !a.domainOff ? [{ id: 'on', label: t('act.on'), icon: 'play' as const, ...(on ? { isDisabled: true, disabledReason: on } : {}), onAction: () => void doOn(a) }] : []),
      ...(a.enabled && state !== 'detached' ? [{ id: 'off', label: t('act.off'), icon: 'pause' as const, opens: true, ...off, onAction: () => setAsk({ kind: 'off', a }) }] : []),
      ...(a.computerId ? [{ id: 'detach', label: detachText(t, byId.get(a.computerId)?.name), icon: 'computer' as const, opens: true, ...off, onAction: () => setAsk({ kind: 'detach', a }) }] : []),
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
      <ConfirmAsk ask={ask} computer={ask?.a.computerId ? computers.byId.get(ask.a.computerId)?.name : undefined} changes={changes} refused={refused} onClose={() => setAsk(null)} onDeleted={(id) => { if (current?.id === id) setOpen(null); }} />
    </>
  );
}
