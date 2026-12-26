// The scripts table: one row per script across every ready computer. Search, filters, grouping by computer
// (only when more than one computer shows), a frameless ⋯ menu per row, and each unreadable computer's note
// folded into its own group header.
import { Band, Button, ComputerMark, ComputerReads, DataTable, EmptyState, GroupNotes, Icon, InfoTip, InlineActions, RestartLine, RowNote, StatusPill, Tag, createColumnHelper, useDataView, useServerTips, useStrings, type DataView, type ComputerReadFailure, type GroupNote, type RowActionEntry, type TableGroup, type Tone, Drawing, artScript } from '@kit';
import { useMemo, type ReactNode } from 'react';
import { deletedUnread, TEMPLATES, writable } from '../logic';
import { cronOf, schedText } from './schedWords';
import strings from '../strings.en.json';
import type { CompScripts, ScriptItem } from '../types';
import s from './parts.module.css';

const col = createColumnHelper<ScriptItem>();
/** Status tones shared by the list and script detail. */
export const TONE: Record<NonNullable<ScriptItem['status']>, Tone> = { failing: 'danger', working: 'ok', off: 'neutral' };

/** Show a script’s latest status with its tone and label. */
export function StatusChip({ status }: { status: ScriptItem['status'] }) {
  const t = useStrings(strings);
  if (!status) return <span className={s.faint}>—</span>;
  return (
    <StatusPill tone={TONE[status]} dot columnLabels={[t('status.working'), t('status.failing'), t('status.off')]}>
      {t(`status.${status}`)}
    </StatusPill>
  );
}

export type RowVerb = 'open' | 'test' | 'delete' | 'toggle' | 'run' | 'ai';

/** The one data view of the table: search, the Status and Computer chips, sort and paging, all kept in the URL. */
export function useScriptsView(items: ScriptItem[] | undefined, computers: CompScripts[], loading: boolean, error: unknown) {
  const t = useStrings(strings);
  const ready = computers.filter((c) => c.state === 'on' && !c.err);

  const columns = useMemo(
    () => [
      col.accessor('name', {
        header: t('col.name'),
        meta: { pinned: true, list: 'primary', wraps: true, listWraps: true, minWidth: 220 },
        cell: (c) => (
          <span className={s.tool}>
            <Icon
              name={c.row.original.schedule ? 'schedules' : c.row.original.keyed ? 'key' : 'scripts'}
              size="sm"
              tone="muted"
            />
            <span className={s.toolText}>
              <span className={s.nameCell}>
                <bdi><strong>{c.getValue()}</strong></bdi>
                {c.row.original.managed ? <Tag>{t('tag.idea')}</Tag> : null}
                {c.row.original.group === 'old' ? <Tag>{t('tag.readOnly')}</Tag> : null}
              </span>
              {c.row.original.description && <RowNote><bdi>{c.row.original.description}</bdi></RowNote>}
            </span>
          </span>
        ),
      }),
      col.accessor((r) => r.status ?? 'none', { id: 'status', header: t('col.status'), meta: { width: '154px', priority: 1, list: 'status', wraps: true, listWraps: true },
        cell: ({ row: { original: item } }) => (
          <span className={s.toolText}>
            <StatusChip status={item.status} />
            {item.lastRun && <RowNote><bdi className={item.lastRun === 'failed' ? s.failedN : undefined}>{t(`lastRun.${item.lastRun}`)}</bdi></RowNote>}
          </span>
        ) }),
      col.accessor('pattern', {
        header: t('col.address'),
        meta: { width: '166px', priority: 1, wraps: true },
        // The tip says which file is behind the pattern and what `:id` or `*` stand for, or why the file is not served.
        cell: (c) =>
          c.row.original.served ? (
            <InfoTip text={c.row.original.routeTip} subject={c.getValue()}>
              <span className={s.mono}><bdi dir="ltr">{c.getValue()}</bdi></span>
            </InfoTip>
          ) : (
            <InfoTip text={c.row.original.routeTip} subject={t('route.notServed')}>
              <span className={s.faint}>{t('route.notServed')}</span>
            </InfoTip>
          ),
      }),
      col.accessor('calls', {
        header: t('col.calls'),
        meta: { align: 'end', width: '176px', priority: 2, wraps: true },
        // The failed calls stand under the count in the table (parts.module.css .calls), so no language cuts their number;
        // a list row and the terminal say both on one line, with the dot between them.
        cell: (c) => {
          const v = c.getValue();
          if (v === null) return <span className={s.faint}>—</span>;
          const f = c.row.original.failed ?? 0;
          return (
            <span className={s.calls}>
              {t('calls.today', { count: v })}
              {f > 0 ? <span className={s.failedN}><span className={s.callsDot}> · </span><bdi>{t('calls.failedN', { count: f })}</bdi></span> : null}
            </span>
          );
        },
      }),
      col.accessor((r) => (r.keyed ? 'key' : 'open'), { id: 'access', header: t('col.access'), meta: { width: '92px', priority: 3 }, cell: (c) => t(c.row.original.keyed ? 'access.key' : 'access.open') }),
      col.accessor((r) => r.schedule ?? '', {
        id: 'runs',
        header: t('col.runs'),
        meta: { width: '148px', priority: 4, wraps: true },
        cell: (c) => {
          // In words on the shared preset model; any other expression as written.
          const cron = cronOf(c.row.original.schedule);
          return cron ? <span className={schedText(t, cron) ? undefined : s.mono}>{schedText(t, cron) ?? cron}</span> : <span className={s.faint}>—</span>;
        },
      }),
    ],
    [t],
  );

  const view = useDataView<ScriptItem>({
    rows: items,
    columns,
    getRowId: (r) => r.id,
    search: ['name', 'route', 'pattern', 'compName', 'description'],
    filters: [
      {
        id: 'status',
        label: t('filter.status'),
        value: (r) => r.status ?? 'none',
        options: [
          { value: 'failing', label: t('status.failing') },
          { value: 'working', label: t('status.working') },
          { value: 'off', label: t('status.off') },
          { value: 'none', label: t('status.none') },
        ],
      },
      ...(computers.length > 1 ? [{ id: 'computer', label: t('filter.computer'), value: (r: ScriptItem) => r.compHandle, options: ready.map((c) => ({ value: c.handle, label: c.name, mark: <ComputerMark color={c.color} /> })) }] : []),
    ],
    sort: 'name',
    pageSize: 50,
    isLoading: loading,
    error,
  });
  return { view, columns };
}

