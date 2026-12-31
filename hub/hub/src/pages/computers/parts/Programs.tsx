// Programs tab: the background programs of this computer. A summary plate says how many run, need a look or are
// stopped; under it one list in the Hub's row system (mark, name, one quiet state, one quiet line of facts, the row's
// next step as a word, the rest behind ⋯), attention first, then running, then stopped; Hoody's own programs sit in
// one collapsed "System programs" group of the same list. One press is one request; an answer that may have gone
// through stays marked until the list is read again.
import { useWindowRequest } from './DetailView.windows';
import { TabColumn } from './TabA';
import { useAsCurrent } from './elsewhere';
import { reachOf } from '@core';
import { AnatomySection, artPrograms, Button, ConfirmDialog, DataTable, Drawing, EmptyState, FeaturePlate, IconMark, Link, Row, RowNote, StatusPill, TextButton, UnreachableState, useDataView, createColumnHelper, statusPillMetrics, followPageLink, useGo, usePageLink, usePageVisible, useStrings, type PlateStat, type RowActionEntry, type Tone } from '@kit';
import { useMemo, useState } from 'react';
import { links as appsLinks } from '../../apps/links';
import { logsLinkFor } from '../../logs/links';
import { links as programsLinks } from '../../programs/links';
import { subjectOf, usePrograms } from '../data';
import type { useProgramOps, ProgramAct } from './programOps';
import { PROGRAM_ATTENTION, bucket, selOf, upText } from '../logic';
import strings from '../strings.en.json';
import type { Computer, Program, ProgramState } from '../types';

const col = createColumnHelper<Program>();

const GROUPS = ['attention', 'running', 'stopped'] as const;
const groupOf = (p: Program) => (p.system ? 'system' : PROGRAM_ATTENTION.has(p.state) ? 'attention' : p.state === 'running' ? 'running' : 'stopped');
const TONE: Record<string, Tone> = { running: 'ok', starting: 'info', stopping: 'info', stopped: 'neutral', idle: 'neutral', restarting: 'warn', failed: 'danger', ended: 'danger', off: 'neutral', unknown: 'warn' };

const SEP = ' · ';
/** The programs a plate figure counts, as names: the first two, then how many more. */
const NAMED = 2;

