import { FreePlanAvailability } from '@kit';
// One inventory of servers and their subscriptions. The open panel keeps the exact rental identity.
// A subscription without an openable server retains its own status and any eligible Pay now action.
import { serverFragment } from '@core';
import { artServer, Band, Button, DataTable, Drawing, EmptyState, errorSentence, useDataView, createColumnHelper, useErrorInfo, useSearchParam, useStrings, type RowActionEntry } from '@kit';
import { useMachinesView } from './machinesView';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { pickRow, subOf, subServer, subView } from '../logic';
import { links } from '../links';
import { useOut } from './useOut';
import { usePlaceServers, useServersAi } from '../data';
import { AiUse, Billing, Identity, Location, Machines, ServerCard, Specs, type ListRead } from './servers/ServerCard';
import { inventory, type Entry } from './servers/inventory';
import copy from './servers/Servers.strings.en.json';
import detail from './ServerDetail.strings.en.json';
import strings from '../strings.en.json';
import type { Computer, Server, Subscription } from '../types';
import { useServerById } from './ServerDetail.data';
import { factsServer } from './ServerDetail.logic';
import { ServerDetailDrawer } from './ServerDetail';
import s from './servers/servers.module.css';

const col = createColumnHelper<Entry>();
const rowKey = (x: Server): string => x.rentalId ?? x.id;
/** A server id as the API writes it (24 hex digits): a `?server=` of that shape names a server by id. */
const SERVER_ID = /^[0-9a-f]{24}$/i;

