import { creditAmount } from './logic';
import { useCredit } from './data';
// Models & keys → Hoody AI allowance: each of the account's servers with its five AI lanes, read by core's lane rules
// (the ones Billing's usage table and the Servers cards use), so a lane says the same thing on every page. What was not
// read is never a 0: a server whose reading is unavailable, and a lane with no reading, say so in words. Wallet & usage
// keeps the full table with tiers and upgrades; the toolbar links there.
// The account credit read is separate from the server lanes and from the wallet.
import { hostEnv, LANES, laneLevel, laneWords, usageRefusal, type Lane } from '@core';
import {
  Button,
  CellLines,
  createColumnHelper,
  DataTable,
  EmptyState,
  Row,
  RowNote,
  SettingGroup,
  SettingRow,
  SettingSwitch,
  SubSection,
  TextButton,
  followPageLink,
  IconButton,
  useDataView,
  useGo,
  useLiveStatusOn,
  usePageLink,
  useStrings,
  type SectionState,
} from '@kit';
import { Area } from '@kit/look';
import { useMemo } from 'react';
import { links as billing } from '../billing/links';
import { useAllowance, type AllowanceServer } from './data';
import { LaneReading } from './LaneReading';
import aiStrings from './strings.en.json';
import strings from './Allowance.strings.en.json';
import s from './Models.module.css';

type T = ReturnType<typeof useStrings<typeof strings>>;
const col = createColumnHelper<AllowanceServer>();
// The table draws its own states (loading, error and empty).
const PAGE = 6;
const READY: SectionState = { kind: 'ready' };

/** One lane of one server: its percent and bar, or its words when there is nothing to draw. */
function laneCell(t: T, r: AllowanceServer, lane: Lane) {
  // An unreadable server says why once under its name (serverCell), so its lanes stay empty instead of repeating "No reading".
  if (!r.ok) return null;
  const l = r.lanes.find((x) => x.lane === lane);
  // A lane the answer left out has no reading (never a 0).
  if (!l) return t('aiu.unknown');
  const w = laneWords(l);
  const words = t(w.k, w.v);
  if (l.off || l.pct === null) return <RowNote>{words}</RowNote>;
  const level = laneLevel(l.pct);
  return (
    <LaneReading
      pct={l.pct}
      label={t('aiu.laneTitle', { name: t(`aiu.lane.${lane}`), words })}
      tone={level === 'full' ? 'danger' : level === 'high' ? 'warn' : 'neutral'}
    />
  );
}

/** The server's name; an unreadable server carries the reason and retry action once under its name. */
function serverCell(t: T, r: AllowanceServer, onRetry: () => void) {
  return (
    <CellLines>
      <bdi>{r.name}</bdi>
      {!r.ok && (
        <Row gap={1} wrap align="center">
          <RowNote>{t('aiu.unavailable')}</RowNote>
          <TextButton onPress={onRetry}>{t('aiu.retry')}</TextButton>
        </Row>
      )}
    </CellLines>
  );
}

function CreditBalance() {
  const t = useStrings(strings);
  const ai = useStrings(aiStrings);
  const balance = useCredit();
  const amount = creditAmount(balance.data);
  return <>{balance.isPending ? t('credit.loading') : amount === null
    ? ai('spend.creditUnknown') : ai('spend.creditLeft', { amount: '$' + amount.toFixed(2) })}</>;
}

/** Beside the allowance, since that is what its questions use: whether the Hub may ask the decision model for the Bots' short phrases. */
export function LiveStatusSetting() {
  const t = useStrings(strings);
  const [on, setOn] = useLiveStatusOn();
  return (
    <SettingGroup label={t('live.title')}>
      <SettingSwitch label={t('live.title')} help={t('live.help')} isSelected={on} onChange={setOn} />
    </SettingGroup>
  );
}