/** Group programs by state and keep recovery with the affected program. */
export function Programs({ c, ops }: { c: Computer; ops: ReturnType<typeof useProgramOps> }) {
  const t = useStrings(strings);
  const go = useGo();
  // A restart the Programs page sent (no receipt key here) is checked there, only while this load serves that
  // page: null when it is hidden (a hidden sender gets no link at all; usePageLink is null for it too, and
  // the visibility check stays as the rule's own statement).
  const programsServed = usePageVisible('programs');
  const programsPageLink = usePageLink('programs');
  const programsLink = programsServed ? programsPageLink : null;
  // The Programs page shows the current computer: make the held one current first, so the link lands on it. Launch an app
  // and New program live there too. Outside the realm chosen at the top all three are off and say why (elsewhere.ts).
  const asCurrent = useAsCurrent(c);
  const openPrograms = () => {
    if (programsLink) asCurrent.first(() => followPageLink(programsLink, go));
  };
  const toPrograms = (href: string) => {
    if (programsLink) asCurrent.first(() => go(href));
  };
  const running = bucket(c.status) === 'running';
  const list = usePrograms(c, running);
  const [askRaw, setAsk] = useState<{ cid: string; p: Program; act: 'stop' | 'restart' } | null>(null);
  // A confirmation belongs to the computer it was opened on: after a switch it is closed.
  const ask = askRaw && askRaw.cid === c.id ? askRaw : null;
  // The warned Dismiss of a held action this tab sent: asked first, on the computer it was opened on.
  const [dropRaw, setDrop] = useState<{ cid: string; p: Program; hold: string | undefined } | null>(null);
  const drop = dropRaw && dropRaw.cid === c.id ? dropRaw : null;
  const busy = useMemo(() => {
    const mine: Record<string, 'busy' | 'pending' | 'failed'> = {};
    for (const [k, v] of Object.entries(ops.busy)) if (k.startsWith(`${c.id}:`)) mine[k.slice(c.id.length + 1)] = v;
    return mine;
  }, [ops.busy, c.id]);
  const press = (p: Program, a: ProgramAct) => ops.press(c, p, a, () => void list.refetch());

  const request = (p: Program, a: 'start' | 'stop' | 'restart') => (p.system && a !== 'start' ? setAsk({ cid: c.id, p, act: a }) : void press(p, a));

  // Logs through the shell's page link and the Logs page's own logsLinkFor: this program on this computer inside
  // the Hub; no Logs control when this load hides Logs (there is no classic page to fall back to).
  const logsLink = usePageLink('logs');
  const logsHref = (p: Program) => logsLinkFor({ computer: selOf(c), program: p.id });
  const openLogs = (p: Program) => {
    if (!logsLink) return;
    if (logsLink.kind === 'hub') go(logsHref(p));
    else followPageLink(logsLink, go);
  };
  const system = (list.data ?? []).filter((p) => p.system);
  useWindowRequest('program-', running && !!subjectOf(c).server && list.isPending, (request) => {
    if (!running || !subjectOf(c).server || list.isError || ask || drop) return;
    // A user program changes immediately from its menu. A link may only show a system program's question.
    const [p, ...others] = system.filter((row) => request === `stop.${row.id}` || request === `restart.${row.id}`);
    if (!p || others.length || busy[p.id] === 'busy' || busy[p.id] === 'pending') return;
    const act = request.startsWith('stop.') ? 'stop' : 'restart';
    if (p.can[act]) setAsk({ cid: c.id, p, act });
  });
  const systemProblems = system.filter((p) => PROGRAM_ATTENTION.has(p.state)).length;
  const groups = [
    ...GROUPS.map((id) => ({ id, label: t(`prog.group.${id}`) })),
    {
      id: 'system',
      label: t('prog.systemTitle'),
      defaultCollapsed: true,
      ...(systemProblems ? { extra: <StatusPill plain tone="warn" dot>{t('prog.systemProblems', { count: systemProblems })}</StatusPill> } : {}),
    },
  ];

  const columns = useMemo(
    () => [
      // The row's mark: a program of yours, or one of Hoody's own; red when it needs a look.
      col.display({
        id: 'mark',
        meta: { list: 'lead', table: false },
        cell: (x) => <IconMark icon={x.row.original.system ? 'host' : 'programs'} tone={PROGRAM_ATTENTION.has(x.row.original.state) ? 'danger' : 'neutral'} />,
      }),
      col.accessor('name', { header: t('prog.col.name'), meta: { pinned: true, list: 'primary', listWraps: true, label: t('prog.col.name') }, cell: (x) => x.getValue() }),
      col.accessor('state', {
        header: t('prog.col.state'),
        meta: {
          size: 'fit',
          fitMetrics: statusPillMetrics(true),
          fitText: (r: Program) => {
            const b = busy[r.id];
            return t(b === 'busy' ? 'op.busy.prog' : b === 'pending' ? 'op.pill.pending' : b === 'failed' ? 'op.pill.failed' : `prog.state.${r.state}`);
          },
          list: 'status',
          label: t('prog.col.state'),
        },
        cell: (x) => {
          const b = busy[x.row.original.id];
          if (b === 'busy') return <StatusPill plain tone="info" dot>{t('op.busy.prog')}</StatusPill>;
          // Short state words; the full sentence is the word's tip (a press or a resting mouse shows it, and while it
          // shows it describes the word): the row's state slot is too narrow for the sentence.
          const k = `${c.id}:${x.row.original.id}`;
          if (b === 'pending')
            return (
              <StatusPill plain tone="warn" dot tip={t(ops.elsewhere[k] || ops.foreign[k] ? 'op.pendingElsewhere' : 'op.pending')}>
                {t('op.pill.pending')}
              </StatusPill>
            );
          if (b === 'failed')
            return (
              <StatusPill plain tone="danger" dot tip={t('op.failed')}>
                {t('op.pill.failed')}
              </StatusPill>
            );
          return <StatusPill plain tone={TONE[x.getValue()] ?? 'neutral'} dot>{t(`prog.state.${x.getValue() as ProgramState}`)}</StatusPill>;
        },
      }),
      // Line 2, one quiet note: how long it has been up, its ports, whether it starts with the computer, and the way
      // to its logs (this program on this computer; absent when this load hides Logs).
      col.display({
        id: 'facts',
        meta: { list: 'meta', listWraps: true, table: false },
        cell: (x) => {
          const r = x.row.original;
          const facts = [
            ...(r.uptimeSeconds === null ? [] : [t('prog.row.up', { time: upText(r.uptimeSeconds, t) })]),
            ...(r.ports.length ? [t('prog.row.port', { count: r.ports.length, ports: r.ports.join(', ') })] : []),
            ...(r.boot === null ? [] : [t(r.boot ? 'prog.row.boot.on' : 'prog.row.boot.off')]),
            ...(r.system ? [t('prog.row.system')] : []),
          ];
          const text = facts.join(SEP);
          if (!logsLink) return <RowNote>{text}</RowNote>;
          return (
            <Row gap={1} wrap align="center">
              {text ? <RowNote>{text}</RowNote> : null}
              {logsLink.kind === 'hub' ? (
                <Link variant="nav" href={logsHref(r)}>
                  {t('prog.logs')} {t('nav.more')}
                </Link>
              ) : (
                <TextButton onPress={() => followPageLink(logsLink, go)}>
                  {t('prog.logs')} {t('nav.more')}
                </TextButton>
              )}
            </Row>
          );
        },
      }),
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [t, busy, go, list, c.id, ops, logsLink],
  );

  const view = useDataView<Program>({
    rows: list.isPending ? undefined : (list.data ?? []),
    columns,
    getRowId: (p) => p.id,
    isLoading: list.isPending,
    error: list.error,
    search: ['name'],
    sort: 'name',
    param: 'p',
  });

  // Not running, or no known server (the programs read then has no target and never runs): the section says why in
  // the place of its list, never an empty list or an error.
  if (!running) {
    return <AnatomySection headingStyle="group" id="computer-programs" title={t('prog.title')} state={{ kind: 'notHere', icon: 'stop', title: t('prog.notRunning', { name: c.name }), body: t('prog.notRunning.body') }} />;
  }
  if (!subjectOf(c).server) {
    return <AnatomySection headingStyle="group" id="computer-programs" title={t('prog.title')} state={{ kind: 'notHere', icon: 'info', title: t('prog.noServer'), body: t('prog.noServer.body') }} />;
  }
  // Nothing read and the computer did not answer at all (core reachOf): the shared not-reachable state.
  if (list.error && !list.data && reachOf(list.error) === 'unreachable') {
    return <UnreachableState size="sm" computer={c.name} lastSeen={list.dataUpdatedAt || undefined} onRetry={() => void list.refetch()} retrying={list.isFetching} error={list.error} />;
  }

  // Every action of a row, declared once (kit actions): the row's next step, when it has one, is its one word on line 2
  // (a failed or stopped program's Start, Check for a lost answer, Check on Programs for a change sent from there),
  // and the rest are in its ⋯ menu.
  const rowActions = (p: Program): RowActionEntry[] => {
    // What it can do is the shared program model's, as on the Programs page (data.ts programsOf).
    const can = p.can;
    const held = busy[p.id] === 'busy' || busy[p.id] === 'pending';
    const k = `${c.id}:${p.id}`;
    const pending = busy[p.id] === 'pending';
    const away = pending && (ops.elsewhere[k] || ops.foreign[k]);
    // A program that failed or ended has its fix as the one inline button: Start again, as the Programs page offers
    // it (Restart is for a running program; a port-range program starts per port only, so it has no whole Start).
    const fix = (p.state === 'failed' || p.state === 'ended') && !busy[p.id];
    // A stopped program of yours has Start as its word too: it is what one comes here to press.
    const idle = !p.system && (p.state === 'stopped' || p.state === 'idle') && !busy[p.id];
    const startWord = (fix || idle) && can.start;
    const restartWord = fix && !can.start && can.restart;
    const out: RowActionEntry[] = [];
    if (away && programsLink) out.push({ id: 'programs', label: t('op.checkOnPrograms'), icon: 'programs', inline: true, ...asCurrent.off, onAction: openPrograms });
    if (pending && !away) {
      out.push({ id: 'check', label: t('outcome.check'), inline: true, onAction: () => { void list.refetch().then((r) => { if (!r.isError) void ops.settled(c.id, p.id, c); }); } });
    }
    if (can.start) out.push({ id: 'start', label: t('prog.start'), icon: 'play', isDisabled: held, ...(startWord ? { inline: true } : {}), onAction: () => request(p, 'start') });
    if (can.restart) out.push({ id: 'restart', label: t('prog.restart'), icon: 'reload', isDisabled: held, ...(restartWord ? { inline: true } : {}), onAction: () => request(p, 'restart') });
    if (can.stop) out.push({ id: 'stop', label: t('prog.stop'), icon: 'stop', isDisabled: held, onAction: () => request(p, 'stop') });
    if (pending && !ops.elsewhere[k] && !ops.foreign[k] && ops.canDismiss) {
      out.push({ id: 'dismiss', label: t('held.dismiss'), icon: 'x', onAction: () => setDrop({ cid: c.id, p, hold: ops.holdShown(c.id, p.id) }) });
    }
    if (logsLink) out.push({ id: 'logs', label: t('prog.logs'), icon: 'logs', onAction: () => openLogs(p) });
    return out;
  };

  // Shown once, in the bar or (for a list read whole and empty) in the empty state, never both.
  const why = asCurrent.why ? { disabledReason: asCurrent.why } : {};
  const launch = { id: 'launch-app', label: t('prog.launchApp'), icon: 'plus' as const, ...why, onPress: () => toPrograms(appsLinks.launch) };
  const add = { id: 'new-program', label: t('prog.newProgram'), icon: 'plus' as const, ...why, onPress: () => toPrograms(programsLinks.newProgram) };
  const listEmpty = !list.isPending && !list.error && (list.data ?? []).length === 0;
  const emptyLaunch = programsLink ? (
    <Button variant="primary" icon={launch.icon} {...asCurrent.off} onPress={launch.onPress}>
      {t('prog.launchApp')}
    </Button>
  ) : undefined;
  const emptyAdd = programsLink ? (
    <Button variant="secondary" icon={add.icon} {...asCurrent.off} onPress={add.onPress}>
      {t('prog.newProgram')}
    </Button>
  ) : undefined;

  // The plate: your own programs by what they are doing now, each figure with the names it counts; Hoody's own apart.
  const mine = (list.data ?? []).filter((p) => !p.system);
  const named = (rows: readonly Program[], none: string) => {
    if (!rows.length) return none;
    const names = rows.slice(0, NAMED).map((p) => p.name).join(', ');
    return rows.length > NAMED ? t('prog.glance.more', { names, count: rows.length - NAMED }) : names;
  };
  const attention = mine.filter((p) => PROGRAM_ATTENTION.has(p.state));
  const up = mine.filter((p) => p.state === 'running');
  const down = mine.filter((p) => !PROGRAM_ATTENTION.has(p.state) && p.state !== 'running');
  const systemUp = system.filter((p) => p.state === 'running').length;
  const plate: PlateStat[] = [
    { label: t('prog.glance.running'), value: up.length, detail: named(up, t('prog.glance.running.none')), ...(up.length ? { dot: 'ok' as const } : {}) },
    { label: t('prog.glance.attention'), value: attention.length, detail: named(attention, t('prog.glance.attention.none')), ...(attention.length ? { dot: 'danger' as const } : {}) },
    { label: t('prog.glance.stopped'), value: down.length, detail: named(down, t('prog.glance.stopped.none')) },
    {
      label: t('prog.glance.system'),
      value: system.length,
      detail: systemProblems
        ? t('prog.systemProblems', { count: systemProblems })
        : !system.length
          ? t('prog.glance.system.none')
          : systemUp === system.length
            ? t('prog.glance.system.ok')
            : t('prog.glance.system.some', { count: systemUp }),
      ...(systemProblems ? { dot: 'warn' as const } : {}),
    },
  ];

  return (
    <TabColumn gap={2}>
      {list.data && !listEmpty ? <FeaturePlate id="programs-glance" label={t('prog.glance.title')} items={plate} /> : null}
      <AnatomySection
        headingStyle="group"
        id="computer-programs"
        title={t('prog.title')}
        description={t('prog.lede', { name: c.name })}
        state={{ kind: 'ready' }}
        {...(programsLink && !listEmpty ? { actions: { primary: launch, secondary: [add] } } : {})}
        flush
      >
        <DataTable
          label={t('prog.title')}
          countLabel={(n) => t('count.programs', { count: n })}
          view={view}
          columns={columns}
          onRowAction={false}
          onRetry={() => void list.refetch()}
          onRefresh={() => void list.refetch()}
          search={t('prog.search')}
          actions={rowActions}
          fill={false}
          presentation="list"
          railLayout={{ standalone: true }}
          railTextWord
          groupBy={groupOf}
          groups={groups}
          empty={<EmptyState icon="programs" size="sm" picture={<Drawing art={artPrograms} />} title={t('prog.empty')} body={t('prog.emptyBody')} action={emptyLaunch} secondary={emptyAdd} />}
          noViewMenu
        />
      </AnatomySection>
      <ConfirmDialog sign="program" overlayId="computers-programs-confirm-dialog"
        isOpen={ask !== null}
        onOpenChange={(o) => !o && setAsk(null)}
        title={ask ? t(`prog.ask.${ask.act}`, { name: ask.p.name }) : ''}
        body={t('prog.ask.body')}
        confirmLabel={ask ? t(`prog.${ask.act}`) : ''}
        // Stop and restart are plain confirms with the accent action: nothing is deleted.
        onConfirm={() => {
          const a = ask;
          setAsk(null);
          if (a) void press(a.p, a.act);
        }}
      />
      <ConfirmDialog sign="program" overlayId="computers-programs-held-dismiss"
        isOpen={drop !== null}
        onOpenChange={(o) => !o && setDrop(null)}
        title={t('held.dismissTitle')}
        body={t('held.dismissBodyChange')}
        confirmIcon="x"
        confirmLabel={t('held.dismissGo')}
        onConfirm={() => {
          const d = drop;
          setDrop(null);
          if (d) void ops.dismiss(c.id, d.p.id, c, d.hold ?? '');
        }}
      />
    </TabColumn>
  );
}