export function ServersView({
  servers,
  subs,
  subsError,
  computers,
  read = 'partial',
  everyone,
  sure = false,
  known,
  loading,
  error,
  onRetry,
  zero,
}: {
  servers: Server[] | undefined;
  /** settling: a further page is being read (the rows are the last whole read); failed: a page could not be read. */
  subs: { items: Subscription[]; more: boolean; settling?: boolean; failed?: boolean } | undefined;
  /** What the failed subscriptions read answered (`known.subs` false, or `subs.failed`), for the table's Details. */
  subsError?: unknown;
  /** The realm's computers read so far. */
  computers: Computer[] | undefined;
  /** How far `computers` was read; absent: not known, and no exact number is said of it. */
  read?: ListRead;
  /** Every computer of the account, from a list read to its end; absent: not known. */
  everyone?: readonly Computer[] | undefined;
  /** `everyone` fit one page (ServerDetail): only then does the question before a reboot state its number as the whole one. */
  sure?: boolean;
  /** Whether the computers and subscriptions reads answered last time (a failed re-read keeps older rows). */
  known: { computers: boolean; subs: boolean };
  loading: boolean;
  error: unknown;
  onRetry: () => void;
  /** An account with no server at all: the page's zero state, in the empty table's place. */
  zero?: ReactNode;
}) {
  const t = useStrings(strings);
  const local = useStrings(copy);
  const sd = useStrings(detail);
  const out = useOut();
  // Cards or List, shared with the other machine lists (useMachinesView).
  const [present, setPresent] = useMachinesView();
  // The AI footer's read: made only once cards show (a card draws first, its footer fills in), and once per visit.
  // Turned on the first time and left on: switching to List and back never reads again, after a good or a failed
  // read (re-enabling would refetch, since the source's queries are stale at once). Opening the page again reads anew.
  const [aiOn, setAiOn] = useState(false);
  if (!aiOn && present === 'cards' && ((servers?.length ?? 0) > 0 || subs?.items.some((x) => subServer(x) !== null))) setAiOn(true);
  const ai = useServersAi(aiOn);
  const aiRead = useMemo(() => ({ data: ai.data, error: ai.error }), [ai.data, ai.error]);
  // The open row, in this view only: an id never goes into the URL. The list keeps rental history, so one server can
  // have several rows: a row is its rental (the server id only when the answer gives no rental id).
  const [openId, setOpenId] = useState<string | null>(null);
  // A server a `?server=<id>` link named that no row holds, read by its id (useServerById) and kept as a row once found.
  const [probe, setProbe] = useState<string | null>(null);
  const [linked, setLinked] = useState<Server | null>(null);
  const probed = useServerById(probe ?? '', probe !== null);
  // The servers a panel can open: the list's rows, then each paid subscription's server the list does not hold (its row
  // made from the subscription, logic.ts subServer; none for a closed one), then a linked server, once per server.
  const rows = useMemo(() => {
    const out = [...(servers ?? [])];
    for (const r of [...(subs?.items ?? []).map(subServer), linked]) if (r && !out.some((o) => o.id === r.id)) out.push(r);
    return out;
  }, [servers, subs, linked]);
  // A legacy name needs a complete inventory to prove uniqueness. Once paging stops, a
  // missing total, cap or failure means we cannot safely resolve it. ID links can still probe.
  const [unresolved, setUnresolved] = useState(false);
  const [wantServer, setWantServer] = useSearchParam('server');
  const subsOut = (subs === undefined && known.subs) || !!subs?.settling;
  useEffect(() => {
    if (wantServer === undefined) return;
    const open = (r: Server | undefined) => {
      setUnresolved(!r && !SERVER_ID.test(wantServer));
      setWantServer(undefined, { replace: true });
      if (r) setOpenId(rowKey(r));
    };
    const listed = pickRow(servers ?? [], (r) => r.id !== '' && r.id === wantServer);
    if (listed) return open(listed);
    if ((servers === undefined && !error) || subsOut) return;
    const byId = pickRow(rows, (r) => r.id !== '' && r.id === wantServer);
    if (byId) return open(byId);
    if (SERVER_ID.test(wantServer)) {
      setProbe(wantServer);
      return open(undefined);
    }
    if (error || !known.subs || subs?.failed || subs?.more) return open(undefined);
    const named = rows.filter((r) => r.id !== '' && r.name !== '' && r.name === wantServer);
    open(new Set(named.map((r) => r.id)).size === 1 ? pickRow(named, () => true) : undefined);
  }, [wantServer, setWantServer, servers, error, subsOut, rows, known.subs, subs?.failed, subs?.more]);
  // The linked server's answer: about that id, it becomes a row and opens; not found, refused or failed, nothing opens.
  useEffect(() => {
    if (probe === null || probed.isPending) return;
    if (probed.data) {
      const r = factsServer(probed.data);
      setLinked(r);
      setOpenId(rowKey(r));
    }
    setProbe(null);
  }, [probe, probed.isPending, probed.data]);
  // Capacity is a reading, independent of the number of computers visible in this realm.
  const place = usePlaceServers();
  const entries = useMemo(() => inventory(rows, subs?.items ?? [], known.computers ? computers : undefined, place.data, everyone),
    [rows, subs, known.computers, computers, place.data, everyone]);
  const selected = rows.find((r) => rowKey(r) === openId);
  const shown = selected && entries.find((e) => e.server === selected)?.shown;
  const open = useCallback((server: Server) => { setUnresolved(false); setOpenId(rowKey(server)); }, []);
  const columns = useMemo(
    () => [
      col.accessor('name', {
        header: t('srv.col.name'),
        meta: { pinned: true, minWidth: 160, label: t('srv.col.name'), list: 'primary', wraps: true, listWraps: true },
        cell: ({ row }) => <Identity entry={row.original} onOpen={open} />,
      }),
      col.accessor('place', {
        header: t('srv.col.place'),
        meta: { minWidth: 126, priority: 3, label: t('srv.col.place'), list: false, wraps: true },
        cell: ({ row }) => <Location entry={row.original} />,
      }),
      col.display({
        id: 'specs', header: t('srv.col.specs'),
        meta: { minWidth: 214, priority: 4, label: t('srv.col.specs'), list: false, wraps: true },
        cell: ({ row }) => <Specs entry={row.original} />,
      }),
      col.accessor((r) => r.machines?.length, {
        id: 'computers', header: t('srv.col.computers'),
        meta: { minWidth: 236, priority: 2, label: t('srv.col.computers'), list: false, wraps: true },
        cell: ({ row }) => <Machines entry={row.original} read={read} />,
      }),
      col.display({
        id: 'renews', header: t('srv.sub.renews'),
        meta: { minWidth: 253, priority: 1, label: t('srv.sub.renews'), list: false, wraps: true },
        cell: ({ row }) => <Billing entry={row.original} />,
      }),
      col.display({
        id: 'summary', header: t('srv.title'),
        meta: { table: false, list: 'meta', listWraps: true, label: t('srv.title') },
        cell: ({ row: { original: entry } }) => (
          <div className={s.compact}>
            <Location entry={entry} />
            <Specs entry={entry} />
            <Machines entry={entry} read={read} />
            <Billing entry={entry} />
          </div>
        ),
      }),
      // The cards' footer. The web draws it in the page's own card (cardRender below); a terminal draws a card as a row
      // of these columns and takes it from here.
      col.display({
        id: 'ai', header: t('srv.col.ai'),
        meta: { table: false, list: false, card: 'foot', label: t('srv.col.ai') },
        cell: ({ row }) => <AiUse entry={row.original} ai={aiRead} />,
      }),
    ],
    [t, open, aiRead, read],
  );
  const actions = (entry: Entry): RowActionEntry[] => {
    const result: RowActionEntry[] = [];
    const { server, sub } = entry;
    if (server) result.push({ id: 'open', label: t('srv.sub.open', { name: entry.name }), rowOpen: true, onAction: () => open(server) });
    if (sub && subView(sub).pay && out.has.buy) {
      result.push({ id: 'pay', label: t('sub.payNow'), inline: true, onAction: () => out.pay(sub.id, links.servers) });
    } else if (sub && subView(sub).key === 'stResumeFailed' && out.has.buy) {
      // Paid, but its start did not complete: the same step as Billing's Start it again, which charges nothing.
      result.push({ id: 'start-again', label: sd('sd.startAgain'), inline: true, onAction: () => out.pay(sub.id, links.servers) });
    }
    return result;
  };
  const kinds = useMemo(() => {
    const present = new Set(entries.map((r) => r.kind));
    return (['free', 'subserver', 'metal', 'other'] as const)
      .filter((value) => present.has(value))
      .map((value) => ({ value, label: t(`srv.group.${value}`) }));
  }, [entries, t]);
  const subscriptionsOnly = !servers?.length && entries.length > 0 && entries.every((r) => r.sub);
  const includesPlans = entries.some((r) => !r.server);
  // Why the list was not read, in words: a Band with its own text leaves the error's sentence out.
  const errorInfo = useErrorInfo(error);
  const why = errorInfo ? errorSentence(errorInfo) : null;
  const empty = entries.length === 0;
  const waiting = empty && (loading || subsOut) && !error;
  // No row, and the subscriptions were not read: "no servers yet" would be a guess, so the table says its read failed.
  const subsUnread = empty && !waiting && (!known.subs || !!subs?.failed);
  const view = useDataView<Entry>({
    rows: waiting ? undefined : entries,
    columns,
    getRowId: (r) => r.key,
    isLoading: waiting,
    // A failed read brings its answer with it; were it ever missing, the table still says that the read failed.
    error: empty ? (error ?? (subsUnread ? subsError ?? { outcome: 'failed' } : undefined)) : undefined,
    search: (r) => [r.name, r.place, serverFragment(r.sub?.plan?.title), t(`srv.group.${r.kind}`)],
    filters: kinds.length > 1 ? [{ id: 'type', kind: 'multi', label: local('type'), value: (r) => r.kind, options: kinds }] : [],
    pageSize: 24,
    param: 's',
  });

  return (
    <div className={s.workspace}>
      {unresolved && <Band>{local('unresolvedLink')}</Band>}
      {!!error && !empty && (
        <Band tone="warn" size="table" error={error} actions={<Button size="sm" onPress={onRetry}>{t('desktop.tryAgain')}</Button>}>{why ? `${local('serversFailed')}: ${why}` : local('serversFailed')}</Band>
      )}
      {(!known.subs || subs?.more) && !empty ? (
        !known.subs || subs?.failed ? (
          // Says why and reads again; with the servers' own notice above it, the one Try again there reads both.
          <Band tone="warn" size="table" error={subsError ?? { outcome: 'failed' }} actions={error ? undefined : <Button size="sm" onPress={onRetry}>{t('desktop.tryAgain')}</Button>}>{local('partial')}</Band>
        ) : <Band>{t('srv.subsMore')}</Band>
      ) : null}
      {empty && zero ? zero : <DataTable
        label={t(subscriptionsOnly ? 'srv.subs' : 'srv.title')}
        countLabel={(count) => includesPlans ? local('items', { count }) : t('count.servers', { count })}
        view={view}
        columns={columns}
        onRetry={onRetry}
        onRefresh={onRetry}
        search={t('srv.search')}
        onRowAction={false}
        actions={actions}
        presentation={present === 'cards' ? 'cards' : 'auto'}
        cardRender={(entry, { menu }) => <ServerCard entry={entry} actions={menu} ai={aiRead} onOpen={open} read={read} />}
        presentChoice={{ value: present, onChange: setPresent }}
        fill={false}
        errorBody={subsUnread && !error ? local('partial') : undefined}
        empty={<EmptyState icon="server" picture={<Drawing art={artServer} />} title={t('srv.empty')} body={t('srv.emptyBody')} />}
        noViewMenu
      />}
      {empty && !zero && !waiting && !error && known.subs && !subs?.failed && (
        // Rent a server is the page's own button, at the top: it is not offered a second time here.
        <FreePlanAvailability compact />
      )}
      {selected && (
        <ServerDetailDrawer
          key={rowKey(selected)}
          server={shown ? { ...selected, shown } : selected}
          {...(selected.rentalId ? { rentalId: selected.rentalId } : {})}
          computers={known.computers ? computers : undefined}
          whole={read === 'whole'}
          everyone={everyone}
          sure={sure}
          // Not known while a page is being read, or when a page failed and this server's subscription was not among the
          // rest: the panel then says its subscription is unknown, never that it has none.
          subs={known.subs && subs && !subs.settling && (!subs.failed || subOf(selected, subs.items)) ? subs.items : undefined}
          isOpen
          onOpenChange={(o) => !o && setOpenId(null)}
        />
      )}
    </div>
  );
}
