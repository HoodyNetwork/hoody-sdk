// Servers: paid subscriptions first (read only here; Pay now goes to billing), then the servers
// computers can live on with their capacity. A server with no room says so; full ones link to upgrade. The whole
// row opens the server panel; its "N computers" link stays its own way to the computers list. A paid subscription's row
// opens its server's panel too: the servers list never holds a paid subserver (it has no rental), so that row is the
// only way to it.
import { hubLocale, Meter, formatStorage, statusPillMetrics, Button, DataTable, EmptyState, Link, Panel, StatusPill, UpgradeLink, useDataView, createColumnHelper, useSearchParam, useStrings, useContainerNarrow, type RowActionEntry, type TableGroup } from '@kit';
import { links as billingLinks } from '../../billing/links';
import { useMachinesView } from './machinesView';
import { useEffect, useMemo, useState } from 'react';
import { coresText, pickRow, renewsLine, serverCpuKind, serverFull, subOf, subServer, subServerId, subView } from '../logic';
import { links } from '../links';
import { useOut } from './useOut';
import { useServersAi } from '../data';
import { ServerAiFoot } from './ServerAi';
import { roomUpgrade } from './upgrade';
import strings from '../strings.en.json';
import type { Computer, Server, Subscription } from '../types';
import { useServerById } from './ServerDetail.data';
import { factsServer } from './ServerDetail.logic';
import { Flag } from './Bits';
import { ServerDetailDrawer } from './ServerDetail';
import s from './parts.module.css';

const col = createColumnHelper<Server>();
const subCol = createColumnHelper<Subscription>();

const date = (iso: string | null | undefined): string | null => {
  const d = iso ? new Date(iso) : null;
  return d && !isNaN(d.getTime()) ? d.toLocaleDateString(hubLocale(), { day: 'numeric', month: 'short', year: 'numeric' }) : null;
};

const rowKey = (x: Server): string => x.rentalId ?? x.id;
/** A server id as the API writes it (24 hex digits): a `?server=` of that shape names a server by id. */
const SERVER_ID = /^[0-9a-f]{24}$/i;

