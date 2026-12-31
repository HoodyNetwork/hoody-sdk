// The computer's loops (Automations → Loops), read only, as a list with a light detail beside it. A row is what the loop
// repeats, with the chat it runs in under it, then how often, how far its state and cost (the chat as a
// column to sort by, can be turned on in the view options; both are in the open loop). The computer's limit covers every
// realm: the head counts against it only when it is near (NEAR_CAP). What pausing does to the chat stands on a paused
// loop and in the pause confirm. New loop and a loop's changes live in Edit.tsx. The host gives the computer's name and,
// when it has one, the link to a chat.
import { useAutomationViews } from '../views';
import { hostEnv, useCurrentComputer } from '@core';
import {
  Button, CellLines, DataTable, EmptyState, FaqLink, PixelSign, SignText, Link, MarkCell, RowNote, Stack, StatusPill, createColumnHelper,
  When, formatRelative, useDataView, useDrawerParam, useStrings, type Tone,
} from '@kit';
import { Nothing } from '../../place/Nothing';
import { NoComputer, OpenedBody as DetailBody, Place as ListDetailPage } from '../../place/Place';
import { useMemo } from 'react';
import { LEAD, LIST_NAME, TABLE_NAME } from '../nameColumns';
import cards from '../cards.module.css';
import { ReadAgain, isFew } from '../few';
import { LoopCard } from './Card';
import { useLoops } from './data';
import { HeldLoopChange, LoopDetailFrame, NewLoopDrawer } from './Edit';
import editStrings from './Edit.strings.en.json';
import { LOOP_CAP, NEAR_CAP, everyOf, loopKeyOf, spentOf, type LoopRow, type LoopState } from './logic';
import strings from './List.strings.en.json';
import { pageFaq } from '../../faq';
import { namedAnswers } from '../../faqNamed';
import aiStrings from '../../strings.en.json';

export interface LoopsListProps {
  /** The computer's name, as the top bar shows it. */
  computer: string;
  /** The link to a chat (the AI routes' conversation link); without it the chat shows as text. */
  chatHref?: (sid: string, realm: string) => string;
}

interface Row extends LoopRow {
  chat: string;
}

type T = ReturnType<typeof useStrings<typeof strings>>;
const col = createColumnHelper<Row>();
const TONE: Record<LoopState, Tone> = {
  running: 'ok', firing: 'ok', paused: 'neutral', error: 'warn', ended: 'neutral', expired: 'neutral', stopped: 'neutral', unknown: 'neutral',
};
const usd = new Intl.NumberFormat('en', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 });

const everyText = (t: T, ms: number) => {
  const e = everyOf(ms);
  // Exactly one has words of its own without the number ("Every minute"), so no language's plural form has to leave it out.
  return e.n === 1 ? t(`every.one.${e.unit}`) : t(`every.${e.unit}`, { count: e.n });
};
const runsText = (t: T, r: LoopRow) => (r.runs.max > 0 ? t('runs.of', { n: r.runs.n, count: r.runs.max }) : t('runs.only', { count: r.runs.n }));
const spentText = (t: T, r: LoopRow) => {
  const sp = spentOf(r);
  if (sp.k === 'usd') return usd.format(sp.v);
  return t(sp.k === 'small' ? 'spent.small' : sp.k === 'free' ? 'spent.free' : 'spent.none');
};
const pill = (t: T, st: LoopState) => (
  <StatusPill tone={TONE[st]} dot>
    {t(`st.${st}`)}
  </StatusPill>
);
const when = (iso: string) => (Number.isFinite(Date.parse(iso)) ? <When at={iso} /> : null);

export function LoopsList({ computer, chatHref }: LoopsListProps) {
  const t = useStrings(strings);
  // No computer: nothing is read, and the page says how to get or pick one.
  if (!useCurrentComputer()) return <NoComputer header={{ leading: <PixelSign name="loop" size={32} />, title: t('title'), subtitle: t('desc') }} />;
  return <Loops computer={computer} chatHref={chatHref} />;
}

