// The Agents index: a DataTable of the computer's agents, read top down: Yours first, then the ready ones in groups by
// what they are for, and last the ones Hoody starts by itself ("Used by Hoody"), folded until the person opens it.
// A row is an icon, the name and under it one line of what the agent is good for, in the table and in the narrow list
// alike; then its tools in words, and its model only where an agent has one of its own. Where an agent comes from is
// said by its group; the two that a group does not say (a copy of a built-in, this folder's) carry a small tag.
// Every word of a row is plain row text: a click on it opens the agent. What the tool words mean stands once, in the
// column's own tip, never in every row.
import { artTeam, Button, CellLines, createColumnHelper, DataTable, Drawing, EmptyState, PixelSign, MarkCell, RowNote, Tag, useDataView, useStrings, type DataView } from '@kit';
import { useEffect, useMemo, useState } from 'react';
import { LEAD, LIST_NAME, TABLE_NAME } from '../auto/nameColumns';
import { nameOfSpec } from '../logic';
import { Name } from '../place/Name';
import { groupAgents, groupOf, OWNED, WHERE, whereOf, type AgentRow } from './logic';
import { goodFor, groupWord, rowTag, toolsCell, whereWord } from './words';
import aiStrings from '../strings.en.json';
import strings from './strings.en.json';

const col = createColumnHelper<AgentRow>();
/** Up to this many agents stand in one list without groups. */
const FEW = 8;
/** What the search looks in: the name and what the agent is good for (a line under the name, no column of its own). */
const searched = (r: AgentRow) => [r.name, r.description];

export interface AgentListRead {
  /** undefined while the first read runs. */
  rows: readonly AgentRow[] | undefined;
  loading: boolean;
}

/** The list's view: search, the Kind filter and the order (name; groups keep their own order). Called unconditionally. */
export function useAgentListView({ rows, loading }: AgentListRead): { view: DataView<AgentRow>; columns: ReturnType<typeof useColumns> } {
  const t = useStrings(strings);
  // The Model column is there only when it has something to say: a model of an agent the person can start.
  const columns = useColumns(
    rows?.some((r) => r.model !== '' && !r.productOwned) ?? false,
    rows?.some((r) => r.maxTurns !== null) ?? false,
  );
  const view = useDataView<AgentRow>({
    rows: rows as AgentRow[] | undefined,
    columns,
    getRowId: (r) => r.name,
    search: searched,
    filters: [
      {
        id: 'where',
        label: t('list.whereFilter'),
        value: (r) => whereOf(r) ?? '',
        options: WHERE.map((w) => ({ value: w, label: whereWord(t, w) })),
      },
    ],
    sort: 'name',
    isLoading: loading,
  });
  return { view, columns };
}

/** What marks an agent: a lock on the ones Hoody owns, else the agent mark. Decoration: the group and the row say it. */
const Mark = ({ row }: { row: AgentRow }) => (row.productOwned ? <PixelSign name="lock" /> : <PixelSign name="ai" />);

/** The name with its tags and, under it, one line of what the agent is good for. */
function Lines({ row }: { row: AgentRow }) {
  const t = useStrings(strings);
  const tag = rowTag(t, row) ?? (row.productOwned ? groupWord(t, OWNED) : null);
  return (
    <CellLines>
      <><bdi><Name>{row.name}</Name></bdi>{row.isDefault && <> <Tag>{t('list.default')}</Tag></>}{tag && <> <Tag>{tag}</Tag></>}</>
      <RowNote cut brief><bdi>{goodFor(t, row)}</bdi></RowNote>
    </CellLines>
  );
}

function useColumns(models: boolean, limits: boolean) {
  const t = useStrings(strings);
  return useMemo(
    () => [
      col.accessor('name', {
        header: t('col.name'),
        meta: TABLE_NAME,
        cell: (c) => <MarkCell mark={<Mark row={c.row.original} />} weight="strong"><Lines row={c.row.original} /></MarkCell>,
      }),
      col.display({
        id: 'nameInList',
        header: t('col.name'),
        meta: LIST_NAME,
        cell: (c) => <MarkCell weight="strong" gutter={false}><Lines row={c.row.original} /></MarkCell>,
      }),
      col.display({ id: 'mark', header: t('col.name'), meta: LEAD, cell: (c) => <Mark row={c.row.original} /> }),
      ...(models
        ? [
            col.accessor('model', {
              header: t('col.model'),
              meta: { width: '220px', priority: 3, list: 'meta', listLabel: true, tip: t('col.modelTip') },
              cell: (c) => (c.getValue() ? nameOfSpec(c.getValue()) : ''),
            }),
          ]
        : []),
      ...(limits ? [col.accessor('maxTurns', {
        header: t('ov.turns'),
        meta: { priority: 4, list: 'meta', listLabel: true, align: 'end' },
        cell: (c) => c.getValue() ?? t('ov.turnsUnset'),
      })] : []),
      col.display({
        id: 'tools',
        header: t('col.tools'),
        meta: { align: 'end', width: '150px', priority: 1, list: 'status', tip: t('col.toolsTip') },
        cell: (c) => toolsCell(t, c.row.original),
      }),
    ],
    [t, models, limits],
  );
}

export interface AgentListProps {
  computer: string;
  view: DataView<AgentRow>;
  columns: ReturnType<typeof useColumns>;
  rows: readonly AgentRow[];
  selected: string | null;
  onSelect: (name: string) => void;
  onRetry: () => void;
  onRefresh: () => void;
  onCreate?: (() => void) | undefined;
}

export function AgentList({ computer, view, columns, rows, selected, onSelect, onRetry, onRefresh, onCreate }: AgentListProps) {
  const ta = useStrings(aiStrings);
  const t = useStrings(strings);
  // Groups in index order; an agent of the person's own is under Yours whatever its first label (groupOf).
  const groups = useMemo(() => groupAgents(rows).map((g) => ({ id: g.group, label: groupWord(t, g.group) })), [rows, t]);
  // Hoody's own stay folded until the person opens them, or until one of them is the agent shown beside the list (a
  // link straight to it): its row is then never out of sight.
  const [folded, setFolded] = useState<readonly string[]>([OWNED]);
  const showsOwned = selected !== null && rows.some((r) => r.name === selected && r.productOwned);
  useEffect(() => {
    if (showsOwned) setFolded((ids) => (ids.includes(OWNED) ? ids.filter((id) => id !== OWNED) : ids));
  }, [showsOwned]);
  return (
    <DataTable
      label={t('list.label')}
      view={view}
      columns={columns}
      search={t('list.search')}
      // A handful of agents needs no groups: each would be a heading over one row. The lock and the row's words name Hoody's own.
      {...(rows.length > FEW ? { groupBy: groupOf, groups, groupHeader: 'inline' as const, collapsedGroups: folded, onCollapsedGroupsChange: setFolded } : {})}
      activeId={selected ?? undefined}
      onRowAction={(r) => onSelect(r.name)}
      onRetry={onRetry}
      onRefresh={onRefresh}
      noViewMenu
      countLabel={(n) => t('list.count', { count: n })}
      noMatch={t('list.noMatch')}
      empty={<EmptyState icon="hoody-ai-agent" picture={<Drawing art={artTeam} />} title={t('state.empty')} body={onCreate ? t('create.empty') : t('state.emptyBody', { computer: computer.trim() || ta('name.computer') })} action={onCreate ? <Button variant="primary" icon="plus" onPress={onCreate}>{t('create.open')}</Button> : undefined} />}
    />
  );
}
