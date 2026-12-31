// Home widget "Bots": the Bots that need you first, then the busiest, in 32 px rows with a status
// pill, and Review on a Bot that waits. Empty and failing bodies are one line with one action. A row names its
// computer (and realm) when the name alone would not say which Bot it is (botDisplayName).
import { Button, EmptyState, ErrorState, ComputerReads, ShutOutOr, Skeleton, TextButton, WidgetList, WidgetRow, compactFootprint, useCardFootprint, useGo, useStrings } from '@kit';
import { useBots, useComputers } from './data';
import { botDisplayName, widgetRows } from './logic';
import { links } from './links';
import { STATUS_TONE } from './parts/Bits';
import strings from './strings.en.json';

export default function BotsWidget() {
  const t = useStrings(strings);
  const go = useGo();
  const bots = useBots();
  const computers = useComputers();
  const compact = compactFootprint(useCardFootprint());
  // Only the Bots read gates the body: a computers read still running (or one that never ends) leaves a row its computer
  // name to come, never hidden behind the skeleton (botDisplayName names an unnamed computer by its id's last four).
  if (bots.isError && !bots.data) return <ErrorState size="compact" title={t('widget.error')} error={bots.error} onRetry={() => void computers.refetch()} />;
  const all = bots.data ?? [];
  // A theme's xs footprint draws the compact form: the one Bot that needs you first (with its Review), from the same read.
  const rows = widgetRows(all, compact ? 1 : 5);
  const nameOf = (id: string) => computers.data?.find((c) => c.id === id)?.name;
  const label = (r: (typeof all)[number]) => {
    const d = botDisplayName(r, all, nameOf);
    return d.realm !== undefined ? t('widget.nameOnIn', { name: d.name, computer: d.computer, realm: d.realm }) : d.computer !== undefined ? t('widget.nameOn', { name: d.name, computer: d.computer }) : d.name;
  };
  const failures = (computers.data ?? []).filter((c) => c.listState === 'failed').map((c) => ({
    id: c.id, name: c.name, error: c.readError, at: c.readAt,
    retry: computers.retryBots(c.id) ?? computers.refetch,
  }));
  const notice = <ComputerReads failures={failures} />;
  if (!rows.length && failures.length) return <ShutOutOr failures={failures} size="sm">{notice}</ShutOutOr>;
  if (!rows.length && bots.isError) return <ComputerReads failures={[{
    id: 'inventory', inventory: true, context: t('widget.error'), error: bots.error, retry: computers.refetch,
  }]} />;
  if (bots.isPending || (!rows.length && computers.data?.some((c) => c.reading))) return <Skeleton variant="widget" />;
  if (rows.length === 0)
    return <EmptyState size="compact" icon="hoody-bots" title={t('widget.empty')} action={<TextButton onPress={() => go(links.newBot())}>{t('action.new')}</TextButton>} />;
  return (
    <>
      {notice}
      <WidgetList label={t('title')}>
        {rows.map((r) => (
          <WidgetRow
            key={r.key}
            label={label(r)}
            href={links.item(r.key)}
            tone={STATUS_TONE[r.status]}
            pill={{ tone: STATUS_TONE[r.status], text: r.status === 'queued' ? t('status.queuedN', { count: r.queued }) : t(`status.${r.status}`) }}
            action={
              r.status === 'waiting' ? (
                <Button size="sm" variant="ghost" onPress={() => go(r.ownStatus ? links.tab(r.key, 'work') : links.item(r.key))}>
                  {t('widget.review')}
                </Button>
              ) : undefined
            }
          />
        ))}
      </WidgetList>
    </>
  );
}
