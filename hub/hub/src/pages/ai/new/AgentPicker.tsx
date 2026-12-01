// New chat's agent picker: every agent this computer offers a new chat, in one table.
//
// - Rows come from the page's agents read and the tool catalogue (logic.ts pickRows): General and Just chat first
//   ("Start here"), then the shipped agents, the person's own and the folder's. Agents Hoody runs itself are never listed.
// - Search covers the name, the description and the model. One filter narrows by what an agent can do (it acts, it only
//   reads, it only chats) or to the person's own agents.
// - What an agent can do is said only from the whole tool catalogue: while that is being read the cell says so, and a
//   catalogue that cannot be read says "Not read" with Try again, never a guess.
// - One list of rows that fits the panel (no columns cut): a press on a row selects it (a radio, heard as selected), and
//   the footer's one primary, Use agent, confirms it (Enter or a double click on a row does both); the page then closes the panel and remembers the pick. Nothing is
//   sent. The pick that is already this chat's leaves the primary off with why. Manage agents is a way out under the
//   list, not an action on the pick.
import { Band, Button, DataTable, Drawer, LinkButton, Row, Stack, Tag, TextButton, createColumnHelper, useDataView, useStrings, type ViewFilter } from '@kit';
import { useCallback, useMemo, useState } from 'react';
import type { AgentsRead } from '../agents/data';
import type { CatalogTool } from '../agents/tools';
import toolsStrings from '../agents/Tools.strings.en.json';
import { links } from '../links';
import { PICK_GROUPS, agentName, pickFilterValues, pickRows, type AgentPick, type PickRow } from './logic';
import strings from './NewChat.strings.en.json';

export interface AgentPickerProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  computer: string;
  agents: AgentsRead;
  /** The tool catalogue: undefined while it is read, null for an answer that is not the whole catalogue. */
  catalogue: readonly CatalogTool[] | null | undefined;
  /** The catalogue read failed, or answered with something that is not the whole catalogue. */
  catalogueFailed: boolean;
  /** Reads the agents and the tool catalogue again; absent when this computer and realm may not be read. */
  retryReads?: (() => void) | undefined;
  /** The agent the chat would start on now. */
  current: AgentPick;
  onPick: (a: AgentPick) => void;
}

const col = createColumnHelper<PickRow>();

export function AgentPicker(p: AgentPickerProps) {
  const t = useStrings(strings);
  // The row selected in the list; none yet means the chat's own agent. Forgotten when the panel closes.
  const [sel, setSel] = useState<AgentPick | null>(null);
  const chosen = sel ?? p.current;
  const same = agentName(chosen) === agentName(p.current);
  const shown = chosen.kind === 'general' ? t('agent.general') : chosen.kind === 'chat' ? t('agent.chat') : agentName(chosen);
  // The one way to use a pick (the footer, Enter or a double click on a row): the agent already this chat's is only picked,
  // never remembered, and the drawer and a link's ?agent= stay, as the primary that is off for it says.
  const confirm = (a: AgentPick) => {
    setSel(null);
    if (agentName(a) !== agentName(p.current)) p.onPick(a);
  };
  return (
    <Drawer
      resizeKey="ai-new-agent-pick"
      overlayId="ai.new.agent"
      isOpen={p.isOpen}
      onOpenChange={(o) => {
        if (!o) setSel(null);
        p.onOpenChange(o);
      }}
      title={t('pick.title')}
      subtitle={t('pick.subtitle', { computer: p.computer })}
      size="sm"
      reason={same ? t('pick.already') : t('pick.picked', { name: shown })}
      primary={
        <Button variant="primary" isDisabled={same} disabledReason={same ? t('pick.already') : undefined} onPress={() => confirm(chosen)}>
          {t('pick.useAgent')}
        </Button>
      }
    >
      {p.isOpen && (
        <Stack gap={3}>
          <PickTable
            {...p}
            selected={agentName(chosen)}
            onSelect={setSel}
            onConfirm={confirm}
          />
          <Row>
            <LinkButton href={links.agents}>{t('pick.manage')}</LinkButton>
          </Row>
        </Stack>
      )}
    </Drawer>
  );
}

interface PickTableProps extends AgentPickerProps {
  /** The name of the row shown selected. */
  selected: string;
  onSelect: (a: AgentPick) => void;
  /** Enter or a double click on a row: pick it and use it, in one step (only picked when it is this chat's already). */
  onConfirm: (a: AgentPick) => void;
}