function Loops({ computer, chatHref }: LoopsListProps) {
  const views = useAutomationViews('loops');
  const t = useStrings(strings);
  const ta = useStrings(aiStrings);
  const { items, byId } = pageFaq(ta);
  const q = useLoops();
  const { titles } = q;
  const rows = useMemo<Row[] | undefined>(
    () =>
      q.rows?.map((r) => {
        const title = titles.get(`${r.realm}/${r.sid}`);
        return { ...r, chat: title === undefined ? t('chat.unread', { id: r.sid.slice(0, 8) }) : (title ?? t('chat.untitled')) };
      }),
    [q.rows, titles, t],
  );
  const chatOf = (r: Row) => {
    const name = chatHref ? (
      <Link variant="plain" href={chatHref(r.sid, r.realm)}>
        {r.chat}
      </Link>
    ) : (
      r.chat
    );
    return <bdi>{name}</bdi>;
  };

  const columns = useMemo(
    () => [
      col.accessor('prompt', {
        header: t('col.loop'),
        meta: TABLE_NAME,
        cell: (c) => (
          <MarkCell weight="strong" mark={<PixelSign name="loop" />}>
            <CellLines>
              <bdi>{c.getValue()}</bdi>
              {/* The terminal draws no link inside a RowNote. */}
              {hostEnv().browserPage === true
                ? <RowNote cut sign={{ icon: 'message', label: t('col.chat') }}>{chatOf(c.row.original)}</RowNote>
                : <SignText sign={{ icon: 'message', label: t('col.chat') }}>{chatOf(c.row.original)}</SignText>}
            </CellLines>
          </MarkCell>
        ),
      }),
      col.display({
        id: 'promptInList',
        header: t('col.loop'),
        meta: LIST_NAME,
        cell: (c) => (
          <MarkCell weight="strong" gutter={false}>
            <CellLines>
              <bdi>{c.row.original.prompt}</bdi>
              {/* No link here: on a phone a press anywhere on the row opens the loop, and the open loop links its chat. */}
              <RowNote cut sign={{ icon: 'message', label: t('col.chat') }}><bdi>{c.row.original.chat}</bdi></RowNote>
            </CellLines>
          </MarkCell>
        ),
      }),
      col.display({ id: 'mark', header: t('col.loop'), meta: LEAD, cell: () => <PixelSign name="loop" /> }),
      col.accessor('intervalMs', { header: t('col.every'), meta: { width: '160px', priority: 2, wraps: true }, cell: (c) => everyText(t, c.getValue()) }),
      col.accessor((r) => r.runs.n, { id: 'runs', header: t('col.runs'), meta: { width: '200px', priority: 3, wraps: true }, cell: (c) => runsText(t, c.row.original) }),
      col.accessor('state', { header: t('col.state'), meta: { width: '160px', priority: 1, list: 'status' }, cell: (c) => pill(t, c.getValue()) }),
      // The chat already stands under the request. Its own column is optional.
      col.accessor('spentUsd', { id: 'spent', header: t('col.spent'), meta: { width: '104px', priority: 3, list: 'meta', listLabel: true, align: 'end' }, cell: (c) => spentText(t, c.row.original) }),
      col.accessor('chat', { header: t('col.chat'), meta: { minWidth: 160, priority: 4, list: false, defaultHidden: true } }),
    ],
    // chatOf reads only chatHref and t.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [t, chatHref],
  );

  const list = useDataView<Row>({
    rows,
    columns,
    getRowId: (r) => r.key,
    search: (r) => [r.prompt, r.chat],
    filters: [
      {
        id: 'state',
        label: t('filter.state'),
        value: (r) => r.group,
        options: [
          { value: 'active', label: t('f.active') },
          { value: 'paused', label: t('f.paused') },
          { value: 'over', label: t('f.over') },
        ],
      },
    ],
    pageSize: 50,
    isLoading: q.isPending,
    error: q.error,
  });
  const view = list.activeId === undefined ? list : { ...list, activeId: loopKeyOf(list.activeId) };

  // The limit only when it is near, and only from a listing that answered: never a guess while it cannot be read.
  const cap = q.active === null || q.active < NEAR_CAP ? '' : t(q.scope === 'all' ? 'cap' : 'capHere', { n: q.active, max: LOOP_CAP, computer });
  const [win, openDrawer, closeDrawer] = useDrawerParam('win');
  const ts = useStrings(editStrings);
  const make = { label: ts('new'), icon: 'plus' as const, onPress: () => openDrawer('new-loop') };
  // An empty list offers it in its middle; while the list cannot be read the table shows the error there, so it stays here.
  const none = q.rows !== undefined && q.rows.length === 0 && !q.error;
  const few = isFew(view);
  const header = {
    leading: <PixelSign name="loop" size={32} />,
    title: t('title'),
    subtitle: cap ? `${t('desc')} ${cap}` : t('desc'),
    // One accent per screen: an open loop's own action may own it, and an empty list offers New loop itself.
    primaryQuiet: view.activeId !== undefined,
    ...(few ? { actions: <ReadAgain onPress={q.refetch} /> } : {}),
    ...(none ? {} : { primary: make }),
  };
  const drawer = win === 'new-loop' && <NewLoopDrawer computer={computer} onClose={closeDrawer} />;
  const current = rows?.find((r) => r.key === view.activeId);

  if (q.error && !q.rows) {
    return (
      <>
      <ListDetailPage views={views}
        mode="side"
        // No rows, so no fold under them: the answer it leads to is one press away in the head.
        header={{ ...header, actions: <FaqLink item={byId.autoKinds}>{t('more')}</FaqLink> }}
        // The kit says why from the answer: the computer's own password or access settings, slow, or no answer.
        state={{ kind: 'readFailed', failures: [{ id: 'loops', context: t('error.title'), error: q.error, retry: q.refetch }] }}
        list={null}
        detail={null}
      />
      {drawer}
      </>
    );
  }
  return (
    <>
    <ListDetailPage views={views}
      mode="side"
      storageKey="ai-loops"
      header={header}
      faq={view.activeId === undefined ? { items, answers: namedAnswers(ta, computer), on: 'loops' } : undefined}
      list={
        <>
          <DataTable
            label={t('title')}
            view={view}
            columns={columns}
            search={t('search')}
            onRetry={q.refetch}
            onRefresh={q.refetch}
            onRowAction={(r) => view.open(r.key)}
            storageKey="ai-loops"
            presentation="cards"
            className={cards.tiles}
            bare={few}
            fill={false}
            cardRender={(r) => <LoopCard row={r} chat={titles.has(`${r.realm}/${r.sid}`) ? r.chat : undefined} state={pill(t, r.state)} every={everyText(t, r.intervalMs)} spent={`${t('col.spent')}: ${spentText(t, r)}`} />}
            countLabel={(n) => t('count', { count: n })}
            noMatch={t('noMatch')}
            empty={<Nothing scene="schedules" title={t('empty.title')} body={t('empty.body')} action={<Button variant="primary" icon="plus" onPress={make.onPress}>{ts('new')}</Button>} />}
          />
        </>
      }
      detail={
        view.activeId === undefined ? null : current ? (
          <LoopDetail row={current} chat={chatOf(current)} computer={computer} />
        ) : rows ? (
          <DetailBody>
            <Stack gap={3}>
              <EmptyState icon="not-found" size="sm" title={t('d.notFound')} />
              <HeldLoopChange loopKey={view.activeId} computer={computer} />
            </Stack>
          </DetailBody>
        ) : null
      }
    />
    {drawer}
    </>
  );
}

