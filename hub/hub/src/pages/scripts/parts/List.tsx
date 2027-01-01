// The scripts table: one row per script across every ready computer. Search, filters, grouping by computer
// (only when more than one computer shows), a frameless ⋯ menu per row, and each unreadable computer's note
// folded into its own group header.
import { hubLocale, ActionMenu, Band, Button, ComputerMark, ComputerReads, DataTable, EmptyState, GroupNotes, PixelSign, MarkCell, SignText, usePageLink, useGo, openOutside, type MenuEntry, usePresentation, InfoTip, InlineActions, RestartLine, RowNote, StartBehind, StatusPill, Tag, createColumnHelper, useCellPlace, useDataView, useServerTips, useContainerNarrow, useStrings, TextButton, type DataView, type ComputerReadFailure, type GroupNote, type RowActionEntry, type TableGroup, type Tone, Drawing, artScript } from '@kit';
import { computerSel, hostEnv } from '@core';
import { useMemo, type ReactNode } from 'react';
import { links as computerLinks } from '../../computers/links';
import { useScriptsTarget } from '../data';
import { scriptTerminal } from '../links';
import { useScriptEntries, type RowVerb } from '../entries';
import { deletedUnread, TEMPLATES } from '../logic';
import { cronOf, schedText } from './schedWords';
import strings from '../strings.en.json';
import type { CompScripts, ScriptItem } from '../types';
import s from './parts.module.css';
import b from './Bench.module.css';

const col = createColumnHelper<ScriptItem>();
/** A web page (the start page's area is two thirds wide); the terminal keeps its own columns. */
const WEB = hostEnv().browserPage === true;
/** A phone's row: name and state on the first line, the description over the whole width, then the address; Test is in its menu. */
const usePhone = (): boolean => useContainerNarrow(520) && WEB;
/** Status tones shared by the list and script detail. */
export const TONE: Record<NonNullable<ScriptItem['status']>, Tone> = { failing: 'danger', working: 'ok', off: 'neutral' };

/** Show a script’s latest status with its tone and label. */
export function StatusChip({ status }: { status: ScriptItem['status'] }) {
  const t = useStrings(strings);
  if (!status) return <span className={s.faint}>—</span>;
  const pill = (
    <StatusPill tone={TONE[status]} dot columnLabels={[t('status.working'), t('status.failing'), t('status.off')]}>
      {t(`status.${status}`)}
    </StatusPill>
  );
  return WEB ? <span className={b.whole}>{pill}</span> : pill;
}

/** The second line of the state: in a terminal only the table has room for it. */
function LastRun({ children }: { children: ReactNode }) {
  const place = useCellPlace();
  return WEB || place === 'table' ? children : null;
}

/** Its schedule is written and the computer does not have it, so it never runs: said wherever the list has a line for it, with
 *  the reason on the word. */
const notRunning = (t: ReturnType<typeof useStrings<typeof strings>>) => (
  <RowNote><InfoTip text={t('lastRun.notRunningWhy')} subject={t('lastRun.notRunning')}><bdi className={s.failedN}>{t('lastRun.notRunning')}</bdi></InfoTip></RowNote>
);

/** What the search reads: texts, not column ids, for the description, the route and the computer have no column of their own. */
const searched = (r: ScriptItem): readonly (string | null | undefined)[] => [r.name, r.route, r.pattern, r.compName, r.description];

