// The place Programs & addresses: what needs a look and why, then what stands on the web, then what only this computer
// reaches. A program, its state, its address and who can open it are one row; the rest, its log too, unfolds under it. One press is one request; an answer that may have gone through stays
// marked until read again.
import { computerSel, reachOf, useCan, useProgramPorts } from '@core';
import { ActionMenu, Band, Button, ConfirmDialog, EmptyState, Drawing, IconButton, InfoTip, Link, ShutOutBand, Skeleton, StatusPill, TextButton, UnreachableState, artPrograms, askOn, followPageLink, useAskDock, useDataView, useGo, usePageLink, usePageVisible, useSearchParam, useShutErrors, useStrings, type MenuAction, type MenuEntry } from '@kit';
import { ListSearch } from '@kit/data/ListSearch';
import { Area } from '@kit/look';
import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { links as appsLinks } from '../../../../apps/links';
import { ComputerAddresses, useComputerAddresses } from '../../../../domains/links';
import { logsLinkFor } from '../../../../logs/links';
import { GoesTo, links as programsLinks } from '../../../../programs/links';
import { links as scriptsLinks } from '../../../../scripts/links';
import { subjectOf, targetOf, useAliases, usePrograms, useRuntime } from '../../../data';
import { useFirewall } from '../../../firewall.data';
import { links } from '../../../links';
import { aliasHost, bucket, selOf, withoutKit } from '../../../logic';
import pageStrings from '../../../strings.en.json';
import type { Alias, Computer, Program } from '../../../types';
import { portUrl } from '../../../urls';
import { useWindowRequest } from '../../DetailView.windows';
import { portBlocked } from '../../Firewall.logic';
import type { PortsOverlay } from '../../Ports';
import { useAsCurrent } from '../../elsewhere';
import { useLanding } from '../../landing';
import type { ProgramAct, useProgramOps } from '../../programOps';
import { Address, AddressMenu, Detail, FreshNote } from './Detail';
import { Kit } from './Kit';
import { ProgramRow, type RowAddress, type RowState } from './Row';
import { WhoPick, useWhoCan } from './Who';
import s from './programs.module.css';
import { isDatabase, order, placesOf, whatOf, type GroupId, type Place } from './rows';
import strings from './strings.en.json';

/** From so many rows on, the list has its search. */
const MANY = 8;
/** So many rows of a group stand there at once. */
const FIRST = 50;
/** The groups as they are drawn: what needs a look stands over the others, wherever it belongs once it works. */
type Shown = GroupId | 'look';
const NO_COLUMNS: readonly never[] = [];
/** The one window that starts something: an app, a project from GitHub, a Docker image, a command. It takes the current computer. */
const RUN = appsLinks.launch;
/** `?open=kit` in the address: Hoody's own programs, unfolded. `?open=<row>`: that row. */
const KIT = 'kit';

const broken = (p: Program) => p.state === 'failed' || p.state === 'ended' || p.state === 'restarting';

