// The computer's loops (Automations → Loops), read only, as a list with a light detail beside it. A row is what the loop
// repeats, with the chat it runs in under it, then how often, how far and its state (what it spent, and the chat as a
// column to sort by, can be turned on in the view options; both are in the open loop). The computer's limit covers every
// realm: the head counts against it only when it is near (NEAR_CAP). What pausing does to the chat stands on a paused
// loop and in the pause confirm. New loop and a loop's changes live in Edit.tsx. The host gives the computer's name and,
// when it has one, the link to a chat.
import { hostEnv, useCurrentComputer } from '@core';
import {
  artLoop, Button, CellLines, ComputerRequired, DataTable, DetailBody, Drawing, EmptyState, FaqLink, Icon, ListDetailPage, Link, MarkCell, Row as Line, RowNote, Stack, StatusPill, createColumnHelper,
  When, formatRelative, useDataView, useStrings, type Tone,
} from '@kit';
import { useMemo, useState } from 'react';
import { LEAD, LIST_NAME, TABLE_NAME } from '../nameColumns';
import { WhichOne } from '../Which';
import { useLoops } from './data';
import { HeldLoopChange, LoopDetailFrame, NewLoopDrawer } from './Edit';
import editStrings from './Edit.strings.en.json';
import { LOOP_CAP, NEAR_CAP, everyOf, spentOf, type LoopRow, type LoopState } from './logic';
import strings from './List.strings.en.json';
import s from './List.module.css';
import { pageFaq } from '../../faq';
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
  if (!useCurrentComputer()) return <ComputerRequired state="none" header={{ title: t('title'), subtitle: t('desc') }} />;
  return <Loops computer={computer} chatHref={chatHref} />;
}

function Loops({ computer, chatHref }: LoopsListProps) {
  const t = useStrings(strings);
  const { items, byId } = pageFaq(useStrings(aiStrings));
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
          <MarkCell weight="strong" mark={<Icon name="reload" size="sm" />}>
            <CellLines>
              <bdi>{c.getValue()}</bdi>
              {/* The terminal draws no link inside a RowNote: there the line is a plain kit Row. */}
              {hostEnv().browserPage === true
                ? <RowNote cut><Icon name="message" size="sm" label={t('col.chat')} /> {chatOf(c.row.original)}</RowNote>
                : <Line gap={1}><Icon name="message" size="sm" label={t('col.chat')} />{chatOf(c.row.original)}</Line>}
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
              <RowNote cut><Icon name="message" size="sm" label={t('col.chat')} /> <bdi>{c.row.original.chat}</bdi></RowNote>
            </CellLines>
          </MarkCell>
        ),
      }),
      col.display({ id: 'mark', header: t('col.loop'), meta: LEAD, cell: () => <Icon name="reload" tone="muted" /> }),
      col.accessor('intervalMs', { header: t('col.every'), meta: { width: '160px', priority: 2, wraps: true }, cell: (c) => everyText(t, c.getValue()) }),
      col.accessor((r) => r.runs.n, { id: 'runs', header: t('col.runs'), meta: { width: '200px', priority: 3, wraps: true }, cell: (c) => runsText(t, c.row.original) }),
      col.accessor('state', { header: t('col.state'), meta: { width: '160px', priority: 1, list: 'status' }, cell: (c) => pill(t, c.getValue()) }),
      // Off until the person turns them on in the view options.
      col.accessor('spentUsd', { id: 'spent', header: t('col.spent'), meta: { width: '104px', priority: 4, list: false, defaultHidden: true }, cell: (c) => spentText(t, c.row.original) }),
      col.accessor('chat', { header: t('col.chat'), meta: { minWidth: 160, priority: 4, list: false, defaultHidden: true } }),
    ],
    // chatOf reads only chatHref and t.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [t, chatHref],
  );

  const view = useDataView<Row>({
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

  // The limit only when it is near, and only from a listing that answered: never a guess while it cannot be read.
  const cap = q.active === null || q.active < NEAR_CAP ? '' : t(q.scope === 'all' ? 'cap' : 'capHere', { n: q.active, max: LOOP_CAP, computer });
  const [making, setMaking] = useState(false);
  const ts = useStrings(editStrings);
  const make = { label: ts('new'), icon: 'plus' as const, onPress: () => setMaking(true) };
  // An empty list offers it in its middle; while the list cannot be read the table shows the error there, so it stays here.
  const none = q.rows !== undefined && q.rows.length === 0 && !q.error;
  const header = {
    title: t('title'),
    subtitle: cap ? `${t('desc')} ${cap}` : t('desc'),
    // One accent per screen: an open loop's own action may own it, and an empty list offers New loop itself.
    primaryQuiet: view.activeId !== undefined,
    ...(none ? {} : { primary: make }),
  };
  const drawer = making && <NewLoopDrawer computer={computer} onClose={() => setMaking(false)} />;
  const current = rows?.find((r) => r.key === view.activeId);

  if (q.error && !q.rows) {
    return (
      <>
      <ListDetailPage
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
    <ListDetailPage
      mode="side"
      storageKey="ai-loops"
      header={header}
      faq={view.activeId === undefined ? { items, on: 'loops' } : undefined}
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
            countLabel={(n) => t('count', { count: n })}
            noMatch={t('noMatch')}
            empty={<EmptyState icon="reload" picture={<Drawing art={artLoop} />} title={t('empty.title')} body={t('empty.body')} action={<Button variant="primary" icon="plus" onPress={make.onPress}>{ts('new')}</Button>} />}
          />
          {view.activeId === undefined && <WhichOne here="loop" />}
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

/** The longest request the open loop's title shows whole on a phone. */
const SHORT_PROMPT = 40;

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
    // The head shows the request on one line and may cut it: here it stands whole, unless it is short.
    ...(row.promptFull !== row.prompt || row.prompt.length > SHORT_PROMPT ? [{ label: t('d.prompt'), value: <bdi className={s.prompt}>{row.promptFull}</bdi>, wide: true }] : []),
    ...(row.group === 'over' ? [] : [{ label: t('d.kept'), value: t('d.memory', { computer }), wide: true }]),
  ].filter((f) => f.value !== null);
  return <LoopDetailFrame row={row} computer={computer} status={pill(t, row.state)} facts={facts} />;
}