function LoopDetail({ row, chat, computer }: { row: Row; chat: React.ReactNode; computer: string }) {
  const t = useStrings(strings);
  // What a person looks for first: why it stopped or what went wrong, where it runs, when it runs next, how far it is.
  const facts = [
    ...(row.stopReason && row.group === 'over' ? [{ label: t('d.stopped'), value: t(`stop.${row.stopReason}`) }] : []),
    ...(row.lastError ? [{ label: t('d.problem'), value: <bdi>{row.lastError}</bdi>, wide: true }] : []),
    { label: t('col.chat'), value: chat },
    { label: t('col.every'), value: everyText(t, row.intervalMs) },
    ...(row.nextInMs > 0 ? [{ label: t('d.next'), value: formatRelative(Date.now() + row.nextInMs) }] : []),
    // "Not yet" only before the first run; a run whose time the agent did not give is left out.
    { label: t('d.lastRun'), value: when(row.lastRunAt) ?? (row.runs.n === 0 ? t('d.notYet') : null) },
    { label: t('col.runs'), value: runsText(t, row) },
    { label: t('col.spent'), value: spentText(t, row) },
    { label: t('d.started'), value: when(row.createdAt) },
    ...(row.expiresAt && row.group !== 'over' ? [{ label: t('d.ends'), value: when(row.expiresAt) }] : []),
    ...(row.group === 'over' ? [] : [{ label: t('d.kept'), value: t('d.memory', { computer }), wide: true }]),
  ].filter((f) => f.value !== null);
  return <LoopDetailFrame row={row} computer={computer} status={pill(t, row.state)} facts={facts} />;
}
