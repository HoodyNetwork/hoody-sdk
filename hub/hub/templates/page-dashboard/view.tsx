// The __ID__ page: a dashboard (layout `dashboard`). Widgets in reading order; each
// reads its own query and shows its own compact loading, empty and error state, so one failing
// read never blanks the page.
//
// The standard pieces, all from the kit:
//   DashboardPage + Widget     size s/m/l, a "View all ›" link to the page that holds everything
//   WidgetStat / WidgetList / WidgetRow / WidgetActions   the widget bodies
//   EmptyState / ErrorState size="compact"   one line plus one action inside a widget
//   Outcome                    an action's result line where the action was (done, failed)
//   OutcomeBanner kind=pending a send whose answer never came: known / Check again (only reads; left out when no
//                              answer can tell, as for this restart) / Stop tracking (the kit asks first, bound to
//                              the attempt shown)
import {
  Button,
  DashboardPage,
  EmptyState,
  ErrorState,
  Outcome,
  OutcomeBanner,
  Skeleton,
  Sparkline,
  TextButton,
  Widget,
  WidgetActions,
  WidgetList,
  WidgetRow,
  WidgetStat,
  formatDateTime,
  useStrings,
  type Tone,
} from '@kit';
import { useRef, useState } from 'react';
import { type ItemStatus, useRecent, useRestartFailed, useStats } from './data';
import { links } from './links';
import { runsToday } from './logic';
import strings from './strings.en.json';

const TONE: Record<ItemStatus, Tone> = { active: 'ok', paused: 'neutral', failed: 'danger' };

export default function __PASCAL__Page() {
  const t = useStrings(strings);
  return (
    // No header primary: a dashboard has no create flow of its own; its action lives in a widget.
    <DashboardPage header={{ title: t('title'), subtitle: t('subtitle') }}>
      <RunningWidget />
      <FailedWidget />
      <RecentWidget />
    </DashboardPage>
  );
}

function RunningWidget() {
  const t = useStrings(strings);
  const stats = useStats();
  return (
    <Widget size="s" title={t('running.title')}>
      {stats.isPending ? (
        <Skeleton variant="widget" rows={1} />
      ) : !stats.data ? (
        <ErrorState size="compact" title={t('running.error')} onRetry={() => void stats.refetch()} retrying={stats.isFetching} />
      ) : stats.data.running === 0 ? (
        <EmptyState size="compact" icon="apps" title={t('running.empty')} />
      ) : (
        <WidgetStat
          value={stats.data.running}
          caption={t('running.caption', { count: runsToday(stats.data) })}
          chart={<Sparkline points={stats.data.perHour} label={t('running.chart')} />}
        />
      )}
    </Widget>
  );
}

/** The action widget: Restart failed, then its change outcome on the same widget. */
function FailedWidget() {
  const t = useStrings(strings);
  const stats = useStats();
  const restart = useRestartFailed();
  const outcome = restart.data?.outcome ?? (restart.isError ? 'failed' : undefined);
  // Each send is an attempt, named by its own record (a new object per press, the same one while it is that attempt):
  // the kit's Stop tracking question belongs to the attempt it was opened for.
  const [sent, setSent] = useState<object | null>(null);
  const current = useRef<object | null>(null);
  current.current = sent;
  // No answer this page reads can tell whether the restart went through: a count above zero cannot tell the runs it
  // restarted from runs that failed since, and zero may be another person clearing them. So the band says that and
  // offers only the warned Stop tracking (AGENTS.md "Unknown outcome": `dismissOnly`), never a Check again that
  // could only show the same "may have gone through". Restart stays off until the person stops tracking. A real page
  // that can read the restart's own record (a job id it sent) offers Check again on that record instead.
  // The restart's outcome: a pending one as the kit's pending banner (its warned Stop tracking frees only the attempt
  // shown); done or failed as the outcome line. Shown whatever the figures do (loading, failed or read): a read of them
  // never hides an unknown restart, or the lock it holds would have no explanation and no way out.
  const tracking = outcome === 'pending' ? (
    <OutcomeBanner
      kind="pending"
      attempt={sent}
      known={t('restart.known')}
      stopLine={t('restart.stopLine')}
      // A live page frees the hold it showed with dismiss(vars, hold), never a no-argument dismiss().
      onDismiss={() => { if (current.current === sent) restart.reset(); }}
    />
  ) : (
    <Outcome outcome={outcome} wrap />
  );
  return (
    <Widget size="s" title={t('failed.title')} tone={stats.data && stats.data.failed > 0 ? 'danger' : undefined}>
      {stats.isPending ? (
        <>
          <Skeleton variant="widget" rows={1} />
          {outcome !== undefined && tracking}
        </>
      ) : !stats.data ? (
        <>
          <ErrorState size="compact" title={t('failed.error')} onRetry={() => void stats.refetch()} retrying={stats.isFetching} />
          {outcome !== undefined && tracking}
        </>
      ) : stats.data.failed === 0 && outcome === undefined ? (
        <EmptyState size="compact" icon="check" title={t('failed.empty')} />
      ) : (
        <>
          <WidgetStat value={stats.data.failed} caption={t('failed.caption')} tone="danger" />
          <WidgetActions>
            <Button size="sm" icon="reload" busy={restart.isPending} isDisabled={outcome === 'pending'} onPress={() => {
                setSent({});
                restart.mutate();
              }}>
              {t('failed.restart')}
            </Button>
          </WidgetActions>
          {tracking}
        </>
      )}
    </Widget>
  );
}

function RecentWidget() {
  const t = useStrings(strings);
  const recent = useRecent();
  return (
    <Widget size="m" title={t('recent.title')} viewAll={{ href: links.page, label: t('viewAll') }}>
      {recent.isPending ? (
        <Skeleton variant="widget" rows={4} />
      ) : !recent.data ? (
        <ErrorState size="compact" title={t('recent.error')} onRetry={() => void recent.refetch()} retrying={recent.isFetching} />
      ) : recent.data.length === 0 ? (
        <EmptyState size="compact" icon="clock" title={t('recent.empty')} action={<TextButton icon="plus">{t('recent.create')}</TextButton>} />
      ) : (
        <WidgetList label={t('recent.list')}>
          {recent.data.map((r) => (
            <WidgetRow key={r.id} label={r.name} tone={TONE[r.status]} meta={formatDateTime(r.updatedAt)} pill={{ tone: TONE[r.status], text: t(`status.${r.status}`) }} />
          ))}
        </WidgetList>
      )}
    </Widget>
  );
}