/** The one data view of the table: search, the Status and Computer chips, sort and paging, all kept in the URL. */
export function useScriptsView(items: ScriptItem[] | undefined, computers: CompScripts[], loading: boolean, error: unknown) {
  const t = useStrings(strings);
  const ready = computers.filter((c) => c.state === 'on' && !c.err);
  const phone = usePhone();
  // On a card the state is a line under the name and the description: beside them it left a few letters of width.
  const cards = usePresentation('scripts')[0] === 'cards';

  const columns = useMemo(
    () => [
      col.accessor('name', {
        header: t('col.name'),
        meta: { pinned: true, list: 'primary', wraps: true, listWraps: true, minWidth: WEB ? 232 : 220 },
        cell: function ScriptName(c) {
          const place = useCellPlace();
          const table = place === 'table' && WEB;
          const item = c.row.original;
          return (
            <MarkCell mark={<PixelSign name="scripts" />}>
              <span className={table ? `${s.toolText} ${b.tableName}` : WEB ? `${s.toolText} ${b.listName}` : s.toolText}>
                <span className={phone ? `${s.nameCell} ${b.phoneName}` : s.nameCell}>
                  <bdi><strong>{c.getValue()}</strong></bdi>
                  {item.managed ? <Tag>{t('tag.idea')}</Tag> : null}
                  {phone && item.status ? <span className={b.phoneState}><StatusChip status={item.status} /></span> : null}
                </span>
                {phone && item.lastRun === 'notRunning' ? notRunning(t) : null}
                {item.description && (WEB || place === 'table') && <RowNote cut={table}><bdi>{item.description}</bdi></RowNote>}
              </span>
            </MarkCell>
          );
        },
      }),
      col.accessor((r) => r.status ?? 'none', { id: 'status', header: t('col.status'), meta: { width: WEB ? '136px' : '154px', priority: 1, list: phone ? false : cards ? 'meta' : 'status', wraps: true, listWraps: true },
        cell: ({ row: { original: item } }) => (
          <span className={s.toolText}>
            <StatusChip status={item.status} />
            {item.lastRun === 'notRunning' ? notRunning(t)
              : item.lastRun && <LastRun><RowNote><bdi className={item.lastRun === 'failed' ? s.failedN : undefined}>{t(`lastRun.${item.lastRun}`)}</bdi></RowNote></LastRun>}
          </span>
        ) }),
      col.accessor('calls', {
        // On the web the next column starts at its left edge: 16 px more keep the number and the address apart.
        header: WEB ? () => <span className={b.apart}>{t('col.calls')}</span> : t('col.calls'),
        meta: { align: 'end', label: t('col.calls'), width: WEB ? '136px' : '176px', priority: WEB ? 1 : 2, wraps: true },
        // The failed calls stand under the count in the table (parts.module.css .calls), so no language cuts their number;
        // a list row and the terminal say both on one line, with the dot between them.
        cell: (c) => {
          const v = c.getValue();
          if (v === null) return <span className={WEB ? `${s.faint} ${b.apart}` : s.faint}>—</span>;
          const f = c.row.original.failed ?? 0;
          return (
            <span className={WEB ? `${s.calls} ${b.apart}` : s.calls}>
              {WEB ? v.toLocaleString(hubLocale()) : t('calls.today', { count: v })}
              {f > 0 ? <span className={s.failedN}><span className={s.callsDot}> · </span><bdi>{t('calls.failedN', { count: f })}</bdi></span> : null}
            </span>
          );
        },
      }),
      // On the web this is the address column: the search and a link's `sort=pattern` go by the address.
      col.accessor((r) => (WEB ? r.pattern : r.schedule ?? ''), {
        id: WEB ? 'pattern' : 'runs',
        header: t(WEB ? 'bench.how' : 'col.runs'),
        meta: { width: WEB ? '184px' : '148px', priority: 1, wraps: true, list: 'meta', listWraps: true },
        cell: (c) => {
          // On the web one column says what starts it: its address, and its schedule under it.
          if (WEB) {
            const i = c.row.original;
            const at = cronOf(i.schedule);
            return (
              <span className={s.toolText}>
                <InfoTip text={i.routeTip} subject={i.served ? i.pattern : t('route.notServed')}>
                  {i.served ? <span className={s.mono}><bdi dir="ltr">{i.pattern}</bdi></span> : <span className={s.faint}>{t('route.notServed')}</span>}
                </InfoTip>
                {at ? <RowNote>{schedText(t, at) ?? at}</RowNote> : null}
              </span>
            );
          }
          // In words on the shared preset model; any other expression as written.
          const cron = cronOf(c.row.original.schedule);
          return cron ? <span className={schedText(t, cron) ? undefined : s.mono}>{schedText(t, cron) ?? cron}</span> : <span className={s.faint}>—</span>;
        },
      }),
      ...(WEB ? [] : [col.accessor('pattern', {
        header: t('col.address'),
        meta: { width: '166px', priority: 1, wraps: true, list: 'meta', listWraps: true },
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
      })]),
      col.accessor((r) => (r.keyed ? 'key' : 'open'), { id: 'access', header: t('col.access'), meta: { width: '92px', priority: 3 }, cell: (c) => c.row.original.keyed ? <SignText sign={{ pixel: 'key' }}>{t('access.key')}</SignText> : t('access.open') }),
    ],
    [t, phone, cards],
  );

  const view = useDataView<ScriptItem>({
    rows: items,
    columns,
    getRowId: (r) => r.id,
    search: searched,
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
  /** At the top, while no script is open: this browser's New script builds (parts/Building). */
  building?: ReactNode;
}

export function ScriptComputerMenu({ computer }: { computer: CompScripts }) {
  const t = useStrings(strings);
  const items = useComputerEntries(computer);
  if (!items.length) return null;
  // In a group's line it is the same "…" as in the rows under it: a button called "Computer" read as a second filter.
  return <ActionMenu items={items} title={computer.name} titleIsData label={t('computer.open', { name: computer.name })} />;
}

/** The page's own "…": the ways into the computer where the page shows one alone, then another script folder. `off`: why no
 *  folder can be opened now. */
export function ScriptsMenu({ computer, onFolder, off }: { computer?: CompScripts | undefined; onFolder: () => void; off?: string }) {
  const t = useStrings(strings);
  const ways = useComputerEntries(computer);
  const items: MenuEntry[] = [...ways, ...(ways.length ? ['-' as const] : []), { id: 'folder', icon: 'files', label: t('folder.other'), opens: true, ...(off !== undefined ? { isDisabled: true, disabledReason: off } : {}), onAction: onFolder }];
  // Its own name: in the terminal an open script's "More actions" stands on the same page.
  return <ActionMenu items={items} label={t('menu.page')} />;
}

/** The ways into a computer; none where there is no page or program to open. */
function useComputerEntries(computer: CompScripts | undefined): MenuEntry[] {
  const t = useStrings(strings);
  const go = useGo();
  const computers = usePageLink('computers');
  const target = useScriptsTarget();
  if (!computer) return [];
  const handle = computerSel(computer);
  const terminal = computer.state === 'on' ? scriptTerminal(target, computer.id) : '';
  const items: MenuEntry[] = [];
  if (terminal) items.push({ id: 'terminal', icon: 'terminal', label: t('computer.terminal'), onAction: () => openOutside(terminal) });
  if (computers?.kind === 'hub') {
    items.push({ id: 'desktop', icon: 'computer', label: t('computer.desktop'), onAction: () => go(computerLinks.desktop(handle)) });
    items.push({ id: 'computer', icon: 'computer', label: t('computer.open', { name: computer.name }), onAction: () => go(computerLinks.item(handle)) });
  }
  return items;
}

/** Group scripts by computer and keep inaccessible computers visible. */
export function ScriptsList(p: ListProps) {
  const t = useStrings(strings);
  const go = useGo(), computersPage = usePageLink('computers');
  const serverTips = useServerTips();
  const phone = usePhone();
  const [presentation, setPresentation] = usePresentation('scripts');
  // Grouped by computer once the page lists more than one: an unreadable computer's reason sits in its own
  // group header (no band wedged between header and rows). A computer with neither scripts nor a problem is hidden.
  const multi = p.computers.length > 1;

  const entries = useScriptEntries();
  const actions = (i: ScriptItem): readonly RowActionEntry[] => entries(i, { computers: p.computers, onAction: p.onAction, phone });

  const anyReady = p.computers.some((c) => c.state === 'on' && !c.err);
  // One still being read is counted in one line under the table; another computer without scripts says nothing.
  const reading = p.items ? p.computers.filter((c) => c.reading).length : 0;
  const problemOf = (c: CompScripts): string | null => (c.state !== 'on' ? c.state : c.err ? c.err : c.reading || (c.brief && !c.rows.length) ? null : !c.caps?.revisions ? 'old' : null);
  // An older Scripts program comes with an older computer: the restart that brings the new one stands behind the words. `named`:
  // no group header says which computer it is.
  const old = (c: CompScripts, named = false) => <RestartLine computer={c} named={named} onReady={p.onRetry}>{t('group.problem.old')}</RestartLine>;
  // One that is off has its Start behind the words, in the same way.
  const off = (c: CompScripts, named = false) => <StartBehind named={named} computer={{ id: c.id, name: c.name, project_id: c.projectId, server_name: c.serverName }} onReady={p.onRetry}>{t('group.problem.off')}</StartBehind>;
  // One that keeps its scripts private has the place where that is changed.
  const locked = (c: CompScripts, named = false) => {
    const words = t('group.problem.private');
    return <><span>{named ? t('group.named', { name: c.name, note: words }) : words} </span>{computersPage && <TextButton look="sentence" onPress={() => go(computerLinks.permissions(c.handle))}>{t('group.openAccess')}</TextButton>}</>;
  };
  const NOTES = { old, off, private: locked };
  /** The notes with a press of their own. */
  const pressed = (why: string | null): why is keyof typeof NOTES => why !== null && Object.hasOwn(NOTES, why);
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
          extraEnd: true,
          extra: <ScriptComputerMenu computer={c} />,
          ...(why ? { text: pressed(why) ? NOTES[why](c) : t(`group.problem.${why}` as never), showEmpty: true } : {}),
          // Scripts that could not be read are not none: no number beside the name.
          ...(why && why !== 'old' && WEB ? { countLabel: '' } : {}),
        };
      })
    : undefined;
  // No script at all: the table draws its empty state and no group, so each computer's note names it above the list
  // (the kit's GroupNotes). One computer with scripts and a note (e.g. old kit): no group header exists, so the note
  // names the computer in toolbarNote.
  const none = p.items !== undefined && p.items.length === 0;
  const oldAbove = none && !p.view.activeId ? p.computers.filter((c) => !c.readError && pressed(problemOf(c))) : [];
  const above: GroupNote[] = none && !p.view.activeId ? p.computers.flatMap((c) => { const why = c.readError ? null : problemOf(c); return why && !pressed(why) ? [{ id: c.id, of: c.name, text: t(`group.problem.${why}` as never) }] : []; }) : [];
  const loneComp = !none && !multi && p.computers[0] && p.items && !p.view.activeId ? p.computers[0] : null;
  const loneWhy = loneComp ? problemOf(loneComp) : null;
  const lone = loneComp && pressed(loneWhy) ? <Band flush size="table">{NOTES[loneWhy](loneComp, true)}</Band> : loneComp && loneWhy ? <GroupNotes name={loneComp.name} named notes={[{ id: loneWhy, text: t(`group.problem.${loneWhy}` as never) }]} /> : null;

  return (
    <div className={s.listWrap}>
      {p.view.activeId ? null : p.building}
      {above.length > 0 || oldAbove.length > 0 || failures.length > 0 ? (
        <div data-group-notes-empty="">
          <ComputerReads failures={failures} />
          <GroupNotes notes={above} />
          {oldAbove.map((c) => { const why = problemOf(c); return pressed(why) ? <Band key={c.id} flush size="table">{NOTES[why](c, true)}</Band> : null; })}
        </div>
      ) : null}
      <DataTable
        fill={!none && !WEB}
        railLayout={{ omitEmptyLead: true }}
        label={t('title')}
        columns={p.columns}
        view={p.view}
        onRetry={p.onRetry}
        onRefresh={p.onRetry}
        storageKey="scripts"
        search={t('search')}
        presentation={presentation === 'cards' ? 'cards' : 'auto'}
        presentChoice={{ value: presentation, onChange: setPresentation }}
        stickyGroups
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
                p.canCreate && !WEB ? (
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
      {reading > 0 && !p.view.activeId ? <p className={s.faint} role="status">{t('list.reading', { count: reading })}</p> : null}
    </div>
  );
}
