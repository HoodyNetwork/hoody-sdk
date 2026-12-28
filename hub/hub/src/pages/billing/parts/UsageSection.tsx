// AI usage and limits: each server has its own free allowance. The page shows tier, multiple and five lanes
// (bar plus percent in steps of 10, "drops back about …" in the tooltip). "More AI" is always a bigger server plan
// or a bare-metal machine. A few servers are plain cards with Refresh in the section's head; more than that get the kit's
// bar over them (how many, sorting, Refresh).
import {
  Band,
  Button,
  IconButton,
  RowNote,
  Stack,
  artUsage,
  createColumnHelper,
  cx,
  DataTable,
  Drawing,
  Row,
  EmptyState,
  ErrorState,
  FaqLink,
  Meter,
  Skeleton,
  useDataView,
  useGo,
} from '@kit';
import { useMemo } from 'react';
import { useServerKinds, usePlans, useSubs, useUsage, usageError } from '../data';
import { aiUsage, LANES, laneLevel, laneWords, type LaneReading, type UsageRow } from '../logic';
import { links } from '../links';
import { usePlace } from '../pagelinks';
import type { RawUsage } from '../types';
import { useFreePlanStatus } from '@core';
import { pageFaq } from '../faq';
import { ServerMark } from './ServerMark';
import { Section, type T, say } from './Bits';
import s from './parts.module.css';

const col = createColumnHelper<UsageRow>();

/** Up to this many cards (two rows on a wide page) are seen at a glance; more need the bar's count and sorting. */
const FEW = 6;

// One lane's bar and percent as two cells of the lanes grid (label | bar | value, parts.module.css .usageLanes), so
// every row shares one label column sized to the longest name. A lane without a bar (not on this server, no reading)
// fills the bar and value cells with its words, aligned where the bars start.
function Lane({ t, l }: { t: T; l: LaneReading }) {
  const words = say(t, laneWords(l));
  const name = t(`aiu.lane.${l.lane}`);
  const title = t('aiu.laneTitle', { name, words });
  if (l.off || l.pct === null) {
    return (
      <span className={cx(s.usageLaneState, s.muted)} title={title}>
        {words}
      </span>
    );
  }
  const level = laneLevel(l.pct);
  return (
    <>
      <Meter size="fill" value={l.pct} label={name} tone={level === 'full' ? 'danger' : level === 'high' ? 'warn' : 'neutral'} />
      <span aria-description={words} title={title} className={cx(s.mono, s.usagePct)}>{t('aiu.pct', { pct: l.pct })}</span>
    </>
  );
}

