import { creditAmount } from './logic';
import { useCredit } from './data';
import { FreePlanAvailability } from '@kit';
// Models & keys → Hoody AI allowance: each of the account's servers with its five AI lanes, read by core's lane rules
// (the ones Billing's usage table and the Servers cards use), so a lane says the same thing on every page. What was not
// read is never a 0: a server whose reading is unavailable, and a lane with no reading, say so in words. Wallet & usage
// keeps the full table with tiers and upgrades; the toolbar links there.
// The account credit read is separate from the server lanes and from the wallet.
import { LANES, laneLevel, laneWords, usageRefusal, type Lane } from '@core';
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
  SubSection,
  TextButton,
  followPageLink,
  useDataView,
  useGo,
  usePageLink,
  useStrings,
  type SectionState,
} from '@kit';
import { useMemo } from 'react';
import { links as billing } from '../billing/links';
import { useAllowance, type AllowanceServer } from './data';
import { LaneReading } from './LaneReading';
import aiStrings from './strings.en.json';
import strings from './Allowance.strings.en.json';

type T = ReturnType<typeof useStrings<typeof strings>>;
const col = createColumnHelper<AllowanceServer>();
// The table draws its own states (loading, error and empty).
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

export function AllowanceSection({ compact = false }: { compact?: boolean }) {
  const t = useStrings(strings);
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
          return (
            <Row gap={3} wrap>
              {LANES.map((lane) => (
                <Row key={lane} gap={1}>
                  <span>{t(`aiu.lane.${lane}`)}</span>
                  {laneCell(t, r, lane)}
                </Row>
              ))}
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
    pageSize: 6,
    more: true,
    isLoading: read.isPending,
    error: read.error ?? undefined,
  });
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
          // No server: the way to one (the plans) beside the words; the empty table draws no toolbar.
          empty={
            <EmptyState
              size="sm"
              icon="ai"
              title={t('empty.reading')}
              body={t('empty.owned')}
            />
          }
          noViewMenu
          presentation="auto"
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
        {!compact && !read.error && read.data?.servers.length === 0 && (
          <FreePlanAvailability compact>
            {wallet ? <Button onPress={() => (wallet.kind === 'hub' ? go(billing.plans) : followPageLink(wallet, go))}>{t('empty.plans')}</Button> : null}
          </FreePlanAvailability>
        )}
      </SubSection>
      {/* The account's own credit is one line, no part of its own. */}
      <SettingGroup label={t('credit.title')}>
        <SettingRow
          label={t('credit.title')}
          help={t('credit.separate')}
          actions={!compact && wallet && read.data?.servers.length !== 0 ? (
            <Button onPress={() => (wallet.kind === 'hub' ? go(billing.plans) : followPageLink(wallet, go))}>{t('empty.plans')}</Button>
          ) : undefined}
        >
          <CreditBalance />
        </SettingRow>
      </SettingGroup>
    </>
  );
}
