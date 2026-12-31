// AI usage and limits in the terminal: the same data, states, cards and actions as UsageSection.tsx, drawn with the
// terminal prims. Each lane is one row: its name in a column as wide as the longest name, then the bar (it takes the
// rest of the row) and the percent, right-aligned. A lane without a bar says its words where the bar starts, cut at the
// end when the row is too narrow. The web's lanes grid (a label column, `display: contents` rows and a state that spans
// two tracks) has no flex form: drawn by the compat runtime the name, bar and percent ran together and overlapped.
import { Band, Button, createColumnHelper, DataTable, EmptyState, ErrorState, FaqLink, Meter, Skeleton, useDataView, useGo, useStrings } from '@kit';
import { Box, Text, padCells, widestCells } from '@term/prim';
import { useMemo } from 'react';
import { useServerKinds, usePlans, useSubs, useUsage, usageError } from '../data';
import { aiUsage, asOf, LANES, laneLevel, laneWords, type LaneReading, type UsageRow } from '../logic';
import { links } from '../links';
import { usePlace } from '../pagelinks';
import type { RawUsage } from '../types';
import { useFreePlanStatus } from '@core';
import { pageFaq } from '../faq';
import { readAt } from '../usage/first.pure';
import words from '../usage/strings.en.json';
import { firstWords } from '../usage/words';
import { ServerMark } from './ServerMark';
import { Section, type T, say } from './Bits';
import type * as Web from './UsageSection';

const col = createColumnHelper<UsageRow>();

// "100%" is the widest percent.
const PCT_CELLS = 4;

/** One lane's bar and percent, or its words when it has no bar (not on this server, no reading). */
function Lane({ t, l }: { t: T; l: LaneReading }) {
  const words = say(t, laneWords(l));
  const name = t(`aiu.lane.${l.lane}`);
  if (l.off || l.pct === null) return <Text colour="muted" truncate grow={1} shrink={1}>{words}</Text>;
  const level = laneLevel(l.pct);
  return (
    <>
      <Meter size="fill" value={l.pct} label={name} tone={level === 'full' ? 'danger' : level === 'high' ? 'warn' : 'neutral'} />
      <Text shrink={0} sem={{ description: words }}>{padCells(t('aiu.pct', { pct: l.pct }), PCT_CELLS, 'end')}</Text>
    </>
  );
}

/** Every lane of one server, in LANES order; a lane the server's reading lacks shows a dash. */
function Lanes({ t, lanes }: { t: T; lanes: readonly LaneReading[] }) {
  const names = LANES.map((l) => t(`aiu.lane.${l}`));
  const nameCells = widestCells(names);
  return (
    <Box dir="column" shrink={0} grow={1} width="100%" minWidth={0}>
      {LANES.map((l, i) => {
        const lane = lanes.find((x) => x.lane === l);
        return (
          <Box key={l} dir="row" gapX={2} shrink={0} minWidth={0}>
            <Text colour="muted" shrink={0}>{padCells(names[i]!, nameCells)}</Text>
            <Box dir="row" gapX={1} grow={1} shrink={1} minWidth={0}>
              {lane ? <Lane t={t} l={lane} /> : <Text colour="faint">—</Text>}
            </Box>
          </Box>
        );
      })}
    </Box>
  );
}

/** What the web's page says first: the allowance that is used up or runs low, when it drops back, and when all this was
 *  read. One's own AI plan stands beside it; the ways to a bigger server are on the cards. */
function First({ rows }: { rows: readonly UsageRow[] }) {
  const w = useStrings(words);
  const models = usePlace('ai');
  const { sentence, then, own } = firstWords(w, rows);
  const time = asOf(readAt(rows));
  return (
    <Box dir="column" shrink={0}>
      <Text bold>{sentence}</Text>
      {then && <Text>{then}</Text>}
      {time && <Text colour="muted">{w('readAt', { time })}</Text>}
      {own && models && <Box dir="row" shrink={0}><Button size="sm" onPress={models.open}>{w('own')}</Button></Box>}
    </Box>
  );
}

