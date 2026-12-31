// The Tunnels page: what is connected to the selected computer right now, read from its tunnel program.
// A list/detail page in side mode: a row list grouped by connected device session, where selecting a row opens a
// flat inspector beside it. States precede the list: no computer, computer stopped, overview unreadable, program
// not installed, program stopped, read failed, or not allowed. Stale refresh warnings sit once in the page banner.
import { handleOfSel, hostEnv, useAgentScopeFacts, useCan } from '@core';
import {
  AddressText,
  AgentHint,
  BackButton,
  Band,
  Button,
  ComputerRequired,
  ConfirmDialog,
  DataTable,
  ComputerReads,
  Drawing,
  EmptyState,
  Faq,
  FaqLink,
  ComputerLink,
  Icon,
  IconButton,
  LinkedComputerPage,
  ListDetailPage,
  MarkCell,
  PixelSign,
  Skeleton,
  Stack,
  StatusPill,
  Tag,
  TextButton,
  When,
  artTunnel,
  byLocale,
  createColumnHelper,
  followPageLink,
  formatRelative,
  useDataView,
  useDrawerParam,
  useGo,
  useLinkedComputer,
  usePageLink,
  useSearchParam,
  useStringParts,
  useStrings,
  useWindow,
  type ComputerReadFailure,
  type PageLink,
  type ReadWords,
  type RowActionEntry,
  type TableGroup,
} from '@kit';
import { Area, LookPage, PageLead } from '@kit/look';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { portViewPath } from '../board/links';
import { addressOf as reachedAt, usePortEntries, usePortLogs } from './entries';
import { links as computersLinks } from '../computers/links';
import { links as keysLinks } from '../keys/links';
import { firstSeen, keepSeen, useComputer, useTunnels } from './data';
import { useDisconnect, type SessionDisconnect } from './disconnect';
import { pageFaq } from './faq';
import { RECONNECTING, failOf, hostPort, joinRows, maskIp, portOf, shortSession, stillListed, type DisconnectState, type Joined, type TunnelRow } from './logic';
import { Detail } from './parts/Detail';
import { Groups, type Group } from './parts/Groups';
import { Setup } from './parts/Setup';
import s from './parts/Tunnels.module.css';
import { openRow, placeKey } from './setup';
import strings from './strings.en.json';

const col = createColumnHelper<TunnelRow>();
/** A place on another page: inside this Hub its exact place, else the page itself. */
const follow = (link: PageLink, path: string, go: (to: string) => void) => (link.kind === 'hub' ? go(path) : followPageLink(link, go));
const listFmt = byLocale((l) => new Intl.ListFormat(l, { type: 'conjunction' }));
const clockFmt = byLocale((l) => new Intl.DateTimeFormat(l, { timeStyle: 'short' }));
/** Format a timestamp as localized hours and minutes. */
export const clock = (ms: number): string => clockFmt().format(new Date(ms));

/** A link that names its computer (`?computer=`) shows that one first: Disconnect acts on the computer shown. */
export default function TunnelsPage() {
  const t = useStrings(strings);
  const link = useLinkedComputer();
  return link ? <LinkedComputerPage link={link} header={{ title: t('title'), subtitle: t('subtitle.none') }} /> : <Tunnels />;
}

