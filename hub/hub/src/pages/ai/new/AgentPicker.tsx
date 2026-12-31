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
//   sent. The pick that is already this chat's leaves the primary off with why. Manage agents stays with the introduction.
// - New agent is the last line under the list: the Agents page's form opens over New chat, and the agent made is this chat's.
// In a browser it is a window of its own (AgentWindow): one press takes an agent. The panel below it is the terminal's.
import { hostEnv } from '@core';
import { Picks } from '../../../kit/calm';
import { AddRow, Band, Button, CardScope, DataTable, Drawer, FormFooter, IconButton, Link, Popover, PopoverBody, PopoverFooter, Row, RowNote, Stack, TextButton, createColumnHelper, useDataView, useStrings, useWindow, type PickerAdd, type ViewFilter } from '@kit';
import { cloneElement, useCallback, useMemo, useState, type ReactElement } from 'react';
import type { AgentsRead } from '../agents/data';
import type { CatalogTool } from '../agents/tools';
import { links } from '../links';
import { PICK_GROUPS, agentName, pickFilterValues, pickRows, type AgentPick, type PickRow } from './logic';
import strings from './NewChat.strings.en.json';

export interface AgentPickerProps {
  trigger: ReactElement;
  enabled?: boolean;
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
  /** "New agent", the last line under the list; absent where none can be made. */
  add?: PickerAdd | undefined;
}

const col = createColumnHelper<PickRow>();

export function AgentPicker(p: AgentPickerProps) {
  const t = useStrings(strings);
  const [open, setOpen] = useWindow('chat-agent');
  if (hostEnv().browserPage === true)
    return (
      <>
        {cloneElement(p.trigger as ReactElement<{ onPress?: () => void; 'aria-haspopup'?: 'dialog' }>, { onPress: () => setOpen(true), 'aria-haspopup': 'dialog' })}
        <AgentWindow {...p} open={open && p.enabled !== false} setOpen={setOpen} />
      </>
    );
  return (
    <Popover isOpen={open && p.enabled !== false} onOpenChange={setOpen} trigger={p.trigger} label={t('pick.title')} title={t('pick.title')} width="wide" phone="sheet">
      {(close) => <PickerBody {...p} close={close} />}
    </Popover>
  );
}

/** From this many agents on the window has the search and the filters. */
const SHORT = 8;

/** The browser's window: a short list, one press takes an agent. A long list, or one that could not be read, is the table with
 *  its search, filters and its own words for what went wrong. */
function AgentWindow({ open, setOpen, ...p }: AgentPickerProps & { open: boolean; setOpen: (o: boolean) => void }) {
  const t = useStrings(strings);
  const [sel, setSel] = useState<AgentPick | null>(null);
  const close = () => { setSel(null); setOpen(false); };
  const take = (a: AgentPick) => {
    if (agentName(a) !== agentName(p.current)) p.onPick(a);
    close();
  };
  const rows = p.agents.rows && !p.agents.failed ? pickRows(p.agents.rows, p.catalogueFailed ? null : p.catalogue) : undefined;
  const short = rows !== undefined && rows.length > 0 && rows.length <= SHORT && !p.catalogueFailed;
  const now = agentName(p.current);
  const again = p.retryReads ?? p.agents.retry;
  const fact = (r: PickRow) => [r.yours ? t('pick.yours') : '', r.isDefault ? t('pick.default') : '', r.model, r.reach === null ? t('pick.reach.loading') : t(`pick.reach.${r.reach}`), r.changed ? t('pick.changed') : ''].filter(Boolean).join(' · ');
  return (
    <Drawer sign="ai" overlayId="ai-chat-agent" resizeKey="ai-chat-agent" isOpen={open} onOpenChange={(o) => (o ? setOpen(true) : close())} size="md" height="fit"
      {...(short || rows?.length === 0 || p.agents.failed ? {} : { primary: <Button variant="primary" isDisabled={sel === null || agentName(sel) === now} disabledReason={t('pick.already')} onPress={() => sel && take(sel)}>{t('pick.useAgent')}</Button> })}
      title={t('pick.title')} subtitle={t('pick.sub', { computer: p.computer })}>
      <Stack gap={4}>
        {short ? (
          <Picks
            label={t('pick.table')}
            items={rows.map((r) => ({ id: r.name, name: r.pick.kind === 'general' ? t('agent.general') : r.pick.kind === 'chat' ? t('agent.chat') : r.name, line: r.description, fact: fact(r), current: r.name === now }))}
            onPick={(id) => {
              const r = rows.find((x) => x.name === id);
              if (r) take(r.pick);
            }}
          />
        ) : (
          <CardScope>
            {/* The arrow keys walk through these rows, so here a press only selects. */}
            <PickTable {...p} selected={agentName(sel ?? p.current)} onSelect={setSel} onConfirm={take} />
          </CardScope>
        )}
        {p.add ? <AddRow add={p.add} close={close} /> : null}
        <Row justify="between">
          <RowNote>{t('pick.hidden')}</RowNote>
          <Row>
            {short && again && <IconButton icon="reload" size="sm" variant="ghost" label={t('pick.again')} onPress={again} />}
            <Link variant="nav" href={links.agents}>{t('pick.manage')}</Link>
          </Row>
        </Row>
      </Stack>
    </Drawer>
  );
}