export function ProgramsPlace({ c, ops, onOverlay }: {
  c: Computer;
  ops: ReturnType<typeof useProgramOps>;
  onOverlay: (o: PortsOverlay, extra?: { port?: number; alias?: string }) => void;
  /** Start stands in the page's head; not used here, the frame may drop both. */
  canStart?: boolean;
  onStart?: () => void;
}) {
  const t = useStrings(strings);
  const tp = useStrings(pageStrings);
  const go = useGo();
  const dock = useAskDock();
  const noKit = withoutKit(c);
  const noServer = !subjectOf(c).server;
  const on = bucket(c.status) === 'running';
  const live = on && !noKit && !noServer;
  const programs = usePrograms(c, live);
  const runtime = useRuntime(c.id, on && !noKit);
  // Whether the computer's access rules keep this Hub out: one sentence says so for both reads, and trying again would not help.
  const [programsShut = null, portsShut = null] = useShutErrors([live && programs.isError ? programs.error : null, on && !noKit && runtime.isError ? runtime.error : null], (i) => (i === 0 ? programs : runtime).refetch());
  const shut = programsShut ?? portsShut;
  const canAlias = useCan('resources.proxy_aliases');
  // A key without this permission reads no short addresses: one sentence says so, and nothing is asked for.
  const aliases = useAliases(canAlias ? c.id : undefined);
  const aliasesOut = canAlias && aliases.isPending;
  const firewall = useFirewall(c.id, true);
  const rules = firewall.isError || firewall.data?.computer !== c.id ? undefined : firewall.data;
  const blocked = useCallback((port: number) => (rules ? portBlocked(rules, port) : false), [rules]);
  // A computer that runs always has ports of Hoody's own: an answer that names none at all did not carry the list, and says
  // nothing about any port.
  const listed = !!runtime.data && (runtime.data.yours.length > 0 || runtime.data.system.length > 0);
  const yours = listed ? runtime.data?.yours : undefined;
  const appOf = useCallback((port: number) => { const l = yours?.find((x) => x.port === port); return l && !l.kit ? l.program ?? null : null; }, [yours]);
  const free = useComputerAddresses({ computer: c.id, project: c.project_id, name: c.name, appOf });
  const whoCan = useWhoCan(c);
  const [asked] = useSearchParam('open');

  // The daemon names no port of a program that has a single one: it is read from the program itself (core programPorts).
  const portless = useMemo(() => (live ? programs.data ?? [] : []).filter((p) => !p.system && !p.range && p.ports.length === 0).map((p) => ({ id: p.id, runs: p.state === 'running' })), [live, programs.data]);
  const target = useMemo(() => (noServer ? null : targetOf(subjectOf(c))), [noServer, c]);
  const [asks, setAsks] = useState(0);
  const { ports, out: portsOut } = useProgramPorts(target, programs.data ? portless : null, { listeners: yours, system: runtime.data?.system, waiting: runtime.isPending, refetch: runtime.refetch, again: asks });
  // The ports too: one that comes a moment later would move its row to another group, under a press.
  const reading = (live && programs.isPending) || (on && !noKit && runtime.isPending) || aliasesOut || portsOut;
  useLanding('aliases', 'programs-addresses', !reading);
  const withPorts = useMemo(() => (programs.data ?? []).map((p) => { const port = p.system || p.range || p.ports.length > 0 ? undefined : ports.get(p.id); return port === undefined ? p : { ...p, ports: [port] }; }), [programs.data, ports]);
  const rows = useMemo(() => reading ? undefined : placesOf({
    programs: live ? withPorts : [],
    listeners: on && !runtime.isError ? yours : undefined,
    aliases: aliases.data ?? [],
    blocked,
  }).sort((a, b) => order(a) - order(b)), [reading, live, on, withPorts, runtime.isError, yours, aliases.data, blocked]);

  // ── What a program can do ──
  const busyOf = (p: Program) => ops.busy[`${c.id}:${p.id}`];
  const [askRaw, setAsk] = useState<{ cid: string; p: Program; act: 'stop' | 'restart' } | null>(null);
  const ask = askRaw?.cid === c.id ? askRaw : null;
  const [dropRaw, setDrop] = useState<{ cid: string; p: Program; hold: string | undefined } | null>(null);
  const drop = dropRaw?.cid === c.id ? dropRaw : null;
  const press = (p: Program, a: ProgramAct) => ops.press(c, p, a, () => { void programs.refetch(); void runtime.refetch(); });
  // Stopping one of Hoody's own is asked first; a program of the person's own is not.
  const request = (p: Program, a: 'start' | 'stop' | 'restart') => (p.system && a !== 'start' ? setAsk({ cid: c.id, p, act: a }) : void press(p, a));
  useWindowRequest('program-', live && programs.isPending, (want) => {
    if (!live || programs.isError || ask || drop) return;
    const [p, ...others] = (programs.data ?? []).filter((x) => x.system && (want === `stop.${x.id}` || want === `restart.${x.id}`));
    if (!p || others.length || busyOf(p) === 'busy' || busyOf(p) === 'pending') return;
    const act = want.startsWith('stop.') ? 'stop' : 'restart';
    if (p.can[act]) setAsk({ cid: c.id, p, act });
  });
  useWindowRequest('alias-', aliasesOut, (want) => {
    if (!canAlias || aliases.isError) return;
    const [a, ...others] = (aliases.data ?? []).filter((x) => want === `edit.${x.id}` || want === `remove.${x.id}` || want === `domain.${x.id}`);
    if (!a || others.length) return;
    if (want.startsWith('edit.')) onOverlay('editAlias', { alias: a.id });
    else if (want.startsWith('remove.')) onOverlay('removeAlias', { alias: a.id });
    else if (aliasHost(a.url)) onOverlay('domain', { alias: a.id });
  });

  // ── Ways to other pages; each acts on the current computer, so this one is made current first ──
  const pageLink = usePageLink('programs');
  const served = usePageVisible('programs') ? pageLink : null;
  const asCurrent = useAsCurrent(c);
  const toPrograms = (href: string) => asCurrent.first(() => go(href));
  const logs = usePageLink('logs')?.kind === 'hub';
  const scripts = usePageLink('scripts')?.kind === 'hub';
  /** Where an address of a Hoody program or a script goes. Scripts are read on this computer, and only while it runs. */
  const goesTo = (a: Alias) => (
    <GoesTo a={a} target={live ? targetOf(subjectOf(c)) : null} desktopHref={links.desktop(selOf(c))}
      {...(scripts ? { scriptHref: (path: string) => scriptsLinks.script(computerSel(c), path) } : {})} />
  );

  // ── The words of a row ──
  const nameOf = (r: Place) => r.name ?? (r.aliases[0]?.name ?? (r.ports[0] !== undefined ? t('name.port', { port: r.ports[0] }) : ''));
  /** The addresses of a row: the names the person gave first, then the ports' own. */
  const addressesOf = (r: Place): RowAddress[] => {
    // Without the list of ports, a program that runs is taken to answer: Open stays, and the band says what was not read.
    const unread = on && !yours;
    const up = (port: number) => r.listeners.some((l) => l.port === port) || (unread && (!r.program || r.program.state === 'running'));
    return [
      ...r.aliases.map((a) => ({ url: a.url, label: a.name, port: false, up: r.ports.length ? r.ports.some(up) : on })),
      ...r.listeners.filter((l) => l.kind === 'web').map((l) => ({ url: portUrl(c, l.port), label: t('detail.own', { port: l.port }), port: true, up: true })),
    ].filter((x) => x.url !== '');
  };
  const reasonOf = (r: Place): string => {
    const code = r.program?.exitCode;
    if (r.reason === 'ended' && typeof code === 'number') return code === 0 ? t('reason.ended.fine') : t('reason.ended.code', { code });
    return r.reason ? t(`reason.${r.reason}`, { port: r.ports[0] ?? '' }) : '';
  };
  const lineOf = (r: Place): ReactNode => {
    if (r.reason === 'blocked') return <>{reasonOf(r)} <Link variant="nav" href={links.network(selOf(c))}>{t('reason.firewall')}</Link></>;
    if (r.reason) return reasonOf(r);
    const what = whatOf(r);
    if (what) return what.is === 'runtime' ? t('what.runtime', { name: what.name }) : t(`what.${what.is}`);
    // Turned off, it starts neither with the computer nor by a press here.
    if (r.program && r.program.boot !== null && r.program.state !== 'off') return r.program.boot ? t('what.boot', { name: c.name }) : t('what.noBoot');
    const process = r.listeners.find((l) => l.program)?.program;
    if (process && process !== r.name) return t('what.process', { name: process });
    if (!r.program && !r.listeners.length && r.aliases[0]) return r.ports[0] !== undefined ? t('what.address', { port: r.ports[0] }) : goesTo(r.aliases[0]);
    return null;
  };
  /** Null: nothing read here says whether it works (an address of a Hoody program: its script may be gone). */
  const stateOf = (r: Place): RowState | null => {
    const b = r.program ? busyOf(r.program) : undefined;
    if (r.program && b) {
      const k = `${c.id}:${r.program.id}`;
      if (b === 'busy') return { tone: 'info', word: tp('op.busy.prog') };
      return b === 'pending'
        ? { tone: 'warn', word: tp('op.pill.pending'), tip: tp(ops.elsewhere[k] || ops.foreign[k] ? 'op.pendingElsewhere' : 'op.pending') }
        : { tone: 'danger', word: tp('op.pill.failed'), tip: tp('op.failed') };
    }
    if (r.reason === 'blocked') return { tone: 'warn', word: t('state.blocked') };
    const st = r.program?.state;
    if (st === 'failed' || st === 'ended') return { tone: 'danger', word: t(`state.${st}`) };
    if (st === 'starting' || st === 'restarting' || st === 'stopping') return { tone: 'info', word: t(`state.${st}`) };
    if (st === 'unknown') return { tone: 'warn', word: t('state.unknown') };
    if (r.reason === 'silent') return { tone: 'danger', word: t('state.silent') };
    const some = r.program?.some;
    if (st === 'running' || (!st && r.listeners.length > 0)) {
      return { tone: 'ok', word: t('state.works'), ...(some ? { some: { word: t('state.some', { up: some.up, n: some.n }), short: some.short } } : {}) };
    }
    if (st === 'off') return { tone: 'neutral', word: tp('prog.state.off') };
    if (st) return { tone: 'neutral', word: t('state.stopped') };
    if (!on) return { tone: 'neutral', word: t('state.off') };
    // An address of one of Hoody's own programs, or ports that could not be read.
    return r.ports.length === 0 ? null : { tone: 'warn', word: t('state.unknown') };
  };

  // ── Its presses: what a program needs now stands in the row, all others under it ──
  /** Every press a program offers now; `now`: it stands in the row. */
  const actsOf = (p: Program): (MenuAction & { now?: boolean })[] => {
    const b = busyOf(p);
    const k = `${c.id}:${p.id}`;
    const pending = b === 'pending';
    const away = pending && (ops.elsewhere[k] || ops.foreign[k]);
    const held = b === 'busy' || pending;
    const wait = held ? { isDisabled: true, disabledReason: tp(b === 'busy' ? 'op.busy.prog' : 'op.pending') } : {};
    const down = broken(p) || p.state === 'unknown' || p.state === 'stopped' || p.state === 'idle';
    const again = p.can.start ? 'start' : p.can.restart ? 'restart' : null;
    const act = (a: 'start' | 'restart' | 'stop', icon: 'play' | 'reload' | 'stop') => {
      const now = !pending && down && a === again;
      return { id: a, label: now && broken(p) ? t('again.start') : tp(`prog.${a}`), icon, ...wait, now, onAction: () => request(p, a) };
    };
    return [
      ...(away && served ? [{ id: 'programs', label: tp('op.checkOnPrograms'), now: true, ...asCurrent.off, onAction: () => asCurrent.first(() => followPageLink(served, go)) }] : []),
      ...(pending && !away ? [{ id: 'check', label: tp('outcome.check'), now: true, onAction: () => { void programs.refetch().then((x) => { if (!x.isError) void ops.settled(c.id, p.id, c); }); } }] : []),
      ...(p.can.start ? [act('start', 'play')] : []),
      ...(p.can.restart ? [act('restart', 'reload')] : []),
      ...(p.can.stop ? [act('stop', 'stop')] : []),
      ...(pending && !away && ops.canDismiss ? [{ id: 'dismiss', label: tp('held.dismiss'), icon: 'x' as const, onAction: () => setDrop({ cid: c.id, p, hold: ops.holdShown(c.id, p.id) }) }] : []),
    ];
  };
  const asButton = (a: MenuAction, name: string) => (
    <Button key={a.id} size="sm" chip={false} aria-label={`${a.label}: ${name}`} isDisabled={a.isDisabled ?? false} {...(a.isDisabled && a.disabledReason ? { disabledReason: a.disabledReason } : {})} onPress={() => a.onAction()}>{a.label}</Button>
  );
  const aliasMenu = (a: Alias): MenuEntry[] => !canAlias ? [] : [
    ...(aliasHost(a.url) ? [{ id: 'domain', label: t('alias.domain'), icon: 'globe' as const, opens: true, onAction: () => onOverlay('domain', { alias: a.id }) }] : []),
    { id: 'edit', label: t('alias.edit'), icon: 'pen', opens: true, onAction: () => onOverlay('editAlias', { alias: a.id }) },
    { id: 'remove', label: t('alias.remove'), icon: 'trash', tone: 'danger', opens: true, onAction: () => onOverlay('removeAlias', { alias: a.id }) },
  ];

  // ── The rows ──
  const view = useDataView({
    rows, columns: NO_COLUMNS, getRowId: (r) => r.id, param: 'prog', context: c.id,
    search: (r) => [nameOf(r), ...r.ports, ...r.aliases.flatMap((a) => [a.name, a.url])],
  });
  const [whole, setWhole] = useState<readonly Shown[]>([]);
  const [hoody, setHoody] = useState(asked === KIT);
  const words = view.q.trim();
  const shown = view.matchedRows;
  const of = (g: GroupId) => shown.filter((r) => r.group === g && !r.reason);
  const look = shown.filter((r) => r.group !== 'system' && r.reason);
  const web = of('web');
  const inside = of('inside');
  const own = (rows ?? []).filter((r) => r.group === 'system');
  const mine = (rows ?? []).filter((r) => r.group !== 'system');

  /** In the address's place where a program has none. A database gets no way up: a web address opens nothing there. */
  const noAddressOf = (r: Place): ReactNode => {
    const here = r.listeners[0];
    const port = here?.port ?? r.ports[0];
    const why = port === undefined ? (on && !yours ? null : t('up.noPort', { name: nameOf(r) })) : here?.kind === 'local' ? t('up.local', { name: c.name }) : null;
    const wayUp = canAlias && here?.kind !== 'other' && !isDatabase(r);
    // The group's title says that it has none: the row has the way to one, or who reaches it without.
    return (
      <span className={s.none}>
        {wayUp ? <span className={s.up}><TextButton aria-label={t('up.name', { name: nameOf(r) })} onPress={() => (port === undefined ? onOverlay('alias') : onOverlay('alias', { port }))}>{t('up')}</TextButton></span>
          : <span className={s.quiet}>{here ? t('inside.only', { name: c.name }) : t('address.none')}</span>}
        {why ? <InfoTip subject={t('address.none')} text={why} /> : null}
      </span>
    );
  };
  const toAccess = (who: string, port: number | undefined) => go(who === 'everyone' && port !== undefined ? links.openSites(selOf(c), port) : links.permissions(selOf(c)));
  const row = (r: Place) => {
    const name = nameOf(r);
    const all = addressesOf(r);
    const acts = r.program ? actsOf(r.program) : [];
    const port = r.listeners.find((l) => l.kind === 'web')?.port ?? (r.aliases.length ? r.ports[0] : undefined);
    const can = all.length && r.group === 'web' ? whoCan.can(port) : undefined;
    const first = all[0];
    const alias = first && !first.port ? r.aliases.find((a) => a.url === first.url) : undefined;
    const ownPort = first?.port ? r.listeners.find((l) => l.kind === 'web' && portUrl(c, l.port) === first.url)?.port : undefined;
    const portMenu = (at: number): MenuEntry[] => (free ? [free.give(at)] : []);
    // An agent may repair it: beside its log. With nothing else to press for it, that is the row's one button.
    const now = acts.filter((a) => a.now);
    const repair = r.program && !r.program.system && broken(r.program) && askOn() ? (
      <Button key="repair" size="sm" chip={false} aria-label={`${t('repair')}: ${name}`} onPress={() => void dock.open({ text: t('repair.ask', { name }), source: t('title.of', { name: c.name }), computer: c.id })}>{t('repair')}</Button>
    ) : null;
    return (
      <ProgramRow
        key={r.id}
        name={name}
        sign={r.group === 'web' ? 'web' : 'program'}
        line={lineOf(r)}
        failed={r.reason !== null}
        log={live && !!r.program && (r.reason === 'failed' || r.reason === 'ended' || r.reason === 'restarting')}
        startOpen={asked === r.id}
        state={stateOf(r)}
        address={first ?? null}
        {...(first ? { addressMenu: <AddressMenu label={first.label} items={alias ? aliasMenu(alias) : ownPort !== undefined ? portMenu(ownPort) : []} /> } : {})}
        {...(alias?.createdAt ? { addressNote: <FreshNote createdAt={alias.createdAt} /> } : {})}
        more={Math.max(0, all.length - 1)}
        who={all.length && r.group === 'web'
          ? can === null ? <TextButton onPress={() => toAccess('', undefined)}>{t('who.see')}</TextButton> : <WhoPick who={can} ip={whoCan.ip} name={name} computer={c.name} onChange={(id) => toAccess(id, port)} />
          : null}
        noAddress={r.group === 'inside' ? noAddressOf(r) : null}
        actions={now.length ? now.map((a) => asButton(a, name)) : repair}
        resetKey={c.id}
      >
        <Detail c={c} r={r} name={name} first={first?.url} live={live} logs={logs} aliasMenu={aliasMenu} portMenu={portMenu}
          buttons={(
            <>
              {now.length ? repair : null}
              {acts.filter((a) => !a.now).map((a) => asButton(a, name))}
              {canAlias ? r.listeners.filter((l) => l.kind === 'web' && !l.kit).map((l) => <Button key={`alias-${l.port}`} size="sm" chip={false} onPress={() => onOverlay('alias', { port: l.port })}>{t('address.name')}</Button>) : null}
              {served && r.program ? <Button size="sm" iconEnd="chevron-right" {...asCurrent.off} onPress={() => toPrograms(programsLinks.program(r.program!.id))}>{t('detail.page')}</Button> : null}
            </>
          )} />
      </ProgramRow>
    );
  };
  // "Add an address" stands once, at the end of a group's title line: the web's, else the first there is.
  const firstGroup: Shown | null = web.length ? 'web' : inside.length ? 'inside' : look.length ? 'look' : null;
  const add = canAlias ? <TextButton onPress={() => onOverlay('alias')}>{t('address.add')}</TextButton> : null;
  const group = (id: Shown, list: readonly Place[], title: string) => {
    if (!list.length) return null;
    const part = whole.includes(id) || words ? list : list.slice(0, FIRST);
    return (
      <section className={s.group} aria-label={title}>
        <div className={s.cols}>
          <h3 className={s.title}>{title}<span>{list.length}</span></h3>
          {id === 'web' ? (
            <>
              <span className={s.col}>{t('col.address')}<InfoTip subject={t('col.address')} text={t('col.address.why')} /></span>
              {/* Said once here; each control carries the same words as its own name. */}
              <span className={s.col} aria-hidden="true">{t('who.title')}</span>
            </>
          ) : null}
          {id === firstGroup && add ? <span className={s.add}>{add}</span> : null}
        </div>
        <ul className={s.rows}>{part.map(row)}</ul>
        {part.length < list.length ? <TextButton onPress={() => setWhole([...whole, id])}>{t('group.more', { count: list.length })}</TextButton> : null}
      </section>
    );
  };

  const again = (word: string, read: { refetch: () => unknown; isFetching: boolean }) => <Band size="table" tone="warn" /* noDetails: the place goes on with its other reads */ actions={<Button size="sm" busy={read.isFetching} onPress={() => void read.refetch()}>{t('again')}</Button>}>{word}</Band>;
  const system = runtime.data?.system.length ?? 0;
  const none = rows !== undefined && mine.length === 0;
  const readAgain = () => { setAsks((n) => n + 1); if (live) void programs.refetch(); if (on && !noKit) void runtime.refetch(); if (canAlias) void aliases.refetch(); };
  // Hoody's own programs have no port of the person's: the computer's one rule holds for all of them.
  const kitWho = whoCan.can(undefined);
  /** One of Hoody's own: a program of the list, or a port one of them listens on without being in that list. */
  const kitRow = (r: Place) => {
    const p = r.program;
    const st = stateOf(r);
    const name = nameOf(r);
    const portName = t('name.port', { port: r.ports[0] ?? '' });
    // A program of the list has its address further up; a port that is not in it has none but this.
    const ports = p ? [] : r.listeners.filter((l) => l.kind === 'web' && portUrl(c, l.port));
    return (
      <li key={r.id}>
        <span className={s.kitName}>
          <strong>{name}</strong>
          {!p && name !== portName ? <span className={s.quiet}>{portName}</span> : null}
          {!p && !ports.length ? <span className={s.quiet}>{t('inside.only', { name: c.name })}</span> : null}
        </span>
        {st ? <StatusPill plain dot tone={st.tone} {...(st.tip ? { tip: st.tip } : {})}>{st.word}</StatusPill> : null}
        {p ? <ActionMenu label={tp('menu.actions', { name })} about={{ name, sign: 'program' }} items={[...actsOf(p), ...(logs ? [{ id: 'logs', label: t('log'), icon: 'logs' as const, onAction: () => go(logsLinkFor({ computer: selOf(c), program: p.id })) }] : [])]} /> : null}
        {r.aliases.length + ports.length ? (
          <ul className={s.addresses} aria-label={t('detail.addresses')}>
            {r.aliases.map((a) => <Address key={a.id} url={a.url} label={a.name} secret={false} createdAt={a.createdAt} menu={aliasMenu(a)} resetKey={c.id} />)}
            {ports.map((l) => <Address key={l.port} url={portUrl(c, l.port)} label={t('detail.own', { port: l.port })} secret menu={free ? [free.give(l.port)] : []} resetKey={c.id} />)}
          </ul>
        ) : null}
      </li>
    );
  };
  return (
    <div className={s.column}>
      <Area
        id="programs-addresses"
        title={t('title')}
        action={
          <div className={s.head}>
            <IconButton icon="reload" label={t('refresh')} onPress={readAgain} />
            {served && on && !none ? <Button variant="primary" icon="play" {...asCurrent.off} onPress={() => toPrograms(RUN)}>{t('run')}</Button> : null}
          </div>
        }
        className={s.list}
      >
        <div className={s.notes}>
          {!on ? <Band size="table">{t(bucket(c.status) === 'paused' ? 'paused' : 'off', { name: c.name })}</Band>
            : noKit ? <Band size="table">{t('noKit', { name: c.name })}</Band> : noServer ? <Band size="table">{t('noServer', { name: c.name })}</Band> : null}
          {/* No answer at all is said as that; one that answered with an error keeps its own words. */}
          {shut !== null ? <ShutOutBand size="table" computer={shut} /> : null}
          {live && programs.isError && programsShut === null ? reachOf(programs.error) === 'unreachable'
            ? <UnreachableState size="compact" computer={c.name} onRetry={() => void programs.refetch()} retrying={programs.isFetching} error={programs.error} />
            : again(t('failed.programs'), programs) : null}
          {on && !noKit && runtime.isError && portsShut === null ? again(t('failed.ports'), runtime) : null}
          {!canAlias ? <Band size="table">{t('aliases.lacks')}</Band> : aliases.isError ? again(t('failed.aliases'), aliases) : null}
        </div>
        {rows && rows.length >= MANY && mine.length > 5 ? <ListSearch view={view} label={t('search')} size="md" /> : null}
        {!rows ? <Skeleton variant="detail" immediate /> : null}
        {none && live && !programs.isError ? (
          <EmptyState icon="programs" size="sm" picture={<Drawing art={artPrograms} />} title={t('empty')} body={t('empty.body')}
            {...(served ? { action: <Button variant="primary" icon="play" {...asCurrent.off} onPress={() => toPrograms(RUN)}>{t('run')}</Button> } : {})}
            {...(add ? { secondary: add } : {})} />
        ) : none && add ? <div>{add}</div> : null}
        {words && !look.length && !web.length && !inside.length ? <EmptyState icon="search" size="sm" title={t('search.none')} action={<Button onPress={() => view.setQ('')}>{t('search.clear')}</Button>} /> : null}
        {group('look', look, t('group.look'))}
        {group('web', web, t('group.web'))}
        {group('inside', inside, t('group.inside'))}
        {rows && !noKit ? (
          <section className={s.hoody} aria-label={t('group.system')}>
            <div className={s.hoodyLine}>
              <TextButton aria-expanded={hoody} onPress={() => setHoody(!hoody)}>{t('group.system')}</TextButton>
              <span className={s.quiet}>{t('system.line')}</span>
            </div>
            {hoody ? (
              <div className={s.kit}>
                <Kit c={c} who={kitWho === null
                  ? <TextButton onPress={() => toAccess('', undefined)}>{t('who.see')}</TextButton>
                  : <WhoPick who={kitWho} ip={whoCan.ip} name={t('group.system')} computer={c.name} whole onChange={() => toAccess('', undefined)} />} runs={own.length ? (
                  <>
                    <ul className={s.system}>{own.map(kitRow)}</ul>
                    {system && on ? <p className={s.quiet}>{t('system', { count: system })}</p> : null}
                  </>
                ) : null} />
              </div>
            ) : null}
          </section>
        ) : null}
      </Area>
      {free ? <ComputerAddresses {...free.shown} blockedAt={(port) => (blocked(port) ? tp('ports.blocked') : null)} headingStyle="group" /> : null}
      <ConfirmDialog sign="program" overlayId="computers-programs-confirm-dialog" isOpen={ask !== null} onOpenChange={(o) => !o && setAsk(null)}
        title={ask ? tp(`prog.ask.${ask.act}`, { name: ask.p.name }) : ''} body={tp('prog.ask.body')} confirmLabel={ask ? tp(`prog.${ask.act}`) : ''}
        onConfirm={() => { const a = ask; setAsk(null); if (a) void press(a.p, a.act); }} />
      <ConfirmDialog sign="program" overlayId="computers-programs-held-dismiss" isOpen={drop !== null} onOpenChange={(o) => !o && setDrop(null)}
        title={tp('held.dismissTitle')} body={tp('held.dismissBodyChange')} confirmIcon="x" confirmLabel={tp('held.dismissGo')}
        onConfirm={() => { const d = drop; setDrop(null); if (d) void ops.dismiss(c.id, d.p.id, c, d.hold ?? ''); }} />
    </div>
  );
}