export function UsageSection({ t, banned }: { t: T; banned: boolean }) {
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

  const more = (r: UsageRow) => {
    if (r.sub && r.upPlan) {
      return (
        <Button
          size="sm"
          isDisabled={banned}
          disabledReason={t('mkt.suspended')}
          onPress={() =>
            go(
              // upPlan is a version id: an exact link opens that version or says it is gone, never another entry
              // whose family id happens to match (as the Plans columns' links).
              links.checkout('upgrade', {
                sub: r.sub,
                plan: r.upPlan,
                exact: true,
                family: r.suggest,
                view: 'wallet',
              }),
            )
          }
          // 'Upgrade' as in the Subscriptions row, named for its server: the chip button with the longer
          // 'Upgrade this server' would not fit the action column at 1350.
          aria-label={t('up.buttonNamed', { server: r.name })}
        >
          {t('up.button')}
        </Button>
      );
    }
    // Every card's foot action draws as the Upgrade button does (secondary, small, its end glyph), so the cards' feet
    // read alike whichever action a server gets.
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
        // Short like the plan suggestion's 'See plans', so it fits the action column; the name also says what for
        // (label in name: the drawn words open it).
        <Button size="sm" onPress={market.open} aria-label={t('aiu.bareNamed')}>
          {t('aiu.bare')}
        </Button>
      );
    }
    return null;
  };

  // The card's header names the server once, and under it what it runs on, once: the plan's title (else the tier word,
  // for a free or bare-metal server with no plan) and the multiple of the free allowance. The plan's AI tier word is not
  // repeated beside its own plan title (the lab plans are titled by their tier: "Plus" over "Plus" read as two things).
  const kindOf = (r: UsageRow) => r.plan ?? (r.tier ? t(`aiu.tier.${r.tier}`) : null);
  const head = (r: UsageRow) => {
    const kind = kindOf(r);
    const mult = r.mult && !r.bare ? t('ai.included') : null;
    return (
      <Row>
        <ServerMark name={r.name} size="lg" />
        <span className={s.usageName}>
          <strong dir="auto">{r.name}</strong>
          {(kind || mult) && (
            <span className={cx(s.muted, s.small)}>
              {kind && <bdi>{kind}</bdi>}
              {kind && mult ? ' · ' : null}
              {mult}
            </span>
          )}
        </span>
      </Row>
    );
  };

  const lanesOf = (r: UsageRow, l: (typeof LANES)[number]) => r.lanes.find((x) => x.lane === l);
  const columns = [
    col.accessor('name', {
      id: 'server',
      header: t('col.server'),
      meta: { pinned: true, list: 'primary', label: t('col.server') },
      cell: (c) => head(c.row.original),
    }),
    // Cards only: every lane with its name, one per line. A server that could not be read says so here, as a plain
    // line where its lanes would be, with the section's own refresh beside it.
    col.display({
      id: 'lanes',
      header: t('aiu.title'),
      meta: { list: 'meta', listWraps: true, label: t('aiu.title') },
      cell: (c) => {
        const r = c.row.original;
        if (!r.ok) {
          return (
            <Stack gap={3} align="start">
              <RowNote>{t('aiu.unavailable')}</RowNote>
              <Button size="sm" icon="reload" chip={false} busy={usage.isFetching} onPress={() => void usage.refetch()}>
                {t('action.tryAgain')}
              </Button>
            </Stack>
          );
        }
        return (
          <div className={s.usageLanes}>
            {LANES.map((l) => {
              const lane = lanesOf(r, l);
              return (
                <div key={l} className={s.usageLane}>
                  <span className={cx(s.muted, s.usageLaneName)}>{t(`aiu.lane.${l}`)}</span>
                  {lane ? <Lane t={t} l={lane} /> : <span className={cx(s.usageLaneState, s.faint)}>—</span>}
                </div>
              );
            })}
          </div>
        );
      },
    }),
    col.display({
      id: 'action',
      header: t('col.action'),
      meta: { label: t('col.action'), list: false, card: 'foot' },
      cell: (c) => more(c.row.original),
    }),
  ];
  // Its own view under the 'ai' URL prefix: Server subscriptions above own the page's ?q and ?sort. No search box.
  const rowsView = useDataView<UsageRow>({ rows: view?.servers, columns, getRowId: (r) => r.id, search: false, param: 'ai' });
  const shown = view?.servers.length ?? 0;
  const many = shown > FEW;

  return (
    <Section
      id="usage"
      title={t('aiu.title')}
      actions={shown > 0 && !many && !usage.isError ? <IconButton icon="reload" label={t('aiu.refresh')} busy={usage.isFetching} onPress={() => void usage.refetch()} /> : undefined}
      description={
        <>
          {t('aiu.shared')} <FaqLink item={pageFaq(t, status?.policy === 'legacy').byId.aiAllowance}>{t('aiu.allowanceMore')}</FaqLink>
        </>
      }
    >
      <div className={s.usageBody}>
        {usage.isPending ? (
          <Skeleton variant="table" rows={3} columns={6} />
        ) : usage.isError && usage.error?.kind === 'forbidden' ? (
          // The sign-in cannot read usage. Keep the error details without suggesting a network retry.
          <Band error={usage.error}>{t(usageError(usage.error.kind))}</Band>
        ) : usage.isError || !view ? (
          <ErrorState size="sm" title={t(usageError(usage.error?.kind))} error={usage.error} onRetry={() => void usage.refetch()} />
        ) : view.servers.length === 0 ? (
          <EmptyState
            size="sm"
            icon="gauge"
            picture={<Drawing art={artUsage} />}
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
            <div className={many ? undefined : s.usageFrame}>
              <div data-usage="cards" className={many ? undefined : s.usageCards}>
                <DataTable<UsageRow>
                  label={t('aiu.title')}
                  view={rowsView}
                  getRowId={(r) => r.id}
                  onRowAction={false}
                  fill={false}
                  presentation="cards"
                  // A few cards stand on the page: no frame, no bar. Refresh is in the section's head.
                  bare={!many}
                  onRefresh={() => void usage.refetch()}
                  columns={columns}
                  countLabel={(n) => t('subs.count', { count: n })}
                />
              </div>
            </div>
            {view.truncated && (
              <p className={s.partial} role="status" /* reason: one-line inline hint that the read was cut, not a state */>
                {t('aiu.truncated')}
              </p>
            )}
          </>
        )}
      </div>
    </Section>
  );
}