export function ServersView({
  servers,
  subs,
  computers,
  known,
  loading,
  error,
  onRetry,
}: {
  servers: Server[] | undefined;
  /** settling: a further page is being read (the rows are the last whole read); failed: a page could not be read. */
  subs: { items: Subscription[]; more: boolean; settling?: boolean; failed?: boolean } | undefined;
  computers: Computer[] | undefined;
  /** Whether the computers and subscriptions reads answered last time (a failed re-read keeps older rows). */
  known: { computers: boolean; subs: boolean };
  loading: boolean;
  error: unknown;
  onRetry: () => void;
}) {
  const t = useStrings(strings);
  const narrow = useContainerNarrow(600);
  const out = useOut();
  // Cards or List, shared with the other machine lists (useMachinesView).
  const [present, setPresent] = useMachinesView();
  // The AI footer's read: made only once cards show (a card draws first, its footer fills in), and once per visit.
  // Turned on the first time and left on: switching to List and back never reads again, after a good or a failed
  // read (re-enabling would refetch, since the source's queries are stale at once). Opening the page again reads anew.
  const [aiOn, setAiOn] = useState(false);
  if (!aiOn && present === 'cards' && (servers?.length ?? 0) > 0) setAiOn(true);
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
  // links.server (`?server=<id or name>`): a computer's Overview asks for its server's panel. An id the servers list
  // holds opens at once. Otherwise it waits for the list and every subscription page; then an id opens its row, a name
  // opens the one server that has it (two servers with one name: nothing, never a guess), and an id no row holds is read
  // from the API. A name nothing has opens nothing, and the key is dropped, unless the list showed but a subscription
  // read failed: then it stays until Refresh reaches them. A list that failed drops it, as before.
  const [wantServer, setWantServer] = useSearchParam('server');
  const subsOut = (subs === undefined && known.subs) || !!subs?.settling;
  useEffect(() => {
    if (wantServer === undefined) return;
    const open = (r: Server | undefined) => {
      setWantServer(undefined, { replace: true });
      if (r) setOpenId(rowKey(r));
    };
    const listed = pickRow(servers ?? [], (r) => r.id !== '' && r.id === wantServer);
    if (listed) return open(listed);
    if ((servers === undefined && !error) || subsOut) return;
    const byId = pickRow(rows, (r) => r.id !== '' && r.id === wantServer);
    if (byId) return open(byId);
    const named = rows.filter((r) => r.name !== '' && r.name === wantServer);
    if (named.length) return open(new Set(named.map((r) => r.id)).size === 1 ? pickRow(named, () => true) : undefined);
    if (SERVER_ID.test(wantServer)) {
      setProbe(wantServer);
      return open(undefined);
    }
    if (!error && (!known.subs || subs?.failed)) return;
    open(undefined);
  }, [wantServer, setWantServer, servers, error, subsOut, rows, known.subs, subs?.failed]);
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
  const counts = useMemo(() => {
    const n: Record<string, number> = {};
    for (const c of computers ?? []) if (c.server_id) n[c.server_id] = (n[c.server_id] ?? 0) + 1;
    return n;
  }, [computers]);

  const columns = useMemo(
    () => [
      col.accessor('name', { header: t('srv.col.name'), meta: { pinned: true, label: t('srv.col.name') }, cell: (x) => (
          <span className={s.row}>
            <strong>{x.getValue()}</strong>
            {narrow && serverFull(x.row.original) ? <StatusPill tone="warn">{t('srv.full')}</StatusPill> : null}
          </span>
        ),
      }),
      col.display({
        id: 'place',
        header: t('srv.col.place'),
        meta: { label: t('srv.col.place') },
        cell: (x) => (
          <span className={s.serverLabel}>
            <Flag cc={x.row.original.cc} />
            <span>{x.row.original.place}</span>
          </span>
        ),
      }),
      col.display({
        id: 'plan',
        header: t('srv.col.plan'),
        meta: { width: '132px', label: t('srv.col.plan') },
        cell: (x) => {
          const r = x.row.original;
          if (r.free) return <StatusPill tone="info">{t('srv.free')}</StatusPill>;
          return r.days !== null ? <span>{t('srv.days', { count: r.days })}</span> : <StatusPill>{t('srv.paid')}</StatusPill>;
        },
      }),
      col.display({
        id: 'specs',
        header: t('srv.col.specs'),
        meta: { width: '280px', priority: 4, label: t('srv.col.specs') },
        cell: (x) => {
          const r = x.row.original;
          const parts = [r.cpu !== null ? (serverCpuKind(r) === 'unknown' ? t('srv.cpu', { count: r.cpu }) : coresText(r.cpu, serverCpuKind(r), t)) : null, r.ram !== null ? t('srv.ram', { size: formatStorage(r.ram) }) : null, r.disk !== null ? t('srv.disk', { size: formatStorage(r.disk) }) : null].filter(Boolean);
          return <span>{parts.join(' · ') || '—'}</span>;
        },
      }),
      col.display({
        id: 'capacity',
        header: t('srv.col.capacity'),
        // Labelled on a card or list row, where no header names a bare "—" or "3 of 8".
        meta: { width: '180px', label: t('srv.col.capacity'), listLabel: true },
        cell: (x) => {
          const r = x.row.original;
          if (!r.cap) return <span className={s.faint}>—</span>;
          const left = Math.max(0, r.cap.max - r.cap.used);
          const full = serverFull(r);
          const near = !full && r.cap.max > 0 && r.cap.used / r.cap.max >= 0.75;
          const why = full ? t('srv.capFull') : near ? t('srv.capNear', { count: left }) : undefined;
          return (
            <span className={s.usageBars} title={why}>
              <Meter value={(r.cap.used / Math.max(1, r.cap.max)) * 100} label={t('srv.capOf', { used: r.cap.used, max: r.cap.max })} />
              <span className={`${s.mono} ${full || near ? s.warnText : ''}`}>{t('srv.capOf', { used: r.cap.used, max: r.cap.max })}</span>
            </span>
          );
        },
      }),
      col.display({
        id: 'computers',
        header: t('srv.col.computers'),
        meta: { width: '120px', align: 'end', label: t('srv.col.computers') },
        cell: (x) => (
          <Link variant="nav" href={`/computers?server=${encodeURIComponent(x.row.original.id)}`}>{t('srv.computers', { count: counts[x.row.original.id] ?? 0 })} {t('nav.more')}</Link>
        ),
      }),
      col.display({
        id: 'action',
        header: t('srv.col.action'),
        // Quiet on a free slice, near from 75 % of its room, full when full. On a card it is
        // the AI footer's last cell, so not a kit foot cell. 152: the near/full chip (112 px, 122 on a coarse
        // pointer) and the cell's padding.
        meta: { width: '152px', align: 'end', list: false, card: false, label: t('srv.col.action') },
        cell: (x) => {
          const u = roomUpgrade(x.row.original, serverFull(x.row.original));
          return <UpgradeLink available={u.available} prominence={u.prominence} href={billingLinks.plans} label={t('srv.upgrade')} />;
        },
      }),
      col.display({
        id: 'ai',
        header: t('srv.col.ai'),
        // Cards only: the server's AI lanes in the card footer.
        meta: { list: false, table: false, card: 'foot', label: t('srv.col.ai') },
        // One upgrade per card: the AI one only where the room one does not show.
        cell: (x) => <ServerAiFoot id={x.row.original.id} read={aiRead} room={roomUpgrade(x.row.original, serverFull(x.row.original))} />,
      }),
    ],
    [t, counts, narrow, aiRead],
  );

  const subColumns = useMemo(
    () => [
      subCol.display({ id: 'plan', header: t('srv.sub.plan'), meta: { pinned: true, label: t('srv.sub.plan') }, cell: (x) => <strong>{x.row.original.plan?.title ?? x.row.original.server_name ?? ''}</strong> }),
      subCol.display({
        id: 'state',
        header: t('srv.sub.state'),
        // State and Renews are as wide as their words (not 220 + 200 px), so Renews stays beside Plan on a small screen.
        // Its list role: where Plan, State and Renews do not fit (a phone), the rows become list rows with the state whole
        // on the first line, never cut in a narrow column.
        meta: { size: 'fit', fitMetrics: statusPillMetrics(true), fitText: (r: Subscription) => t(`sub.${subView(r).key}`, { date: date(r.delete_at) ?? '' }), label: t('srv.sub.state'), list: 'status' },
        cell: (x) => {
          const v = subView(x.row.original);
          return <StatusPill tone={v.tone} dot>{t(`sub.${v.key}`, { date: date(x.row.original.delete_at) ?? '' })}</StatusPill>;
        },
      }),
      subCol.display({
        id: 'renews',
        header: t('srv.sub.renews'),
        meta: {
          size: 'fit',
          priority: 3,
          fitText: (r: Subscription) => {
            const d = date(r.paid_through);
            if (!d) return '—';
            const w = renewsLine(r, d);
            return t(w.k, w.v);
          },
          label: t('srv.sub.renews'),
        },
        cell: (x) => {
          const r = x.row.original;
          const d = date(r.paid_through);
          if (!d) return <span className={s.faint}>—</span>;
          const w = renewsLine(r, d);
          return <span>{t(w.k, w.v)}</span>;
        },
      }),
    ],
    [t],
  );
  // Pay now is the owed subscription's own row action: the kit draws it inline in every presentation, phone
  // list included, instead of a column of its own that the list left out. A row whose subscription names its server
  // opens that server's panel (the row's own open); one that names none yet (being set up) or has none to open (closed,
  // deleted, never delivered) opens nothing.
  const subActions = useMemo(() => {
    const openServerOf = (r: Server) => setOpenId(rowKey(r));
    return (x: Subscription): RowActionEntry[] => {
      const sid = subServerId(x);
      const target = sid ? pickRow(rows, (r) => r.id === sid) : undefined;
      return [
        ...(target ? [{ id: 'open', label: t('srv.sub.open', { name: target.name }), rowOpen: true as const, onAction: () => openServerOf(target) }] : []),
        ...(subView(x).pay && out.has.buy ? [{ id: 'pay', label: t('sub.payNow'), inline: true, onAction: () => out.pay(x.id, links.servers) }] : []),
      ];
    };
  }, [t, out, rows]);

  // A paid subscription names a server to open: the servers list (rentals and free slices) is then not all there is.
  const paidPlaced = (subs?.items ?? []).some((x) => subServer(x) !== null);

  const groups = useMemo<TableGroup[]>(
    () => [
      { id: 'free', label: t('srv.group.free') },
      { id: 'subserver', label: t('srv.group.subserver') },
      { id: 'metal', label: t('srv.group.metal') },
      { id: 'other', label: t('srv.group.other') },
    ],
    [t],
  );

  const view = useDataView<Server>({
    rows: servers,
    columns,
    getRowId: rowKey,
    isLoading: loading,
    error,
    search: ['name', 'place'],
    sort: 'name',
    param: 's',
  });

  return (
    <div className={s.stack}>
      {subs && subs.items.length ? (
        <Panel title={t('srv.subs')} flush notice={subs.more ? t('srv.subsMore') : undefined}>
          <DataTable
            label={t('srv.subs')}
            data={subs.items}
            columns={subColumns}
            getRowId={(x) => x.id}
            actions={subActions}
            fill={false}
            bare
            noViewMenu
          />
        </Panel>
      ) : null}
      <DataTable
        label={t('srv.title')}
        countLabel={(n) => t('count.servers', { count: n })}
        view={view}
        columns={columns}
        onRetry={onRetry}
        onRefresh={onRetry}
        search={t('srv.search')}
        onRowAction={(r) => setOpenId(rowKey(r))}
        presentation={present === 'cards' ? 'cards' : 'auto'}
        cardShape="rail"
        groupBy={(r) => r.kind ?? 'other'}
        groups={groups}
        presentChoice={{ value: present, onChange: setPresent }}
        fill={false}
        empty={
          // With a paid server in Subscriptions, "no servers" would be wrong: this list is the rented and free ones.
          <EmptyState icon="server" title={t(paidPlaced ? 'srv.emptyPaid' : 'srv.empty')} body={t(paidPlaced ? 'srv.emptyPaidBody' : 'srv.emptyBody')} action={out.has.market ? <Button onPress={() => out.market()}>{t('srv.browse')}</Button> : undefined} />
        }
        noViewMenu
      />
      {rows.filter((r) => rowKey(r) === openId).slice(0, 1).map((r) => (
        <ServerDetailDrawer
          key={rowKey(r)}
          server={r}
          {...(r.rentalId ? { rentalId: r.rentalId } : {})}
          computers={known.computers ? computers : undefined}
          // Not known while a page is being read, or when a page failed and this server's subscription was not among the
          // rest: the panel then says its subscription is unknown, never that it has none.
          subs={known.subs && subs && !subs.settling && (!subs.failed || subOf(r, subs.items)) ? subs.items : undefined}
          isOpen
          onOpenChange={(o) => !o && setOpenId(null)}
        />
      ))}
    </div>
  );
}