export interface ListProps {
  view: DataView<ScriptItem>;
  columns: ReturnType<typeof useScriptsView>['columns'];
  computers: CompScripts[];
  items: ScriptItem[] | undefined;
  onRetry: () => void;
  onAction: (i: ScriptItem, a: RowVerb) => void;
  onNew: () => void;
  onDeleted: () => void;
  canCreate: boolean;
  deletedCount: number;
  /** The Exec folder shown: the idea links keep it. */
  exec: number;
  /** Below the table: the Advanced section (folder switch). */
  foot?: ReactNode;
  /** At the top, while no script is open: this browser's New script builds (parts/Building). */
  building?: ReactNode;
}

/** Group scripts by computer and keep inaccessible computers visible. */
export function ScriptsList(p: ListProps) {
  const t = useStrings(strings);
  const serverTips = useServerTips();
  // Grouped by computer once the page lists more than one: an unreadable computer's reason sits in its own
  // group header (no band wedged between header and rows). A computer with neither scripts nor a problem is hidden.
  const multi = p.computers.length > 1;

  const actions = (i: ScriptItem): readonly RowActionEntry[] => {
    const w = writable(i, p.computers.find((c) => c.id === i.compId)?.caps ?? null);
    return [
      { id: 'open', label: t('menu.open'), icon: 'arrow-right', onAction: () => p.onAction(i, 'open') },
      { id: 'test', label: t('menu.test'), icon: 'play', key: 't', onAction: () => p.onAction(i, 'test') },
      ...(i.served ? [{ id: 'copy', label: t(i.dynamic ? 'menu.copyPattern' : 'menu.copy'), icon: 'copy' as const, copy: `${p.computers.find((c) => c.id === i.compId)?.origin ?? ''}${i.pattern}`, onAction: () => undefined }] : []),
      ...(w === 'ok'
        ? ([
            { id: 'toggle', label: t(i.status === 'off' ? 'menu.on' : 'menu.off'), icon: i.status === 'off' ? 'play' : 'pause', onAction: () => p.onAction(i, 'toggle') },
            // A run sends no caller key and no force (parts/runScript.ts): a script with a key is refused there, so its Run is off
            // with the Overview's reason, never sent to be refused.
            ...(i.schedule ? [{ id: 'run', label: t('menu.run'), icon: 'play', ...(i.keyed ? { isDisabled: true, disabledReason: t('overview.runWhy.keyed') } : {}), onAction: () => p.onAction(i, 'run') }] : []),
            { id: 'ai', label: t('ai.primary'), icon: 'sparkle', onAction: () => p.onAction(i, 'ai') },
          ] as RowActionEntry[])
        : []),
      '-',
      { id: 'delete', label: t('menu.delete'), icon: 'trash', tone: 'danger', isDisabled: w === 'old', ...(w === 'old' ? { disabledReason: t('group.problem.old') } : {}), onAction: () => p.onAction(i, 'delete') },
    ];
  };

  const anyReady = p.computers.some((c) => c.state === 'on' && !c.err);
  const problemOf = (c: CompScripts): string | null => (c.state !== 'on' ? c.state : c.err ? c.err : !c.caps?.revisions ? 'old' : null);
  // An older Scripts program comes with an older computer: the restart that brings the new one stands behind the words. `named`:
  // no group header says which computer it is.
  const old = (c: CompScripts, named = false) => <RestartLine computer={c} named={named} onReady={p.onRetry}>{t('group.problem.old')}</RestartLine>;
  const failures: ComputerReadFailure[] = p.computers.filter((c) => c.readError).map((c) => ({
    id: c.id, name: c.name, error: c.readError, retry: p.onRetry,
  }));
  const groups: TableGroup[] | undefined = multi
    ? p.computers.filter((c) => !c.readError).map((c) => {
        const why = p.items ? problemOf(c) : null;
        return {
          id: c.handle,
          label: c.name,
          ...serverTips(c.id),
          ...(why ? { text: why === 'old' ? old(c) : t(`group.problem.${why}` as never), showEmpty: true } : {}),
        };
      })
    : undefined;
  // No script at all: the table draws its empty state and no group, so each computer's note names it above the list
  // (the kit's GroupNotes). One computer with scripts and a note (e.g. old kit): no group header exists, so the note
  // names the computer in toolbarNote.
  const none = p.items !== undefined && p.items.length === 0;
  const oldAbove = none && !p.view.activeId ? p.computers.filter((c) => !c.readError && problemOf(c) === 'old') : [];
  const above: GroupNote[] = none && !p.view.activeId ? p.computers.flatMap((c) => { const why = c.readError ? null : problemOf(c); return why && why !== 'old' ? [{ id: c.id, of: c.name, text: t(`group.problem.${why}` as never) }] : []; }) : [];
  const loneComp = !none && !multi && p.computers[0] && p.items && !p.view.activeId ? p.computers[0] : null;
  const loneWhy = loneComp ? problemOf(loneComp) : null;
  const lone = loneComp && loneWhy === 'old' ? <Band flush size="table">{old(loneComp, true)}</Band> : loneComp && loneWhy ? <GroupNotes name={loneComp.name} named notes={[{ id: loneWhy, text: t(`group.problem.${loneWhy}` as never) }]} /> : null;

  return (
    <div className={s.listWrap}>
      {p.view.activeId ? null : p.building}
      {above.length > 0 || oldAbove.length > 0 || failures.length > 0 ? (
        <div data-group-notes-empty="">
          <ComputerReads failures={failures} />
          <GroupNotes notes={above} />
          {oldAbove.map((c) => <Band key={c.id} flush size="table">{old(c, true)}</Band>)}
        </div>
      ) : null}
      <DataTable
        fill={!none}
        railLayout={{ omitEmptyLead: true }}
        label={t('title')}
        columns={p.columns}
        view={p.view}
        onRetry={p.onRetry}
        onRefresh={p.onRetry}
        storageKey="scripts"
        groupBy={multi ? (r) => r.compHandle : undefined}
        groups={groups}
        {...(lone ? { toolbarNote: lone } : {})}
        actions={actions}
        countLabel={(n) => t('count', { count: n })}
        // Also there when the deleted scripts could not be read: the drawer says so and reads them again.
        toolbarActions={p.deletedCount > 0 || p.computers.some(deletedUnread) ? [
          { id: 'deleted', icon: 'history', iconOnly: true, label: p.deletedCount > 0 ? t('action.deleted', { count: p.deletedCount }) : t('deleted.title'), onPress: p.onDeleted },
        ] : []}
        empty={
          anyReady ? (
            <EmptyState
              size="sm"
              icon="scripts"
              picture={<Drawing art={artScript} />}
              title={t('empty.title')}
              body={t('empty.body')}
              action={
                p.canCreate ? (
                  <Button variant="primary" icon="plus" onPress={p.onNew}>
                    {t('action.new')}
                  </Button>
                ) : undefined
              }
              secondary={
                <InlineActions
                  label={t('new.ideas')}
                  actions={TEMPLATES.slice(0, 3).map((x) => ({ id: `idea-${x.name}`, label: t(`idea.${x.name}` as never), href: `/scripts/new?idea=${x.name}${p.exec === 1 ? '' : `&exec=${p.exec}`}` }))}
                />
              }
            />
          ) : undefined
        }
      />
      {p.foot}
    </div>
  );
}
