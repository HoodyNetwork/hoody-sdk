// The computer's TODOs (Automations → TODOs), read only, as a list with the thread beside it. Tabs: Waiting for you, To do,
// In progress, Snoozed, Done; the page opens on Waiting for you while something waits, else on To do. A row is the TODO's
// title with its number and what an agent asks (else its details) under it, its priority in words, its state and its last
// activity. The list and an open thread are read again when the agent's store cursor moves. Actions (proposals, run,
// cancel) are Actions.tsx. Self-contained: the host gives the computer's name. New TODO is the header's primary, and the
// empty page's, on a computer and in one
// realm only (the page's, aiRealm.ts: under All realms the computer's own; with no one realm to tell, the page asks for a realm
// and offers nothing); `?new=1` opens it (New chat's link).
import { useAutomationViews } from '../views';
import { ActionMenu, useIsPhone, Band, Button, CellLines, ComputerRequired, CountBadge, DataTable, EmptyState, ErrorState, PixelSign, MarkCell, RowNote, Stack, StateBody, StatusLine, TextButton, When, createColumnHelper, useDataView, useDrawerParam, useSearchParam, useShellData, useStrings } from '@kit';
import { Nothing } from '../../place/Nothing';
import { Place as ListDetailPage } from '../../place/Place';
import { hostEnv, isRealmOrGlobal, useCurrentComputer } from '@core';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useAiRealm } from '../../aiRealm';
import { usePickRealm } from '@app/PickRealm';
import { pageFaq } from '../../faq';
import { namedAnswers } from '../../faqNamed';
import aiStrings from '../../strings.en.json';
import { LEAD, LIST_NAME, TABLE_NAME } from '../nameColumns';
import { Kinds } from '../../place/Kinds';
import cards from '../cards.module.css';
import cardStrings from '../cards.strings.en.json';
import { ReadAgain, isFew } from '../few';
import { TodoCard } from './Card';
import { useTodos } from './data';
import { TABS, asksWords, firstTab, takesYes, type TodoRow, type TodoTab } from './logic';
import s from './List.module.css';
import strings from './List.strings.en.json';
import { HeldTodoAction, LeftTodoAction } from './Actions';
import { TodoStatePill, TodoThread } from './Thread';
import { TodosPitch } from './TodosPitch';
import { NewTodoDrawer } from './New';
import newStrings from './New.strings.en.json';

export interface TodosListProps {
  /** The computer's name, as the top bar shows it. */
  computer: string;
}

const col = createColumnHelper<TodoRow>();
/** The first cards read their TODO's proposed runs (one read each); the ones after them open the TODO instead. */
const CARDS_READ = 6;
/** The words under a TODO's title: what an agent asks the person while it waits for the answer, else its details. */
const saidOf = (r: TodoRow): string => (r.tab === 'waiting' && r.needsHuman && r.question ? r.question : r.about);

export function TodosList({ computer }: TodosListProps) {
  const views = useAutomationViews('todos');
  const t = useStrings(strings);
  const target = useCurrentComputer();
  const { realm, deciding } = useAiRealm();
  const pick = usePickRealm();
  const header = { leading: <PixelSign name="todo" size={32} />, title: t('title'), subtitle: t('desc') };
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
  if (!target) return <ListDetailPage header={header} list={<div className={s.pitched}><TodosPitch before={<ComputerRequired state="none" inline />} /></div>} detail={null} />;
  if (deciding) return <ListDetailPage views={views} mode="side" header={header} state={{ kind: 'loading' }} list={null} detail={null} />;
  if (!isRealmOrGlobal(realm)) {
    return <ListDetailPage views={views} mode="side" header={header} state={{ kind: 'notHere', icon: 'realm', title: t('allRealms.title'), body: t('allRealms.body'), ...pick }} list={null} detail={null} />;
  }
  // One page per place: the tab it opens on is decided from that place's own list.
  return <TodosIn key={`${target.container.id}/${realm}`} computer={computer} realm={realm} />;
}

