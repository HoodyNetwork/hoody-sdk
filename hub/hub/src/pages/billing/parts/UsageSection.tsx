// Wallet > AI usage & limits. First one sentence: the allowance that is used up or runs low, when it drops back, and the
// one way to more. Then every server with its five readings. "More AI" is always a bigger server plan or a bare-metal
// machine. A few servers stand on the page as they are; more than that get the kit's bar (how many, sorting, Refresh).
import {
  Band,
  Button,
  DataTable,
  ErrorState,
  FaqLink,
  IconButton,
  InfoTip,
  PixelSign,
  RowNote,
  Skeleton,
  Stack,
  createColumnHelper,
  useContainerNarrow,
  useDataView,
  useGo,
  useStrings,
} from '@kit';
import { Area, EmptyScene } from '@kit/look';
import { ServerHover } from '@kit';
import { useFreePlanStatus } from '@core';
import { type ReactNode, useMemo, useRef } from 'react';
import { usePlans, useServerKinds, useSubs, useUsage, usageError } from '../data';
import { pageFaq } from '../faq';
import { links } from '../links';
import { LANES, aiUsage, asOf, laneLevel, laneWords, type LaneReading, type UsageRow } from '../logic';
import { usePlace } from '../pagelinks';
import type { RawUsage } from '../types';
import { backAt, readAt } from '../usage/first.pure';
import words from '../usage/strings.en.json';
import s from '../usage/usage.module.css';
import { firstWords } from '../usage/words';
import { type T, say } from './Bits';
import { type ArtKind, MachineArt } from './have/MachineArt';

type W = ReturnType<typeof useStrings<typeof words>>;
const col = createColumnHelper<UsageRow>();
const ART: Readonly<Record<NonNullable<UsageRow['tier']>, ArtKind>> = { free: 'free', plus: 'plus', pro: 'pro', bare_metal: 'bare' };
const TEN = Array.from({ length: 10 }, (_, i) => i);

/** Up to this many servers are seen at a glance; more need the bar's count and sorting. */
const FEW = 6;

/** One reading: its percent, ten blocks, and from 80 % on the time it drops back. The others say it on a press or hover. */
function Lane({ t, w, l }: { t: T; w: W; l: LaneReading | undefined }) {
  if (!l) return <span className={s.off}>—</span>;
  const said = say(t, laneWords(l)), name = t(`aiu.lane.${l.lane}`);
  if (l.off) return <span className={s.off}>{w('notHere')}</span>;
  if (l.pct === null) return <span className={s.off}>{said}</span>;
  const level = laneLevel(l.pct), back = level !== 'low' ? backAt(l.resets) : null;
  return (
    <span className={s.lane}>
      <span className={s.pct}>
        <InfoTip text={said} subject={name}>{t('aiu.pct', { pct: l.pct })}</InfoTip>
      </span>
      <span className={s.blocks} role="meter" aria-label={name} aria-valuemin={0} aria-valuemax={100} aria-valuenow={l.pct} aria-valuetext={said}>
        {TEN.map((i) => <i key={i} data-on={l.pct! > i * 10 ? '' : undefined} />)}
      </span>
      {back && <span>{w('until', { time: back })}</span>}
    </span>
  );
}

function First({ w, rows, more }: { w: W; rows: readonly UsageRow[]; more: (r: UsageRow, first: boolean) => ReactNode }) {
  const { sentence, then, row, own } = firstWords(w, rows);
  const models = usePlace('ai');
  const act = row && more(row, true);
  // A used-up allowance is not only a reason to buy: a plan one already pays for carries on at no cost here.
  const free = own && models && <Button variant="secondary" onPress={models.open}>{w('own')}</Button>;
  return (
    <div className={s.top}>
      <div className={s.words}>
        <p className={s.sentence}>
          {sentence}
          {then && <span className={s.then}>{then}</span>}
        </p>
        {(act || free) && <div className={s.acts}>{act}{free}</div>}
      </div>
      {row?.tier && <span className={s.art}><MachineArt kind={ART[row.tier]} /></span>}
    </div>
  );
}