export const UsageSection: typeof Web.UsageSection = ({ t, banned }) => {
  const { status } = useFreePlanStatus();
  const usage = useUsage();
  const subs = useSubs();
  const plans = usePlans();
  const kinds = useServerKinds();
  const go = useGo();
  const market = usePlace('market');
  const view = useMemo(
    () => (usage.data ? aiUsage(usage.data as RawUsage, subs.data?.subs ?? null, plans.data ?? null, kinds.data ?? {}, kinds.placements) : null),
    [usage.data, subs.data, plans.data, kinds.data, kinds.placements],
  );

  // The card's foot action, as the web's: Upgrade for a plan with a bigger version, else See plans or See bare metal, else
  // none.
  const more = (r: UsageRow) => {
    if (r.sub && r.upPlan) {
      return (
        <Button
          size="sm"
          isDisabled={banned}
          disabledReason={t('mkt.suspended')}
          onPress={() => go(links.checkout('upgrade', { sub: r.sub, plan: r.upPlan, exact: true, family: r.suggest, view: 'wallet' }))}
          aria-label={t('up.buttonNamed', { server: r.name })}
        >
          {t('up.button')}
        </Button>
      );
    }
    if (r.suggest) {
      const fam = r.suggest;
      return (
        <Button size="sm" onPress={() => go(links.plansFor(fam))}>
          {t('aiu.more')}
        </Button>
      );
    }
    if (r.bareNext && market) {
      return (
        <Button size="sm" onPress={market.open} aria-label={t('aiu.bareNamed')}>
          {t('aiu.bare')}
        </Button>
      );
    }
    return null;
  };

  // The server once, then what it runs on: the plan's title (else the tier word) and the multiple of the free allowance.
  const kindOf = (r: UsageRow) => r.plan ?? (r.tier ? t(`aiu.tier.${r.tier}`) : null);
  const head = (r: UsageRow) => {
    const kind = kindOf(r);
    const mult = r.mult && !r.bare ? t('ai.included') : null;
    return (
      <Box dir="row" gap={1} shrink={1} minWidth={0}>
        <ServerMark name={r.name} size="lg" />
        <Text bold truncate>{r.name}</Text>
        {(kind || mult) && <Text colour="muted" truncate>{`· ${[kind, mult].filter(Boolean).join(' · ')}`}</Text>}
      </Box>
    );
  };

  const columns = [
    col.accessor('name', {
      id: 'server',
      header: t('col.server'),
      meta: { pinned: true, list: 'primary', label: t('col.server') },
      cell: (c) => head(c.row.original),
    }),
    col.display({
      id: 'lanes',
      header: t('aiu.title'),
      meta: { list: 'meta', listWraps: true, label: t('aiu.title') },
      cell: (c) => {
        const r = c.row.original;
        if (!r.ok) {
          return (
            <Box dir="column" gap={1} shrink={0}>
              <Text colour="muted">{t('aiu.unavailable')}</Text>
              <Button size="sm" icon="reload" chip={false} busy={usage.isFetching} onPress={() => void usage.refetch()}>
                {t('action.tryAgain')}
              </Button>
            </Box>
          );
        }
        return <Lanes t={t} lanes={r.lanes} />;
      },
    }),
    col.display({
      id: 'action',
      header: t('col.action'),
      meta: { label: t('col.action'), list: false, card: 'foot' },
      cell: (c) => more(c.row.original),
    }),
  ];
  const rowsView = useDataView<UsageRow>({ rows: view?.servers, columns, getRowId: (r) => r.id, search: false, param: 'ai' });

  return (
    <Section
      id="usage"
      title={t('aiu.title')}
      description={
        <>
          {t('aiu.shared')} <FaqLink item={pageFaq(t, status?.policy === 'legacy').byId.aiAllowance}>{t('aiu.allowanceMore')}</FaqLink>
        </>
      }
    >
      <Box dir="column" gap={1} shrink={0}>
        {usage.isPending ? (
          <Skeleton variant="table" rows={3} columns={6} />
        ) : usage.isError && usage.error?.kind === 'forbidden' ? (
          <Band error={usage.error}>{t(usageError(usage.error.kind))}</Band>
        ) : usage.isError || !view ? (
          <ErrorState size="sm" title={t(usageError(usage.error?.kind))} error={usage.error} onRetry={() => void usage.refetch()} />
        ) : view.servers.length === 0 ? (
          <EmptyState
            size="sm"
            icon="ai"
            title={t('ai.usage')}
            body={t('ai.details')}
            action={
              <Button variant="secondary" icon="reload" onPress={() => void usage.refetch()}>
                {t('servers.refreshUsage')}
              </Button>
            }
          />
        ) : (
          <>
            <First rows={view.servers} />
            <DataTable<UsageRow>
              label={t('aiu.title')}
              view={rowsView}
              getRowId={(r) => r.id}
              onRowAction={false}
              fill={false}
              presentation="cards"
              onRefresh={() => void usage.refetch()}
              countLabel={(n) => t('subs.count', { count: n })}
              columns={columns}
            />
            {view.truncated && <Text colour="muted" sem={{ role: 'status' }}>{t('aiu.truncated')}</Text>}
          </>
        )}
      </Box>
    </Section>
  );
};
