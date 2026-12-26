// The computer's TODOs (Automations → TODOs), read only, as a list with the thread beside it. Tabs: Waiting for you, To do,
// In progress, Snoozed, Done; the page opens on Waiting for you while something waits, else on To do. A row is the TODO's
// title with its number and what an agent asks (else its details) under it, its priority in words, its state and its last
// activity. The list and an open thread are read again when the agent's store cursor moves. Actions (proposals, run,
// cancel) are Actions.tsx. Self-contained: the host gives the computer's name. New TODO is the header's primary, and the
// empty page's, on a computer and in one
// realm only (the page's, aiRealm.ts: under All realms the computer's own; with no one realm to tell, the page asks for a realm
// and offers nothing); `?new=1` opens it (New chat's link).
import { artTodo, Band, Button, CellLines, ComputerRequired, DataTable, Drawing, EmptyState, ErrorState, Icon, ListDetailPage, MarkCell, RowNote, Stack, TextButton, When, createColumnHelper, useDataView, useSearchParam, useShellData, useStrings } from '@kit';
import { isRealmOrGlobal, useCurrentComputer } from '@core';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useAiRealm } from '../../aiRealm';
import { pageFaq } from '../../faq';
import aiStrings from '../../strings.en.json';
import { LEAD, LIST_NAME, TABLE_NAME } from '../nameColumns';
import { WhichOne } from '../Which';
import { useTodos } from './data';
import { TABS, firstTab, type TodoRow, type TodoTab } from './logic';
import strings from './List.strings.en.json';
import { HeldTodoAction } from './Actions';
import { TodoStatePill, TodoThread } from './Thread';
import { NewTodoDrawer } from './New';
import newStrings from './New.strings.en.json';

export interface TodosListProps {
  /** The computer's name, as the top bar shows it. */
  computer: string;
}

const col = createColumnHelper<TodoRow>();
/** The words under a TODO's title: what an agent asks the person while it waits for the answer, else its details. */
const saidOf = (r: TodoRow): string => (r.tab === 'waiting' && r.needsHuman && r.question ? r.question : r.about);

export function TodosList({ computer }: TodosListProps) {
  const t = useStrings(strings);
  const target = useCurrentComputer();
  const { realm, deciding } = useAiRealm();
  const header = { title: t('title'), subtitle: t('desc') };
  // With no computer to choose there is no New TODO: a link that asks for one (?new=1) is taken and opens nothing. While
  // the computers are read (or could not be), and while one of them is still to be chosen (the shell chooses after this
  // page's effects), the link waits for it.
  const [newParam, setNewParam] = useSearchParam('new');
  const shell = useShellData();
  const none = !shell.computersRead && shell.computers.length === 0;
  useEffect(() => {
    if (!target && none && String(newParam) === '1') setNewParam(undefined, { replace: true });
  }, [target, none, newParam, setNewParam]);
  // TODOs belong to one realm (the page's: under All realms the computer's own). With no one realm to tell (a computer in
  // several realms under All realms) the list read would be refused before it is sent (AGENT_REALM_REQUIRED), so the page
  // asks for a realm and reads nothing; while the computer's realms are read it is loading.
  // No computer: nothing is read, and the page says how to get or pick one.
  if (!target) return <ComputerRequired state="none" header={{ title: t('title') }} />;
  if (deciding) return <ListDetailPage mode="side" header={header} state={{ kind: 'loading' }} list={null} detail={null} />;
  if (!isRealmOrGlobal(realm)) {
    return <ListDetailPage mode="side" header={header} state={{ kind: 'notHere', icon: 'realm', title: t('allRealms.title'), body: t('allRealms.body') }} list={null} detail={null} />;
  }
  // One page per place: the tab it opens on is decided from that place's own list.
  return <TodosIn key={`${target.container.id}/${realm}`} computer={computer} realm={realm} />;
}