export function UsageSection({ t, banned }: { t: T; banned: boolean }) {
  const w = useStrings(words);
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
  const again = () => void usage.refetch();

  // `first`: the one yellow button beside the sentence; the rows' own are quiet.
  const more = (r: UsageRow, first = false) => {
    const look = first ? ({ variant: 'primary' } as const) : ({ size: 'sm' } as const);
    if (r.sub && r.upPlan) {
      return (
        <Button
          {...look}
          isDisabled={banned}
          disabledReason={t('mkt.suspended')}
          // upPlan is a version id: an exact link opens that version or says it is gone, never another entry whose family
          // id happens to match (as the Plans columns' links).
          onPress={() => go(links.checkout('upgrade', { sub: r.sub, plan: r.upPlan, exact: true, family: r.suggest, view: 'plans' }))}
          aria-label={t('up.buttonNamed', { server: r.name })}
        >
          {t('up.button')}
        </Button>
      );
    }
    if (r.suggest) {
      const fam = r.suggest;
      return <Button {...look} onPress={() => go(links.plansFor(fam))}>{t('aiu.more')}</Button>;
    }
    if (r.bareNext && market) {
      // The name also says what for (label in name: the drawn words open it).
      return <Button {...look} onPress={market.open} aria-label={t('aiu.bareNamed')}>{t('aiu.bare')}</Button>;
    }
    return null;
  };

  const body = useRef<HTMLDivElement>(null);
  const cards = useContainerNarrow(960, body);
  // What it runs on, once: the plan's title, else the tier's word (a free or bare-metal server), else "included".
  const planOf = (r: UsageRow) => r.plan ?? (r.tier ? t(`aiu.tier.${r.tier}`) : r.mult ? t('ai.included') : null);
  const lane = (r: UsageRow, id: (typeof LANES)[number]) => <Lane t={t} w={w} l={r.lanes.find((x) => x.lane === id)} />;
  const unread = (
    <Stack gap={3} align="start">
      <RowNote>{t('aiu.unavailable')}</RowNote>
      <Button size="sm" icon="reload" chip={false} busy={usage.isFetching} onPress={again}>{t('action.tryAgain')}</Button>
    </Stack>
  );
  const who = (r: UsageRow) => (
    <span className={s.who}>
      <span className={s.machine}>{r.tier ? <MachineArt kind={ART[r.tier]} /> : <PixelSign name="server" />}{r.lanes.some((l) => !l.off && l.pct !== null && laneLevel(l.pct) === 'full') && <i className={s.mark} aria-hidden="true">!</i>}</span>
      <span className={s.server}>
        <strong dir="auto"><ServerHover server={r.id}>{r.name}</ServerHover></strong>
        {planOf(r) && <bdi className={s.plan}>{planOf(r)}</bdi>}
      </span>
    </span>
  );
  const readings = (r: UsageRow) => (r.ok ? (
    <ul className={s.list}>
      {LANES.map((id) => <li key={id}><span>{t(`aiu.lane.${id}`)}</span>{lane(r, id)}</li>)}
    </ul>
  ) : unread);
  const columns = [
    col.accessor('name', {
      id: 'server',
      header: t('col.server'),
      meta: { pinned: true, list: 'primary', label: t('col.server'), minWidth: 180, wraps: true },
      cell: ({ row: { original: r } }) => who(r),
    }),
    // A narrow page keeps all five readings together under the server's name.
    col.display({
      id: 'lanes',
      header: t('aiu.title'),
      meta: { table: false, list: 'meta', listWraps: true, label: t('aiu.title') },
      cell: ({ row: { original: r } }) => readings(r),
    }),
    ...LANES.map((id) => col.display({
      id,
      header: t(`aiu.lane.${id}`),
      meta: { card: false, pinned: true, minWidth: 112, grow: 1, wraps: true, headerWraps: true },
      cell: ({ row: { original: r } }) => (r.ok ? lane(r, id) : <span className={s.off}>—</span>),
    })),
    col.display({
      id: 'action',
      header: t('col.action'),
      meta: { label: t('col.action'), list: false, card: 'foot', pinned: true, minWidth: 152, wraps: true },
      cell: ({ row: { original: r } }) => (!cards && !r.ok ? unread : more(r)),
    }),
  ];
  // Its own view under the 'ai' URL prefix: the servers above own the page's ?q and ?sort. No search box.
  const rowsView = useDataView<UsageRow>({ rows: view?.servers, columns, getRowId: (r) => r.id, search: false, param: 'ai' });
  const shown = view?.servers.length ?? 0;
  const many = shown > FEW;
  const time = view ? asOf(readAt(view.servers)) : null;

  // This sign-in cannot read usage: its details, and no retry that could not help.
  if (usage.isError && usage.error?.kind === 'forbidden') return <div id="usage"><Band error={usage.error}>{t(usageError(usage.error.kind))}</Band></div>;
  return (
    <div data-section="usage" className={s.page}>
      <Area id="usage" title={t('aiu.title')} className={s.first}>
        {/* Always there and as wide as the list below, so the list knows its form before it is drawn. */}
        <div ref={body} />
        {usage.isPending ? <Skeleton variant="text" rows={3} />
          : usage.isError || !view ? <ErrorState size="sm" title={t(usageError(usage.error?.kind))} error={usage.error} onRetry={again} />
              : shown === 0 ? (
                <EmptyScene
                  scene="ai"
                  title={w('empty')}
                  why={w('emptyWhy')}
                  action={
                    <>
                      <Button variant="primary" onPress={() => go(links.plans)}>{t('aiu.more')}</Button>
                      <Button variant="secondary" icon="reload" busy={usage.isFetching} onPress={again}>{t('servers.refreshUsage')}</Button>
                    </>
                  }
                />
              ) : <First w={w} rows={view.servers} more={more} />}
      </Area>
      {!usage.isError && view && shown > 0 && (
        <Area
          sign="ai"
          title={w('servers')}
          action={many ? undefined : <IconButton icon="reload" label={t('aiu.refresh')} busy={usage.isFetching} onPress={again} />}
          foot={
            <span className={s.about}>
              <span>{t('aiu.shared')} <FaqLink item={pageFaq(t, status?.policy === 'legacy').byId.aiAllowance}>{t('aiu.allowanceMore')}</FaqLink></span>
              {time && <span>{w('readAt', { time })}</span>}
            </span>
          }
        >
          <div data-usage={cards ? 'cards' : 'table'}>
            {/* A few servers on a narrow page stand in the area itself, a line between them: no card in a box. */}
            {cards && !many ? (
              <ul className={s.few} aria-label={t('aiu.title')}>
                {(view?.servers ?? []).map((r) => <li key={r.id}>{who(r)}{readings(r)}{r.ok && more(r)}</li>)}
              </ul>
            ) : <DataTable<UsageRow>
              label={t('aiu.title')}
              view={rowsView}
              getRowId={(r) => r.id}
              onRowAction={false}
              fill={false}
              presentation={cards ? 'cards' : 'table'}
              bare={!many}
              onRefresh={again}
              columns={columns}
              countLabel={(n) => t('subs.count', { count: n })}
            />}
            {view.truncated && <p role="status" /* reason: one line that the read was cut, not a state */>{t('aiu.truncated')}</p>}
          </div>
        </Area>
      )}
    </div>
  );
}