function PickTable({ computer, agents, catalogue, catalogueFailed, retryReads, current, selected, onSelect, onConfirm }: PickTableProps) {
  const t = useStrings(strings);
  const tt = useStrings(toolsStrings);
  const currentName = agentName(current);
  const reachRead = catalogueFailed ? 'unread' : catalogue ? 'ok' : 'loading';
  const rows = useMemo(() => (agents.rows ? pickRows(agents.rows, catalogueFailed ? null : catalogue) : undefined), [agents.rows, catalogue, catalogueFailed]);
  // General and Just chat go by what they are for; every other agent by its own name.
  const nameOf = useCallback((r: PickRow): string => (r.pick.kind === 'general' ? t('agent.general') : r.pick.kind === 'chat' ? t('agent.chat') : r.name), [t]);
  const columns = useMemo(
    () => [
      col.accessor(nameOf, {
        id: 'name',
        header: t('pick.col.name'),
        // The name and its tags wrap whole in the narrow list, never cut (Current must stay readable).
        meta: { pinned: true, list: 'primary', listWraps: true },
        cell: (c) => {
          const r = c.row.original;
          return (
            <>
              {c.getValue()}
              {/* Each tag keeps a key of its own: the terminal's list row opens these fragments into one row, where two
                  unkeyed tags would both be ".1". */}
              {r.isDefault ? <> <Tag key="default">{t('pick.default')}</Tag></> : null}
              {r.name === currentName ? <> <Tag key="current" tone="accent">{t('pick.current')}</Tag></> : null}
              {/* The list has no Model column: a model of its own (not the chat's) shows beside the name. */}
              {r.model ? <> <Tag key="model">{r.model}</Tag></> : null}
            </>
          );
        },
      }),
      col.display({
        id: 'can',
        header: t('pick.col.can'),
        meta: { width: '170px', priority: 1, list: 'status' },
        cell: (c) => {
          const r = c.row.original;
          if (r.reach === null) return t(reachRead === 'loading' ? 'pick.reach.loading' : 'pick.reach.unread');
          return (
            <>
              <Tag tip={tt(`reach.${r.reach}`, { computer })}>{t(`pick.reach.${r.reach}`)}</Tag>
              {r.changed ? <> <Tag tone="warn" tip={tt('chat.changed')}>{t('pick.changed')}</Tag></> : null}
            </>
          );
        },
      }),
      col.accessor('description', { header: t('pick.col.what'), enableSorting: false, meta: { priority: 2, list: 'meta' } }),
      col.accessor('model', {
        header: t('pick.col.model'),
        meta: { width: '190px', priority: 3, list: false },
        cell: (c) => c.getValue() || t('pick.sameModel'),
      }),
    ],
    [t, tt, nameOf, computer, currentName, reachRead],
  );
  const filters = useMemo<ViewFilter<PickRow>[]>(() => [
    {
      id: 'can',
      label: t('pick.filter'),
      display: 'segmented',
      value: pickFilterValues,
      options: [
        { value: 'acts', label: t('pick.reach.acts') },
        { value: 'read', label: t('pick.reach.read') },
        { value: 'none', label: t('pick.reach.none') },
        { value: 'yours', label: t('pick.yours') },
      ],
    },
  ], [t]);
  const view = useDataView<PickRow>({
    rows,
    columns,
    getRowId: (r) => r.name,
    search: (r) => [nameOf(r), r.name, r.description, r.model],
    filters,
    param: 'pick',
    isLoading: agents.pending,
    // An answer that is not an agent list is a failed read too (it carries no rejection).
    error: agents.failed ? (agents.error ?? true) : undefined,
  });
  const groups = useMemo(() => PICK_GROUPS.filter((g) => rows?.some((r) => r.group === g)).map((g) => ({ id: g, label: t(`pick.g.${g}`) })), [rows, t]);
  const again = retryReads ?? agents.retry;
  const table = (
    <DataTable
      label={t('pick.table')}
      view={view}
      columns={columns}
      search={t('pick.search')}
      groupBy={(r) => r.group}
      groups={groups}
      groupHeader="inline"
      presentation="list"
      selectable="pickOne"
      selectedIds={new Set([selected])}
      onSelectionChange={(ids) => {
        const id = [...ids][0];
        const r = id === undefined ? undefined : rows?.find((x) => x.name === id);
        if (r) onSelect(r.pick);
      }}
      onPickConfirm={(r) => onConfirm(r.pick)}
      onRetry={again}
      onRefresh={again}
      {...(agents.failed && !agents.error ? { errorBody: t('band.agentsMalformed', { computer }) } : {})}
      noViewMenu
      sortParam={false}
      countLabel={(n) => t('pick.count', { count: n })}
      noMatch={t('pick.noMatch')}
    />
  );
  if (reachRead !== 'unread') return table;
  return (
    <Stack gap={3}>
      <Band tone="warn" size="table" /* noDetails: a read the person can try again; each row says its line is not read */ {...(retryReads ? { actions: <TextButton onPress={retryReads}>{t('agent.retry')}</TextButton> } : {})}>
        {t('agent.unread')}
      </Band>
      {table}
    </Stack>
  );
}