export function AllowanceSection({ compact = false }: { compact?: boolean }) {
  const t = useStrings(strings);
  const ai = useStrings(aiStrings);
  const read = useAllowance();
  const go = useGo();
  const wallet = usePageLink('billing');
  const refetch = () => void read.refetch();
  const columns = useMemo(
    () => [
      col.accessor('name', { header: t('col.server'), meta: { pinned: true, list: 'primary', minWidth: 116 }, cell: (c) => serverCell(t, c.row.original, refetch) }),
      col.display({
        id: 'lanes',
        header: t('label'),
        meta: { table: false, list: 'meta', listWraps: true },
        cell: (c) => {
          const r = c.row.original;
          if (!r.ok) return null;
          // On the web small names over their readings, in blocks of one width, so the bars of the servers stand under each other.
          const web = hostEnv().browserPage === true;
          return (
            <Row gap={3} wrap {...(web ? { align: 'start' as const } : {})}>
              {LANES.map((lane) => (web ? (
                <span key={lane} className={s.lane}>
                  <CellLines>
                    <RowNote>{t(`aiu.lane.${lane}`)}</RowNote>
                    {laneCell(t, r, lane)}
                  </CellLines>
                </span>
              ) : (
                <Row key={lane} gap={1}>
                  <span>{t(`aiu.lane.${lane}`)}</span>
                  {laneCell(t, r, lane)}
                </Row>
              )))}
            </Row>
          );
        },
      }),
      ...LANES.map((lane) =>
        col.display({
          id: lane,
          header: t(`aiu.lane.${lane}`),
          // Room for "100%" and its whole bar, on the web and in the terminal (15 cells); a long title breaks instead.
          meta: { minWidth: 116, headerWraps: true, list: false },
          cell: (c) => laneCell(t, c.row.original, lane),
        }),
      ),
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the first render's refetch stays valid: the query's own refetch is a stable function
    [t],
  );
  const view = useDataView({
    rows: read.data?.servers,
    columns,
    getRowId: (r: AllowanceServer) => r.id,
    param: 'allowance',
    pageSize: PAGE,
    more: true,
    isLoading: read.isPending,
    error: read.error ?? undefined,
  });
  const toPlans = () => (wallet?.kind === 'hub' ? go(billing.plans) : wallet && followPageLink(wallet, go));
  const servers = read.data?.servers;
  // A few servers compared: one line each, a column per kind of AI. No search and no toolbar: what they held stands in the head.
  if (!compact) {
    const few = !!servers && servers.length > 0 && servers.length <= PAGE && !read.error;
    return (
      <Area
        title={ai('sec.allowance')}
        // With no server the empty list says where the allowance comes from; the same twice says less.
        note={read.data?.truncated ? <><span>{ai('sec.allowanceDescServer')}</span> <span>{t('truncated')}</span></> : servers?.length === 0 ? undefined : ai('sec.allowanceDescServer')}
        tools={few ? <IconButton icon="reload" label={t('again')} isDisabled={read.isFetching} onPress={refetch} /> : undefined}
        // The ways out stay whatever the list holds, also when it could not be read. With no server the list itself offers the plans.
        // Below the list: beside the title they took a phone three lines.
        foot={wallet ? (
          <>
            <Button variant="secondary" onPress={() => (wallet.kind === 'hub' ? go(billing.usage) : followPageLink(wallet, go))}>{t('wallet')}</Button>
            {servers?.length !== 0 && <Button variant="secondary" onPress={toPlans}>{t('empty.plans')}</Button>}
          </>
        ) : undefined}
      >
        <DataTable
          fill={false}
          label={t('label')}
          columns={columns}
          view={view}
          bare={few}
          onRowAction={false}
          onRefresh={refetch}
          onRetry={refetch}
          errorBody={read.error ? t(usageRefusal((read.error as { kind?: string } | null)?.kind)) : undefined}
          countLabel={(n) => t('count', { count: n })}
          empty={
            <EmptyState size="sm" icon="ai" title={t('empty.reading')} body={t('empty.owned')} action={wallet ? <Button onPress={toPlans}>{t('empty.plans')}</Button> : undefined} />
          }
          noViewMenu
          presentation="auto"
        />
      </Area>
    );
  }
  // `compact`: the account has no server, and the section stands under the page's own way to one, so its empty table
  // offers none.
  return (
    <>
      <SubSection title={t('servers')} state={READY}>
        <DataTable
          fill={false}
          label={t('label')}
          columns={columns}
          view={view}
          onRowAction={false}
          onRefresh={() => void read.refetch()}
          onRetry={() => void read.refetch()}
          // The usage read's refusals in core's words (a sign-in that may not see usage, read too often, failed).
          errorBody={read.error ? t(usageRefusal((read.error as { kind?: string } | null)?.kind)) : undefined}
          countLabel={(n) => t('count', { count: n })}
          // Nothing to list: the plans beside the words; the empty table draws no toolbar.
          empty={
            <EmptyState
              size="sm"
              icon="ai"
              title={t('empty.reading')}
              body={t('empty.owned')}
              action={!compact && wallet ? <Button onPress={toPlans}>{t('empty.plans')}</Button> : undefined}
            />
          }
          noViewMenu
          // On the web a server is one list row: its name, then every lane with its bar. As a table the five lanes were squeezed
          // beside the settings menu, and a phone showed the first one only. A terminal keeps its own table.
          presentation={hostEnv().browserPage === true ? 'list' : 'auto'}
          toolbarActions={
            wallet
              ? [
                  {
                    id: 'wallet',
                    label: t('wallet'),
                    icon: 'arrow-right',
                    onPress: () => (wallet.kind === 'hub' ? go(billing.usage) : followPageLink(wallet, go)),
                  },
                ]
              : undefined
          }
          toolbarNote={read.data?.truncated ? t('truncated') : undefined}
        />
      </SubSection>
      {/* The account's own credit is one line, no part of its own. */}
      <SettingGroup label={t('credit.title')}>
        <SettingRow
          label={t('credit.title')}
          help={t('credit.separate')}
          actions={!compact && wallet && read.data?.servers.length !== 0 ? (
            <Button onPress={toPlans}>{t('empty.plans')}</Button>
          ) : undefined}
        >
          <CreditBalance />
        </SettingRow>
      </SettingGroup>
      <LiveStatusSetting />
    </>
  );
}