function Tunnels() {
  const t = useStrings(strings);
  const { items, byId } = pageFaq(t);
  const go = useGo();
  const computer = useComputer();
  const agentFacts = useAgentScopeFacts();
  const [agentOpen, setAgentOpen] = useWindow('tunnels-agent');
  const c = computer.data;
  const target = computer.target;
  const on = !!c && c.running;
  const r = useTunnels(on, c?.id ?? '');
  // The connection address is for account sessions only; a shared-access session never sees it.
  const showPeer = useCan('account');
  const computersLink = usePageLink('computers');
  const boardLink = usePageLink('board');
  const logsOf = usePortLogs();
  const keysLink = usePageLink('keys');
  const [setupParam, openSetup, closeSetup] = useDrawerParam('setup');
  const setupOpen = setupParam !== undefined;
  const [sortParam] = useSearchParam('sort');
  const portDesc = sortParam === '-port';

  const running = on && r.overview.data === 'running';
  const cid = c?.id ?? '';
  // The last complete read (all three answered and parsed), never a mix of a newer read with older ones.
  const snap = r.snap;
  // Disconnect: each session's state on this computer, and what the confirm asks about: the session, on the
  // computer it was asked on (another computer shown closes it), and for Disconnect again the hold it frees.
  const disc = useDisconnect({ computer: cid, target, snap: running ? snap : null, refresh: r.refresh });
  const [ask, setAsk] = useState<{ computer: string; id: string; hold?: string } | null>(null);
  // The program stopping closes it too, and so does a snapshot that does not positively list the session (a restart,
  // it closed elsewhere, or a list cut at its bound that cannot tell): there is nothing known to disconnect. One being
  // sent keeps the dialog for its answer.
  const askable = (a: { id: string }): boolean => running && !!snap && stillListed(a.id, snap.tunnels, snap.bindings) === true;
  useEffect(() => {
    setAsk((a) => (a && (a.computer !== cid || (!askable(a) && disc.of(a.id).state !== 'sending')) ? null : a));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- disc is read at the change, not a reason to run again
  }, [cid, running, snap]);
  const asked = ask && ask.computer === cid && (askable(ask) || disc.of(ask.id).state === 'sending') ? ask : null;
  const joined: Joined | undefined = useMemo(() => (running && snap ? joinRows(snap.tunnels, snap.sessions, snap.bindings.list) : undefined), [running, snap]);
  // A place that came back forgets when it dropped (data.pure.ts keepSeen). Only whole lists say so: one cut at its bound,
  // or without the bindings, calls nothing reconnecting.
  useEffect(() => {
    if (joined && snap?.tunnels.full && snap.bindings.list) keepSeen(cid, new Set(joined.rows.filter((row) => row.reconnecting).map((row) => row.id)));
  }, [joined, snap, cid]);
  const readError = r.tunnels.error ?? r.sessions.error ?? r.bindings.error ?? null;
  const fail = readError ? failOf(readError) : null;
  const handle = c?.handle ?? '';
  // Places that appear after the Setup panel opened are marked New, until the computer changes. The baseline is
  // what was shown when it opened, or nothing when the program was stopped (nothing connected); a place keeps its key
  // (session + bind id) while it reconnects, so a drop or a resume never reads as new.
  const [before, setBefore] = useState<{ cid: string; ids: ReadonlySet<string> } | null>(null);
  const programStopped = r.overview.data === 'stopped';
  useEffect(() => {
    if (!setupOpen || before?.cid === cid) return;
    if (joined) setBefore({ cid, ids: new Set(joined.rows.map(placeKey)) });
    else if (programStopped) setBefore({ cid, ids: new Set() });
  }, [setupOpen, joined, programStopped, before, cid]);
  const marks = before?.cid === cid ? before.ids : null;
  const usedPorts = joined ? joined.rows.flatMap((x) => (x.port !== null && x.kind !== 'idle' ? [{ port: x.port, kind: x.kind, addr: x.addr ?? null, key: placeKey(x), away: x.reconnecting }] : [])) : programStopped ? [] : null;

  // A session's disconnect state as a dot+word status pill (group header or reconnecting row); none when idle.
  const discPill = (state: DisconnectState, notSent?: boolean, tip?: string): ReactNode =>
    state === 'sending' || state === 'closing' ? (
      <StatusPill tone="warn" dot {...(tip ? { tip } : {})}>{t('disc.closing')}</StatusPill>
    ) : state === 'still' ? (
      <StatusPill tone="warn" {...(tip ? { tip } : {})}>{t('disc.still')}</StatusPill>
    ) : state === 'pending' ? (
      <StatusPill tone="neutral" {...(tip ? { tip } : {})}>{t('disc.pending')}</StatusPill>
    ) : state === 'already' ? (
      <StatusPill tone="neutral" {...(tip ? { tip } : {})}>{t('disc.already')}</StatusPill>
    ) : state === 'failed' && notSent ? (
      <StatusPill tone="warn" {...(tip ? { tip } : {})}>{t('disc.notSent')}</StatusPill>
    ) : state === 'failed' ? (
      <StatusPill tone="danger" {...(tip ? { tip } : {})}>{t('disc.failed')}</StatusPill>
    ) : null;
  const pillOf = (d: SessionDisconnect, tip?: string): ReactNode => discPill(d.state, d.notSent, tip);

  // The disconnect state of each session with a reconnecting row (its pill shows in the row: such a session has no group
  // row). The columns follow the states by their text, not by a fresh object each render.
  const heldStates: Record<string, { state: DisconnectState; notSent: boolean }> = {};
  for (const row of joined?.rows ?? []) {
    if (!row.reconnecting || !row.sessionId) continue;
    const d = disc.of(row.sessionId);
    heldStates[row.sessionId] = { state: d.state, notSent: !!d.notSent };
  }
  const heldSig = JSON.stringify(heldStates);
  const stale = joined && snap && readError ? snap.at : null;

  const addressOf = (row: TunnelRow): string => reachedAt(row, target);
  const entries = usePortEntries();

  const compName = c?.name || t('computer.this');
  const kindOf = (kind: TunnelRow['kind']): string => t(`kind.${kind}`, { name: compName });

  const columns = useMemo(
    () => [
      col.accessor((row) => (row.port !== null ? t('row.title', { port: row.port, kind: kindOf(row.kind) }) : kindOf(row.kind)), {
        id: 'what',
        header: t('col.what'),
        meta: { pinned: true, list: 'primary', listWraps: true },
        cell: (x) => {
          const row = x.row.original;
          const isNew = marks && !marks.has(placeKey(row));
          return (
            <MarkCell
              mark={<Icon tone={row.kind === 'expose' ? 'ok' : 'muted'} name={row.kind === 'expose' ? 'link' : row.kind === 'pull' ? 'port' : 'hourglass'} size="sm" />}
              after={isNew ? <Tag>{t('new')}</Tag> : undefined}
            >
              {hostEnv().browserPage === true && addressOf(row) ? <AddressText url={addressOf(row)} /> : x.getValue()}
            </MarkCell>
          );
        },
      }),
      col.accessor((row) => addressOf(row), {
        id: 'address',
        header: t('col.address'),
        meta: { priority: 1, list: 'meta' },
        cell: (x) => {
          const v = x.getValue();
          // On the web page the address leads the row; what it is stands under it.
          return !v ? null : hostEnv().browserPage === true ? x.row.getValue<string>('what') : <AddressText url={v} />;
        },
      }),
      col.accessor((row) => (row.reconnecting ? firstSeen(cid, row.id) : null), {
        id: 'seen',
        header: t('seen.label'),
        meta: { priority: 2, list: 'meta', listLabel: t('seen.label') },
        cell: (x) => {
          const at = x.getValue();
          return at !== null ? <When at={at} /> : null;
        },
      }),
      col.accessor((row) => (row.reconnecting ? 'reconnecting' : 'connected'), {
        id: 'state',
        header: t('col.what'),
        meta: { priority: 1, list: 'status' },
        cell: (x) => {
          const row = x.row.original;
          const tip = row.sessionId ? t('group.sessionShort', { id: shortSession(row.sessionId) }) : undefined;
          if (row.reconnecting && row.sessionId) {
            const p = discPill(heldStates[row.sessionId]?.state ?? 'idle', heldStates[row.sessionId]?.notSent, tip);
            if (p) return p;
          }
          // Connected / reconnecting status already sits in the session group header and detail header; omit row repetition.
          return null;
        },
      }),
      // The sort key only: the port is in each row's title and address, so the column draws no field (list: false), and
      // stays a column so the toolbar's port order sorts by it (a table: false column is never a sort).
      col.accessor((row) => portOf(row), {
        id: 'port',
        header: t('col.port'),
        meta: { list: false, align: 'end', width: '96px', priority: 2 },
        // Ascending first, as the list opens sorted by port.
        sortDescFirst: false,
      }),
    ],
    // addressOf and kindOf read the computer; cid, target and compName change with it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [t, cid, target, compName, marks, heldSig, stale],
  );

  // The web page's list: a block per device (parts/Groups), a state only where it is not simply connected.
  const isWeb = hostEnv().browserPage === true;
  const states: Record<string, { state: DisconnectState; notSent: boolean }> = {};
  for (const row of joined?.rows ?? []) if (row.sessionId) states[row.sessionId] = { state: disc.of(row.sessionId).state, notSent: !!disc.of(row.sessionId).notSent };
  const wordOf= (sessionId: string, away = false): { tone: 'on' | 'needs' | 'failed' | 'wait' | 'off'; word: string } | null => {
    const d = states[sessionId];
    if (d?.state === 'sending' || d?.state === 'closing') return { tone: 'wait', word: t('disc.closing') };
    if (d?.state === 'still') return { tone: 'needs', word: t('disc.still') };
    if (d?.state === 'pending') return { tone: 'wait', word: t('disc.pending') };
    if (d?.state === 'already') return { tone: 'off', word: t('disc.already') };
    if (d?.state === 'failed') return d.notSent ? { tone: 'needs', word: t('disc.notSent') } : { tone: 'failed', word: t('disc.failed') };
    return away ? { tone: 'wait', word: t('state.reconnecting') } : null;
  };
  const view = useDataView<TunnelRow>({
    rows: joined?.rows,
    columns,
    getRowId: (row) => row.id,
    search: (row) => [addressOf(row), row.port, kindOf(row.kind)],
    filters: [
      { id: 'kind', label: t(isWeb ? 'col.reach' : 'filter.kind'), value: (row) => row.kind, options: (['expose', 'pull'] as const).map((k) => ({ value: k, label: isWeb ? t(`reach.${k}`, { name: compName }) : kindOf(k) })) },
    ],
    sort: 'port',
    ...(isWeb ? {} : { pageSize: 50 }),
    isLoading: r.overview.isPending || (running && !joined && !readError),
  });

  // ── States before the list ──────────────────────────────────────────────────────────

  // Check again reads the running tunnel program. The disconnect stays visible when it stops.
  const heldBands = (ids: readonly string[], canCheck: boolean): ReactNode[] =>
    ids.map((id) => {
      const d = disc.of(id);
      const hold = d.again;
      return (
        <Band
          key={id}
          tone="neutral"
          size="table"
          actions={
            canCheck ? (
              <>
                <TextButton onPress={() => void disc.check(id)} isDisabled={d.checking}>
                  {t('disc.check')}
                </TextButton>
                {!!hold && <TextButton onPress={() => setAsk({ computer: cid, id, hold })}>{t('disc.again')}</TextButton>}
              </>
            ) : undefined
          }
        >
          {t('disc.pending.other', { id: shortSession(id) })}
        </Band>
      );
    });

  const tp = useStringParts(strings);
  const baseHeader = { title: t('title') };
  if (!c) {
    return <ComputerRequired state="none" header={{ ...baseHeader, ...(computer.read ? {} : { subtitle: t('subtitle.none') }) }} title={t('st.title.noComputer')} body={t('st.pick')} />;
  }
  if (!c.running) {
    const stoppedNotes = heldBands(disc.held, false);
    if (!stoppedNotes.length) return <ComputerRequired state="stopped" lifecycle={c.lifecycle} name={c.name} header={baseHeader} body={t('st.computerStopped', { name: c.name })} />;
    // Held disconnects stand above the stopped state, full width, as on every other state (never inside its text).
    return (
      <ComputerRequired
        state="stopped"
        lifecycle={c.lifecycle}
        name={c.name}
        header={baseHeader}
        top={<Stack gap={3}>{stoppedNotes}</Stack>}
        title={t('st.title.computerStopped', { name: c.name })}
        body={t('st.computerStopped', { name: c.name })}
      />
    );
  }

  const accessPath = handle ? computersLinks.ports(handle) : computersLinks.list;
  const openAccess = computersLink ? () => follow(computersLink, accessPath, go) : undefined;
  const links = {
    board: boardLink && handle ? (port: number) => follow(boardLink, portViewPath({ handle: handleOfSel(handle), protocol: 'http', port }), go) : undefined,
    logs: (port: number) => logsOf({ kind: 'expose', port }, handle),
    alias: computersLink && handle ? (port: number) => follow(computersLink, computersLinks.alias(handle, port), go) : undefined,
    access: openAccess,
    keys: keysLink ? () => follow(keysLink, keysLinks.list, go) : undefined,
  };
  // A refused read of the computer's programs or tunnels likely means password auth is on: Setup can still run (as a
  // quiet secondary button so forbidden states never show a yuzu primary CTA) with the password box pre-ticked.
  const overviewForbidden = r.overview.isError && failOf(r.overview.error) === 'forbidden';
  const overviewFailed = r.overview.isError && !overviewForbidden;
  const tunnelsForbidden = running && !joined && fail === 'forbidden';
  const tunnelsFailed = running && !joined && fail === 'failed';
  const forbiddenState = overviewForbidden || tunnelsForbidden;
  const unusableState = r.overview.data === 'none' || r.overview.data === 'unknown' || overviewFailed || tunnelsFailed;
  // Setup drawer stays mounted while open across transient overview blips (overview-flaky), unless the program is absent.
  const canMountSetup = r.overview.data !== 'none' && (!r.overview.isPending || setupOpen);
  const canPrimarySetup = !unusableState && !forbiddenState;
  // Where it is not the primary, Connect a device stays a quiet header action whenever the program may be there: a refused
  // or unanswered read is not "no program" (only a known absence, or a first read still out, drops it).
  const quietSetup = !canPrimarySetup && r.overview.data !== 'none' && !r.overview.isPending;

  // A computer the shell has no row for yet has no name to say: the sentences say "this computer".
  const shownName = compName;
  const signedName = c.name ? <ComputerLink name={shownName} id={c.id} /> : shownName;
  const intro = t('subtitle.on', { name: shownName });
  const started = r.health.data ?? null;
  const hideZeroForOrphans = joined && joined.rows.length === 0 && joined.orphanNote > 0;
  // Live status sits in the header context row on web (outside PageHeader's two-line clamped subtitle), and as a plain
  // wrapping subtitle string on terminal so PageHeader wraps cleanly at 80 cols.
  const web = hostEnv().browserPage === true;
  const summaryLine = joined && !hideZeroForOrphans ? t(snap?.tunnels.full === false ? 'summary.more' : 'summary', { count: joined.groups.length, name: shownName }) : null;
  // With addresses in the list the head says only how it stands: the list itself shows what a tunnel does, and the first
  // question under it says what it is for. With nothing listed the intro leads.
  const lead = joined && joined.rows.length > 0 ? '' : `${intro} `;
  const withSessions =
    summaryLine ? (
      <span>
        {lead}{summaryLine}
        {started && (
          <>
            {' · '}
            {t('summary.runningSince')} <When at={started} />
          </>
        )}
      </span>
    ) : null;
  const plainSessions =
    summaryLine
      ? `${lead}${summaryLine}${started ? ` · ${t('summary.runningSince')} ${formatRelative(started)}` : ''}`
      : null;

  // What the confirm says the session shares (from the rows shown; a reconnecting listener of it counts too). A place
  // inside the computer is named with its address, as in the list: two addresses may listen on one port, and both end.
  const placesOf = (id: string): string => {
    const places = [
      ...new Set(
        (joined?.rows ?? [])
          .filter((x) => x.sessionId === id && x.port !== null)
          .map((x) => (x.kind === 'expose' ? t('disc.place.expose', { port: x.port as number }) : x.kind === 'pull' ? t('disc.place.pull', { address: x.addr ? hostPort(x.addr, x.port as number) : `:${x.port}` }) : ''))
          .filter(Boolean),
      ),
    ];
    return places.length ? t('disc.body', { places: listFmt().format(places) }) : t('disc.bodyIdle');
  };
  // Which device it is, in the words of its card on the page.
  const deviceName = (id: string): string => {
    const peer = showPeer ? joined?.groups.find((g) => g.session.id === id)?.session.peer : null;
    return peer ? t('group.at', { from: maskIp(peer) }) : t('open.device.yours');
  };
  const withSetup = (node: ReactNode) => (
    <>
      {node}
      {setupOpen && canMountSetup && (
        <Setup key={cid} isOpen onClose={closeSetup} computerId={cid} computerName={shownName} target={target} way={setupParam === 'pull' || setupParam === 'expose' ? setupParam : undefined} used={usedPorts} onLook={() => void r.refresh()} loginLikely={fail === 'forbidden' || overviewForbidden} access={links.access} keys={links.keys} />
      )}
      {asked && (
        <ConfirmDialog
          overlayId="tunnels-disconnect"
          isOpen
          onOpenChange={(open) => !open && disc.of(asked.id).state !== 'sending' && setAsk(null)}
          title={asked.hold ? t('disc.again.title') : t('disc.title')}
          body={asked.hold ? t('disc.again.body') : placesOf(asked.id)}
          tone="danger"
          consequences={[t('disc.from', { from: deviceName(asked.id), name: shownName })]}
          consequenceIcons={['computer']}
          confirmIcon="x"
          confirmLabel={asked.hold ? t('disc.again') : t('disc.action')}
          busy={disc.of(asked.id).state === 'sending'}
          onConfirm={() => {
            const a = asked;
            // One press, one request: the dialog closes on any answer; the session shows what happened. A press while that
            // request is out (a held Enter repeats before the dialog draws busy) sends nothing and keeps the dialog open
            // for its answer.
            if (disc.of(a.id).state === 'sending') return;
            // Checked again at the press: the program stopped since, or the current snapshot no longer lists the session,
            // sends nothing.
            if (!askable(a)) return setAsk(null);
            const sent = a.hold ? disc.again(a.id, a.hold, a.computer) : disc.disconnect(a.id, a.computer);
            void sent.then(() => setAsk((x) => (x === a ? null : x)));
          }}
        />
      )}
    </>
  );

  // Header actions: on forbidden and unread states, Connect a device stays reachable as a quiet secondary action (never a
  // yuzu CTA).
  const headerActions = (
    <>
      {quietSetup && (
        <Button icon="plus" onPress={() => openSetup('new')}>
          {t('setup.open')}
        </Button>
      )}
      {web && (joined ? joined.rows.length > 0 : running && !readError) ? <IconButton icon="reload" label={t('refresh')} onPress={() => void r.refresh()} /> : null}
      <AgentHint page="tunnels" facts={agentFacts} {...(agentOpen && hostEnv().browserPage === true ? { isOpen: true, onOpenChange: setAgentOpen } : {})} />
    </>
  );

  const page = (
    list: ReactNode,
    opts?: { withSummary?: boolean; detail?: ReactNode; ownPrimary?: boolean; banner?: ReactNode; emptyAsFrame?: boolean },
    // A read that left nothing to list: the list pane's read-failure state, with the page's own words for its reasons.
    failure?: ComputerReadFailure,
    words?: ReadWords,
  ) => {
    const showPrimary = canPrimarySetup && !opts?.ownPrimary;
    if (web) {
      const body = failure ? <ComputerReads failures={[failure]} {...(words ? { words } : {})} /> : list;
      if (opts?.detail) {
        return withSetup(<ListDetailPage storageKey="tunnels" className={s.page} detailAt="replace" header={baseHeader} banner={opts.banner} list={body} detail={opts.detail} />);
      }
      return withSetup(
        <LookPage>
          <PageLead
            title={t('title')} sign="tunnel" why={tp('lead.why', { name: signedName })} more={headerActions}
            action={showPrimary ? <Button variant="primary" icon="plus" onPress={() => openSetup('new')}>{t('setup.open')}</Button> : undefined}
          />
          <Faq faq={{ items }} titleLevel={2} />
          {opts?.banner}
          {body}
        </LookPage>,
      );
    }
    return withSetup(
      <ListDetailPage
        mode="side"
        storageKey="tunnels"
        className={s.page}
        faq={{ items }}
        emptyAsFrame={opts?.emptyAsFrame}
        header={{
          ...baseHeader,
          ...(opts?.withSummary && withSessions ? (web ? { context: withSessions } : { subtitle: plainSessions ?? intro }) : { subtitle: intro }),
          actions: headerActions,
          ...(showPrimary ? { primary: { label: t('setup.open'), icon: 'plus' as const, onPress: () => openSetup('new') } } : {}),
        }}
        banner={opts?.banner}
        state={failure ? { kind: 'readFailed', failures: [failure], words } : undefined}
        list={list}
        detail={opts?.detail ?? null}
      />,
    );
  };

  // Nothing connected on the web page: the two ways themselves, each opening the window on its own choice.
  const ways = (
    <div className={s.ways}>
      {(['expose', 'pull'] as const).map((way) => (
        <section key={way} className={s.way}>
          <PixelSign name={way === 'expose' ? 'web' : 'lock'} size={32} />
          <h3 className={s.port}>{tp(`way.${way}`, { name: signedName })}</h3>
          <p>{tp(`way.${way}.why`, { name: signedName })}</p>
          <Button variant={way === 'expose' ? 'primary' : 'secondary'} onPress={() => openSetup(way)}>{t(`way.${way}.go`)}</Button>
        </section>
      ))}
    </div>
  );

  // An empty state's way to the first question (what a tunnel is for).
  const howLink = <FaqLink item={byId.what}>{t('setup.intro.more')}</FaqLink>;
  // A state without the list shows no session row: every held disconnect is named in the page banner above it.
  const frameNotes = heldBands(disc.held, true);
  const frameBanner = frameNotes.length ? <>{frameNotes}</> : undefined;
  const frame = (body: ReactNode) => page(body, { banner: frameBanner, emptyAsFrame: true });
  const failedFrame = (failure: ComputerReadFailure, words: ReadWords) => page(null, { banner: frameBanner, emptyAsFrame: true }, failure, words);

  // The page's own diagnosis words: a 401 here is the computer's access settings (never the Hoody sign-in), and a reply the
  // Hub could not read says what it could not tell. Access rules that keep the Hub out are said by the kit, as on every page.
  const accessWords = (w: string) => ({ locked: w, password: w, access: w, signIn: w });
  const accessAction = openAccess ? { label: t('st.openAccess'), onPress: openAccess } : undefined;
  if (overviewForbidden) {
    return failedFrame({ id: cid, context: t('st.title.forbidden'), error: r.overview.error, action: accessAction }, accessWords(t('st.forbiddenDaemon', { name: shownName })));
  }
  if (overviewFailed) {
    return failedFrame({ id: cid, context: t('st.title.daemon'), error: r.overview.error, retry: r.refresh }, { unknown: t('st.daemon', { name: shownName }), service: t('st.daemon', { name: shownName }) });
  }
  // The web page's states without a list: one stepped area with the page's own drawn sign, the sentence and its one press.
  const note = (title: string, body: string, act: ReactNode) => (
    <Area title={title} sign="tunnel">
      <div className={s.way}><p>{body}</p>{act}{howLink}</div>
    </Area>
  );
  if (r.overview.data === 'none') {
    // No Connect here (Setup needs the program): what it needs, the way to the computer's programs, and the question.
    const openPrograms = computersLink && handle ? () => follow(computersLink, computersLinks.programs(handle), go) : undefined;
    const noneBody = [t('st.none', { name: shownName }), t('st.none.alt')].join(' ');
    if (web) return frame(note(t('st.title.none'), noneBody, openPrograms ? <Button onPress={openPrograms}>{t('st.openPrograms')}</Button> : null));
    return frame(
      <EmptyState
        place="frame"
        icon="hoody-services"
        title={t('st.title.none')}
        body={noneBody}
        action={openPrograms ? <Button onPress={openPrograms}>{t('st.openPrograms')}</Button> : undefined}
        secondary={howLink}
      />,
    );
  }
  // The daemon could not read the program's state: neither running nor stopped, so nothing is read from it.
  if (r.overview.data === 'unknown') {
    if (web) return frame(note(t('st.title.daemon'), t('st.unknown', { name: shownName }),<Button icon="reload" onPress={() => void r.refresh()}>{t('st.retry')}</Button>));
    return frame(
      <EmptyState place="frame" icon="warn" title={t('st.title.daemon')} body={t('st.unknown', { name: shownName })} action={<Button icon="reload" onPress={() => void r.refresh()}>{t('st.retry')}</Button>} />,
    );
  }
  if (web && r.overview.data === 'stopped') {
    return page(<Area title={t('ways.title')} sign="laptop" foot={<p className={s.how}>{t('ways.how')} {howLink}</p>}>{ways}</Area>, { banner: frameBanner, ownPrimary: true });
  }
  if (r.overview.data === 'stopped') {
    return frame(<EmptyState place="frame" icon="hoody-network" title={t('st.title.stopped')} body={t('st.stopped')} secondary={howLink} />);
  }

  // Running. Nothing kept and the read failed: the failure, never "nothing connected".
  if (tunnelsForbidden) {
    return failedFrame({ id: cid, context: t('st.title.forbidden'), error: readError, action: accessAction }, accessWords(t('st.forbidden', { name: shownName })));
  }
  if (tunnelsFailed) {
    return failedFrame({ id: cid, context: t('st.title.failed', { name: shownName }), error: readError, retry: r.refresh }, { unknown: t('st.failed'), service: t('st.failed') });
  }

  // Session header: readable device label (peer IP masked, or generic label in token sessions), raw session id on hover,
  // and an empty session as one meta line, with no filler row.
  const groupExtra = (id: string, tip: string): ReactNode => {
    const pill = pillOf(disc.of(id), tip);
    if (pill) return <span className={s.groupExtra}>{pill}</span>;
    return stale === null && view.activeId === undefined ? (
      <StatusPill tone="ok" dot tip={tip}>
        {t('status.connected')}
      </StatusPill>
    ) : undefined;
  };
  const groups: TableGroup[] = [
    ...(joined?.groups ?? []).map((g) => {
      const tip = t('group.sessionShort', { id: shortSession(g.id) });
      return {
        id: g.id,
        label: showPeer && g.session.peer ? t('group.device', { from: maskIp(g.session.peer) }) : t('group.deviceHidden'),
        extraEnd: true,
        extra: groupExtra(g.id, tip),
      };
    }),
    { id: RECONNECTING, label: t('group.reconnecting') },
  ];

  // A row's session: Check again (may have gone through, or still listed), Disconnect again (once offered), Disconnect.
  const sessionActions = (id: string): RowActionEntry[] => {
    const d = disc.of(id);
    const hold = d.again;
    const out: RowActionEntry[] = [];
    if (d.state === 'pending' || d.state === 'still') out.push({ id: 'check', label: t('disc.check'), icon: 'reload', isDisabled: d.checking, onAction: () => void disc.check(id) });
    if (hold) out.push({ id: 'again', label: t('disc.again'), icon: 'x', tone: 'danger', opens: true, onAction: () => setAsk({ computer: cid, id, hold }) });
    if (d.canSend) out.push({ id: 'disconnect', label: t('disc.menu'), icon: 'x', tone: 'danger', opens: true, onAction: () => setAsk({ computer: cid, id }) });
    return out.length ? ['-', ...out] : [];
  };
  const actions = (row: TunnelRow): readonly RowActionEntry[] => {
    return [
      { id: 'open', label: t('action.open'), icon: 'arrow-right', onAction: () => view.open(row.id) },
      ...entries(row, { target, handle }),
      ...(row.sessionId ? sessionActions(row.sessionId) : []),
    ];
  };

  // The open session carries its own notices and actions. Every other session keeps a named
  // banner, even if its row is off the page or filtered out.
  // The open place stays open while its device drops and comes back (its row id changes each time).
  const current = joined ? openRow(joined.rows, view.activeId) : undefined;
  const outsideDetail = (id: string) => id !== current?.sessionId;
  const failNotes = disc.failed.filter(outsideDetail).map((id) => {
    const d = disc.of(id);
    return d.notSent ? (
      <Band key={`f-${id}`} tone="warn" size="table" error={d.error}>
        {t('disc.notSent.other', { id: shortSession(id) })}
      </Band>
    ) : (
      <Band key={`f-${id}`} tone="danger" size="table" error={d.error}>
        {t('disc.failed.other', { id: shortSession(id) })}
      </Band>
    );
  });
  const heldNotes = heldBands(disc.held.filter(outsideDetail), true);
  // Stale warning sits once in the page banner (visible above both list and inspector at every viewport width).
  const staleBand = stale !== null ? (
    <ComputerReads failures={[{
      id: cid, context: t('st.title.failed', { name: shownName }), error: readError, retry: r.refresh, previous: stale,
      action: fail === 'forbidden' ? accessAction : undefined,
    }]} />
  ) : null;
  const orphanBand =
    stale === null && joined && joined.rows.length > 0 && joined.orphanNote > 0 ? (
      <Band tone="neutral" size="table">
        {t('orphans', { count: joined.orphanNote })}
      </Band>
    ) : null;
  const banner =
    staleBand || orphanBand || heldNotes.length || failNotes.length ? (
      <>
        {staleBand}
        {orphanBand}
        {heldNotes}
        {failNotes}
      </>
    ) : undefined;

  if (web && joined && joined.rows.length === 0) {
    return page(
      <Area title={t('ways.title')} sign="laptop" action={<Button size="sm" variant="ghost" icon="reload" onPress={() => void r.refresh()}>{t('refresh')}</Button>} foot={<p className={s.how}>{joined.orphanNote > 0 ? t('orphans', { count: joined.orphanNote }) : t('ways.how')} {howLink}</p>}>
        {ways}
      </Area>,
      { ownPrimary: true, banner },
    );
  }
  // Nothing connected: fold any reconnecting orphan sessions right into the empty state body (one calm card, no floating band).
  if (joined && joined.rows.length === 0) {
    return page(
      <EmptyState
        place="frame"
        icon="hoody-network"
        picture={<Drawing art={artTunnel} />}
        title={t('st.title.idle')}
        body={joined.orphanNote > 0 ? t('orphans', { count: joined.orphanNote }) : t('st.idle')}
        // The act the empty page waits for is its one primary (the header drops its own); Refresh stays beside it, quiet.
        action={
          <>
            {canPrimarySetup && (
              <Button variant="primary" icon="plus" onPress={() => openSetup('new')}>
                {t('setup.open')}
              </Button>
            )}
            <Button icon="reload" onPress={() => void r.refresh()}>
              {t('refresh')}
            </Button>
          </>
        }
        secondary={howLink}
      />,
      { withSummary: true, ownPrimary: canPrimarySetup, banner, emptyAsFrame: true },
    );
  }

  const group = current ? joined?.groups.find((g) => g.id === current.sessionId) : undefined;

  const kindSet = view.filterValue('kind');
  const kindNow = kindSet?.kind === 'single' ? kindSet.value : undefined;
  // One laptop runs one command per port, and each is a session: what comes from one address is one device.
  const deviceOf = new Map((joined?.groups ?? []).map((g) => [g.id, g.session.peer ? g.session.peer.replace(/:\d+$/, '') : g.id]));
  const peerOf = new Map((joined?.groups ?? []).map((g) => [deviceOf.get(g.id), g.session.peer]));
  const blocks: Group[] = web && joined ? [...new Set(deviceOf.values()), RECONNECTING].flatMap((id): Group[] => {
    const away = id === RECONNECTING;
    const rows = view.matchedRows.filter((row) => (away ? row.group === id : deviceOf.get(row.group) === id));
    const peer = peerOf.get(id);
    return rows.length ? [{
      id, away,
      from: showPeer && peer ? maskIp(peer) : '',
      rows: rows.map((row) => ({
        row, address: addressOf(row), isNew: !!marks && !marks.has(placeKey(row)),
        state: wordOf(row.sessionId, away), since: away ? firstSeen(cid, row.id) : null,
        menu: [...logsOf(row, handle), ...(row.sessionId ? sessionActions(row.sessionId).filter((e) => e !== '-') : [])],
        onOpen: () => view.open(row.id),
      })),
    }] : [];
  }) : [];

  return page(
    web && joined ? (
      <Groups
        groups={blocks}
        computer={shownName}
        computerId={c.name ? c.id : undefined}
        about={plainSessions ?? undefined}
        onClear={view.clearAll}
        tools={joined.rows.length > 8 || view.isFiltered ? {
          view, desc: portDesc, onOrder: () => view.setSort({ id: 'port', desc: !portDesc }),
          kind: kindNow === 'expose' || kindNow === 'pull' ? kindNow : 'all', onKind: (k) => view.setFilter('kind', k === 'all' ? undefined : { kind: 'single', value: k }),
        } : undefined}
      />
    ) : web ? <Skeleton variant="list" rows={4} /> : <DataTable
      label={t('title')}
      presentation="list"
      density="compact"
      columns={columns}
      view={view}
      {...(current ? { activeId: current.id } : {})}
      search={t('search')}
      noMatch={t('noMatch')}
      countLabel={(n) => t('count', { count: n })}
      onRetry={() => void r.refresh()}
      onRefresh={() => void r.refresh()}
      onRowAction={(row) => view.open(row.id)}
      actions={actions}
      toolbarActions={[
        {
          id: 'order',
          label: t(portDesc ? 'sort.portAsc' : 'sort.portDesc'),
          icon: portDesc ? 'arrow-down' : 'arrow-up',
          iconOnly: true,
          onPress: () => view.setSort({ id: 'port', desc: !portDesc }),
        },
      ]}
      storageKey="tunnels"
      noViewMenu
      groupBy={(row: TunnelRow) => row.group}
      groups={groups}
    />,
    {
      withSummary: true,
      banner,
      detail:
        view.activeId === undefined ? null : current ? (
          <Detail
            key={placeKey(current)}
            row={current}
            {...(group ? { group } : {})}
            address={addressOf(current)}
            computer={shownName}
            {...(c ? { on: { id: c.id, flag: c.flag ?? null, state: c.lifecycle === 'attention' ? 'unknown' as const : c.lifecycle ?? (c.running ? 'running' as const : 'stopped' as const), open: computersLink && handle ? () => follow(computersLink, computersLinks.item(handle), go) : undefined } } : {})}
            seen={current.reconnecting ? firstSeen(cid, current.id) : null}
            showPeer={showPeer}
            links={links}
            resetKey={cid}
            stale={stale !== null ? { at: stale } : null}
            {...(current.sessionId
              ? {
                  disconnect: {
                    ...disc.of(current.sessionId),
                    onDisconnect: () => current.sessionId && setAsk({ computer: cid, id: current.sessionId }),
                    onAgain: (hold: string) => current.sessionId && setAsk({ computer: cid, id: current.sessionId, hold }),
                    onCheck: () => current.sessionId && void disc.check(current.sessionId),
                  },
                }
              : {})}
          />
        ) : joined ? (
          // A bare state has no inspector header, so no close: it offers the way back itself.
          <EmptyState icon="not-found" title={t('detail.notFound')} size="sm" action={<BackButton onPress={() => view.open(undefined)}>{t('detail.back')}</BackButton>} />
        ) : null,
    },
  );
}