function TodosIn({ computer, realm }: TodosListProps & { realm: string }) {
  const views = useAutomationViews('todos');
  const t = useStrings(strings);
  const ts = useStrings(newStrings);
  const tc = useStrings(cardStrings);
  // What tells a to-do from a loop and a workflow is asked here too, first; its own place is the loops page.
  const ta = useStrings(aiStrings);
  const items = pageFaq(ta).items.map((q) => (q.id === 'autoKinds' ? { ...q, on: 'todos' } : q));
  const q = useTodos();
  const rows = q.list?.rows;
  // New TODO: open from the header or from a link (?new=1, taken once and cleared).
  const [newParam, setNewParam] = useSearchParam('new');
  const [win, openDrawer, closeDrawer] = useDrawerParam('win');
  const [fromChat, setAdding] = useState(false);
  const adding = fromChat || win === 'new-todo';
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
    if (win === 'new-todo') closeDrawer();
  }, [where, win, closeDrawer]);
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
            <MarkCell weight="strong" mark={<PixelSign name="todo" />}>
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
      col.display({ id: 'mark', header: t('col.todo'), meta: LEAD, cell: () => <PixelSign name="todo" /> }),
      col.accessor('priority', { header: t('col.priority'), meta: { width: '130px', priority: 2, list: 'meta', listLabel: true }, cell: (c) => t(`prio.${c.getValue()}` as 'prio.0') }),
      col.accessor('state', {
        header: t('col.state'),
        // 208 px: the longest state, "99 runs need your OK", whole with the cell's padding.
        // In a narrow list it stands below the title: beside it, these words left the title no room.
        meta: { width: '208px', priority: 1, list: 'meta' },
        cell: (c) => {
          const r = c.row.original;
          return <TodoStatePill tab={r.tab} needsHuman={asksWords(r)} pending={r.pendingProposals} state={r.state} />;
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
  // Until the list is read the page has the form of what waits, so it does not turn from a table into cards.
  const start = first ?? 'waiting';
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
    if (adding || !row) return;
    // The tab it is on, so its row stands in the list beside it (the page may show Waiting for you).
    view.setFilter('tab', { kind: 'single', value: row.tab });
    view.open(row.key);
    setAdded(null);
    // view.open is the data view's.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [added, rows, adding]);
  const drawer = <NewTodoDrawer computer={computer} realm={realm} isOpen={adding} onOpenChange={(open) => { if (!open && win === 'new-todo') closeDrawer(); else setAdding(open); }} onAdded={(id) => { setAdded(id); q.refetch(); }} />;
  const make = { label: ts('new'), icon: 'plus' as const, onPress: () => openDrawer('new-todo') };
  // An empty list offers it in its middle; while the list cannot be read the table shows the error there, so it stays here.
  const none = rows !== undefined && rows.length === 0 && !q.error && !q.rest;
  // One accent per screen: an open TODO has its own actions, and a page without any TODO offers New TODO in its middle.
  const tab = ((TABS as readonly string[]).includes(view.query.filters.tab ?? '') ? view.query.filters.tab : start) as TodoTab;
  // Where something waits, its answer is the yellow button.
  const waits = tab === 'waiting' && rows?.some((r) => r.tab === 'waiting') === true;
  // Every TODO that had a card here, by its title: one may leave while what was pressed on it is not settled.
  const [had, setHad] = useState<Readonly<Record<string, string>>>({});
  const onCards = rows?.filter((r) => r.tab === 'waiting') ?? [];
  if (onCards.some((r) => had[r.key] !== r.title)) setHad({ ...had, ...Object.fromEntries(onCards.map((r) => [r.key, r.title])) });
  // A card that takes a yes shows what came of it itself; so does the opened TODO. A terminal has rows instead of cards.
  const told = new Set([view.activeId, ...(hostEnv().browserPage === true ? view.rows : []).slice(0, CARDS_READ).filter(takesYes).map((r) => r.key)]);
  const left = tab === 'waiting' && rows ? Object.entries(had).filter(([key]) => !told.has(key)) : [];
  const few = !q.rest && isFew(view);
  // Only the chosen state is empty. The table does not see that switch, so it is told: else it would offer to clear filters.
  const idle = rows !== undefined && !none && !view.isFiltered && view.matched === 0;
  // On a phone the states are one filter beside the title. A narrow terminal keeps its row.
  const phone = useIsPhone() && hostEnv().browserPage === true;
  const countOf = (id: TodoTab) => rows?.filter((r) => r.tab === id).length ?? 0;
  /** No number while part of the list is missing: it would be too low. */
  const countSaid = (id: TodoTab) => (q.rest ? '…' : countOf(id));
  const waitsSaid = q.rest ? t('tab.waiting') : `${t('tab.waiting')} ${countOf('waiting')}`;
  const choose = phone && view.activeId === undefined && rows && !none;
  const states = (
    <ActionMenu label={t('tab')} title={t('tab')} placement="bottom end" items={[
      { id: 'tab', select: 'one' as const, current: tab, items: TABS.map((id) => ({ id, label: `${t(`tab.${id}`)}  ${countSaid(id)}`, onAction: () => view.setFilter('tab', { kind: 'single', value: id }) })) },
      { id: 'again', icon: 'reload' as const, label: tc('refresh'), onAction: q.refetch },
    ]} trigger={(
      <Button variant="secondary" icon="filter" chip={false} literal>
        <span className={s.shown}>
          <span className={s.shownRow}>
            <span className={s.shownFirst} />
            <span className={s.shownWords}>{t(`tab.${tab}`)}</span>{' '}
            <span className={s.shownCount}>{countSaid(tab)}</span>
          </span>
          {/* Another state is shown: what waits keeps its mark, at the corner, as in the bar below. */}
          {tab !== 'waiting' && !q.rest && countOf('waiting') > 0 && <CountBadge className={s.shownWaits} tone="accent" count={countOf('waiting')} label={waitsSaid} />}
        </span>
      </Button>
    )} />
  );
  const header = { ...(choose ? { filter: states } : idle || (few && tab === 'waiting') ? { actions: <ReadAgain onPress={q.refetch} /> } : {}), leading: <PixelSign name="todo" size={32} />, title: t('title'), subtitle: t('desc'), primaryQuiet: view.activeId !== undefined || waits, ...(none ? {} : { primary: make }) };
  const current = rows?.find((r) => r.key === view.activeId);
  const asking = view.rows.map((r) => r.key);
  if (q.error && !q.list) {
    return (
      <>
      <ListDetailPage views={views}
        mode="side"
        header={header}
        list={<ErrorState title={t('error.title')} body={t('error.body', { computer })} error={q.error} onRetry={q.refetch} />}
        detail={null}
      />
      {drawer}
      </>
    );
  }
  const unchecked = q.pollError && !q.error ? (
    <Band tone="warn" size="table" error={q.pollError} actions={<TextButton onPress={q.repoll}>{t('retry')}</TextButton>}>
      {t('pollFailed')}
    </Band>
  ) : undefined;
  // A long list comes in pages: what is read stands at once, and how much is still missing is said.
  const restSaid = q.rest && { n: q.rest.read, total: q.rest.total };
  const restBand = restSaid && q.rest?.error ? (
    <Band tone="warn" size="table" error={q.rest.error} actions={<TextButton onPress={q.rest.retry}>{t('retry')}</TextButton>}>
      {t('rest.failed', restSaid)}
    </Band>
  ) : undefined;
  const coming = q.rest?.coming === true;
  // What is searched for may be among those not read yet.
  const noMatch = !restSaid ? t('noMatch') : restBand ? t('rest.failed', restSaid) : coming ? t('rest.reading', restSaid) : t('pollFailed');
  return (
    <>
    <ListDetailPage views={views}
      mode="side"
      storageKey="ai-todos"
      header={header}
      faq={view.activeId === undefined ? { items, answers: namedAnswers(ta, computer), on: 'todos' } : undefined}
      list={
        <>
          {view.activeId === undefined && rows && !none && !phone && (
            <Kinds label={t('tab')} value={tab} onChange={(id) => view.setFilter('tab', { kind: 'single', value: id })}
              items={TABS.map((id) => ({ id, label: t(`tab.${id}`), count: countSaid(id) }))} />
          )}
          {left.map(([key, title]) => <LeftTodoAction key={key} todoKey={key} title={title} />)}
          {/* Without any TODO the table has no toolbar for it. */}
          {(none || idle) && unchecked}
          {restBand}
          <DataTable
            label={t('title')}
            // The line above chooses the tab; a short tab needs no search.
            view={{ ...view, chips: [], ...(few ? { searchable: false } : {}), ...(idle ? { total: 0 } : {}) }}
            fill={false}
            bare={few && tab === 'waiting' && !q.pollError}
            columns={columns}
            search={t('search')}
            onRetry={q.refetch}
            onRefresh={q.refetch}
            toolbarNote={none || idle ? undefined : unchecked}
            onRowAction={(r) => view.open(r.key)}
            noViewMenu
            // What waits for the person is a card with the answer on it; every other tab is a plain list.
            {...(tab === 'waiting' ? {
              presentation: 'cards' as const, className: cards.two,
              cardRender: (r: TodoRow) => { const i = asking.indexOf(r.key); return <TodoCard row={r} reads={i < CARDS_READ} lead={i === 0} onOpen={() => view.open(r.key)} />; },
            } : {})}
            countLabel={(n) => (q.rest ? '…' : t('count', { count: n }))}
            pagerNamed={q.rest !== undefined}
            noMatch={noMatch}
            empty={
              // No TODO at all: what one is good for, and New TODO. Else only the tab is empty.
              none
                ? <Nothing scene="board" title={t('empty.title')} body={t('empty.body')} action={<Button variant="primary" icon="plus" onPress={make.onPress}>{ts('new')}</Button>} />
                // One of this state may be among those not read yet: nothing is claimed before, the line below says what is still read.
                : q.rest ? <></> : <EmptyState icon="check" size="sm" title={t(`empty.${tab}`)} />
            }
          />
          {/* Below the list, so nothing moves when the last page is in. */}
          <StatusLine>{restSaid && coming ? t('rest.reading', restSaid) : null}</StatusLine>
        </>
      }
      detail={
        view.activeId === undefined ? null : current ? (
          <TodoThread row={current} onGone={() => view.open(undefined)} />
        ) : rows ? (
          <Stack gap={3}>
            {/* It is said to be gone only once every TODO is read. */}
            <StateBody state={!q.rest ? { kind: 'notHere', icon: 'not-found', title: t('t.notFound') } : coming ? { kind: 'loading' } : { kind: 'failed', title: t('t.error'), error: q.rest.error ?? q.error ?? q.pollError, onRetry: q.refetch }} />
            {!q.rest && <HeldTodoAction todoKey={view.activeId} />}
          </Stack>
        ) : null
      }
    />
    {drawer}
    </>
  );
}