function TodosIn({ computer, realm }: TodosListProps & { realm: string }) {
  const t = useStrings(strings);
  const ts = useStrings(newStrings);
  const { items } = pageFaq(useStrings(aiStrings));
  const q = useTodos();
  const rows = q.list?.rows;
  // New TODO: open from the header or from a link (?new=1, taken once and cleared).
  const [newParam, setNewParam] = useSearchParam('new');
  const [adding, setAdding] = useState(false);
  useEffect(() => {
    // The router reads `?new=1` as the number 1: compared as text.
    if (newParam === undefined || String(newParam) !== '1') return;
    setAdding(true);
    setNewParam(undefined, { replace: true });
  }, [newParam, setNewParam]);
  // A computer switch closes the drawer (a realm switch bumps the context, which closes every kit drawer); a
  // filing still out stays in the ledger of its own place (create.ts).
  const target = useCurrentComputer();
  const where = `${realm}\n${target?.container.id ?? ''}`;
  const shownAt = useRef(where);
  useEffect(() => {
    if (shownAt.current === where) return;
    shownAt.current = where;
    setAdding(false);
  }, [where]);
  // The TODO just added opens beside the list once the list holds it.
  const [added, setAdded] = useState<string | null>(null);

  const columns = useMemo(
    () => [
      col.accessor('title', {
        header: t('col.todo'),
        meta: TABLE_NAME,
        // Under the title: its number, and what an agent asks the person, else the first line of its details.
        cell: (c) => {
          const r = c.row.original;
          const said = saidOf(r);
          return (
            <MarkCell weight="strong" mark={<Icon name="check-circle" size="sm" />}>
              <CellLines>
                <bdi>{r.title}</bdi>
                <RowNote cut>{t('num', { n: r.num })}{said ? <> · <bdi>{said}</bdi></> : null}</RowNote>
              </CellLines>
            </MarkCell>
          );
        },
      }),
      col.display({
        id: 'titleInList',
        header: t('col.todo'),
        meta: LIST_NAME,
        cell: (c) => {
          const r = c.row.original;
          const said = saidOf(r);
          return (
            <MarkCell weight="strong" gutter={false}>
              <CellLines>
                <bdi>{r.title}</bdi>
                <RowNote cut>{t('num', { n: r.num })}{said ? <> · <bdi>{said}</bdi></> : null}</RowNote>
              </CellLines>
            </MarkCell>
          );
        },
      }),
      col.display({ id: 'mark', header: t('col.todo'), meta: LEAD, cell: () => <Icon name="check-circle" tone="muted" /> }),
      col.accessor('priority', { header: t('col.priority'), meta: { width: '130px', priority: 2 }, cell: (c) => t(`prio.${c.getValue()}` as 'prio.0') }),
      col.accessor('state', {
        header: t('col.state'),
        // 208 px: the longest state, "99 runs need your OK", whole with the cell's padding.
        meta: { width: '208px', priority: 1, list: 'status' },
        cell: (c) => {
          const r = c.row.original;
          return <TodoStatePill tab={r.tab} needsHuman={r.needsHuman} pending={r.pendingProposals} state={r.state} />;
        },
      }),
      col.accessor((r) => Date.parse(r.lastActivity) || 0, {
        id: 'activity',
        header: t('col.activity'),
        meta: { width: '170px', priority: 3 },
        cell: (c) => {
          const v = c.getValue();
          return v ? <When at={v} /> : '';
        },
      }),
    ],
    [t],
  );

  // The tab the page opens on, decided once by the first list read (a decision made meanwhile never moves the list away
  // from under the person); a tab in the address wins.
  const [first, setFirst] = useState<TodoTab | null>(null);
  if (first === null && rows) setFirst(firstTab(rows));
  const start = first ?? 'open';
  const view = useDataView<TodoRow>({
    rows,
    columns,
    getRowId: (r) => r.key,
    search: (r) => [r.title, `#${r.num}`, ...r.tags],
    filters: [
      {
        id: 'tab',
        label: t('tab'),
        display: 'segmented',
        required: true,
        defaultValue: start,
        value: (r) => r.tab,
        options: TABS.map((v) => ({ value: v, label: t(`tab.${v}`) })),
      },
    ],
    sort: 'priority',
    pageSize: 50,
    isLoading: q.isPending,
    error: q.error,
  });

  useEffect(() => {
    const row = added ? rows?.find((r) => r.id === added) : undefined;
    if (!row) return;
    // The tab it is on, so its row stands in the list beside it (the page may show Waiting for you).
    view.setFilter('tab', { kind: 'single', value: row.tab });
    view.open(row.key);
    setAdded(null);
    // view.open is the data view's.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [added, rows]);
  const drawer = <NewTodoDrawer computer={computer} realm={realm} isOpen={adding} onOpenChange={setAdding} onAdded={(id) => { setAdded(id); q.refetch(); }} />;
  const make = { label: ts('new'), icon: 'plus' as const, onPress: () => setAdding(true) };
  // An empty list offers it in its middle; while the list cannot be read the table shows the error there, so it stays here.
  const none = rows !== undefined && rows.length === 0 && !q.error;
  // One accent per screen: an open TODO has its own actions, and a page without any TODO offers New TODO in its middle.
  const header = { title: t('title'), subtitle: t('desc'), primaryQuiet: view.activeId !== undefined, ...(none ? {} : { primary: make }) };
  const tab = ((TABS as readonly string[]).includes(view.query.filters.tab ?? '') ? view.query.filters.tab : start) as TodoTab;
  const current = rows?.find((r) => r.key === view.activeId);
  if (q.error && !q.list) {
    return (
      <>
      <ListDetailPage
        mode="side"
        header={header}
        list={<ErrorState title={t('error.title')} body={t('error.body', { computer })} error={q.error} onRetry={q.refetch} />}
        detail={null}
      />
      {drawer}
      </>
    );
  }
  return (
    <>
    <ListDetailPage
      mode="side"
      storageKey="ai-todos"
      header={header}
      faq={view.activeId === undefined ? { items, on: 'todos' } : undefined}
      list={
        <>
          <DataTable
            label={t('title')}
            view={view}
            columns={columns}
            search={t('search')}
            onRetry={q.refetch}
            onRefresh={q.refetch}
            toolbarNote={
              q.pollError && !q.error ? (
                <Band tone="warn" size="table" error={q.pollError} actions={<TextButton onPress={q.repoll}>{t('retry')}</TextButton>}>
                  {t('pollFailed')}
                </Band>
              ) : undefined
            }
            onRowAction={(r) => view.open(r.key)}
            noViewMenu
            countLabel={(n) => t('count', { count: n })}
            noMatch={t('noMatch')}
            empty={
              // No TODO at all: what one is good for, and New TODO. Else only the tab is empty.
              <EmptyState
                icon={none ? 'check-circle' : 'check'}
                picture={none ? <Drawing art={artTodo} /> : undefined}
                size={none ? 'md' : 'sm'}
                title={none ? t('empty.title') : t(`empty.${tab}`)}
                body={none ? t('empty.body') : undefined}
                action={none ? <Button variant="primary" icon="plus" onPress={make.onPress}>{ts('new')}</Button> : undefined}
              />
            }
          />
          {view.activeId === undefined && <WhichOne here="todo" />}
        </>
      }
      detail={
        view.activeId === undefined ? null : current ? (
          <TodoThread row={current} />
        ) : rows ? (
          <Stack gap={3}>
            <EmptyState icon="not-found" size="sm" title={t('t.notFound')} />
            <HeldTodoAction todoKey={view.activeId} />
          </Stack>
        ) : null
      }
    />
    {drawer}
    </>
  );
}