function PickerBody(p: AgentPickerProps & { close: () => void }) {
  const t = useStrings(strings);
  // The row selected in the list; none yet means the chat's own agent. Forgotten when the panel closes.
  const [sel, setSel] = useState<AgentPick | null>(null);
  const chosen = sel ?? p.current;
  const same = agentName(chosen) === agentName(p.current);
  const displayName = (a: AgentPick) => a.kind === 'general' ? t('agent.general') : a.kind === 'chat' ? t('agent.chat') : agentName(a);
  const shown = displayName(chosen);
  // The one way to use a pick (the footer, Enter or a double click on a row): the agent already this chat's is only picked,
  // never remembered, and the picker and a link's ?agent= stay, as the primary that is off for it says.
  const confirm = (a: AgentPick) => {
    setSel(null);
    if (agentName(a) !== agentName(p.current)) {
      p.onPick(a);
      p.close();
    }
  };
  return (
    <>
      <PopoverBody label={t('pick.table')}>
        <Stack gap={2}>
          <Row wrap justify="between">
            <RowNote sign={{ pixel: 'computer' }}>{t('pick.subtitle', { computer: p.computer })}</RowNote>
            <Link variant="nav" href={links.agents}>{t('pick.manage')}</Link>
          </Row>
          <CardScope>
            <PickTable {...p} selected={agentName(chosen)} onSelect={setSel} onConfirm={confirm} />
          </CardScope>
        </Stack>
      </PopoverBody>
      {/* Outside what scrolls: it is seen however long the list is. */}
      {p.add ? <PopoverFooter><AddRow add={p.add} close={p.close} /></PopoverFooter> : null}
      <PopoverFooter>
        <FormFooter
          /* noDetails: choosing an agent here sends nothing; the caller's own send shows any rejection */
          dirty={!same}
          explain
          reason={same ? t('pick.already') : t('pick.picked', { name: shown })}
          submitLabel={t('pick.useAgent')}
          onSubmit={() => confirm(chosen)}
          onCancel={p.close}
        />
      </PopoverFooter>
    </>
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
        meta: { pinned: true, list: 'primary', listWraps: true },
        cell: (c) => c.getValue(),
      }),
      col.display({
        id: 'can',
        header: t('pick.col.can'),
        meta: { width: '170px', priority: 1, list: 'meta' },
        cell: (c) => {
          const r = c.row.original;
          const parts: string[] = [];
          if (r.isDefault) parts.push(t('pick.default'));
          if (r.name === currentName) parts.push(t('pick.current'));
          if (r.model) parts.push(r.model);
          parts.push(r.reach === null ? t(reachRead === 'loading' ? 'pick.reach.loading' : 'pick.reach.unread') : t(`pick.reach.${r.reach}`));
          if (r.changed) parts.push(t('pick.changed'));
          return parts.join(' · ');
        },
      }),
      col.accessor('description', { header: t('pick.col.what'), enableSorting: false, meta: { priority: 2, list: 'meta' } }),
      col.accessor('model', {
        header: t('pick.col.model'),
        meta: { width: '190px', priority: 3, list: false },
        cell: (c) => c.getValue() || t('pick.sameModel'),
      }),
    ],
    [t, nameOf, currentName, reachRead],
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
      density="compact"
      fill={false}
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
