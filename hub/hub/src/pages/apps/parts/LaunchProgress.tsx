import { Band, LinkButton, useNow, useStrings } from '@kit';
import type { OpenApp } from '../logic';
import strings from '../strings.en.json';
import { elapsedOf } from './arrival';

export const SLOW_MS = 15_000;

function launchPhase(phase: string | undefined) {
  switch (phase) {
    case 'resolve': return 'launcher.phase.resolve';
    case 'create': return 'launcher.phase.create';
    case 'execute': return 'launcher.phase.execute';
    default: return undefined;
  }
}

export function slowLaunchKey(row: Pick<OpenApp, 'state' | 'phase'>, hasTerminal: boolean) {
  if (row.state === 'running' || row.state === 'started') return hasTerminal ? 'launch.slow' : 'launch.slowNoTerminal';
  return row.phase === 'execute' ? 'launch.slowDownload' : 'launch.slowPreparing';
}

export function LaunchProgress({ row, status, since = row.startedAt, showLogs = true }: {
  row: Pick<OpenApp, 'name' | 'state' | 'startedAt' | 'phase' | 'urls'>;
  status: string;
  since?: number | undefined;
  showLogs?: boolean;
}) {
  const t = useStrings(strings);
  const now = useNow();
  const elapsed = elapsedOf(now, since);
  const elapsedText = `(${t(elapsed.key, elapsed.v)})`;
  const phase = row.state === 'starting' ? launchPhase(row.phase) : undefined;
  const step = phase ? t(phase, { name: row.name }) : status;
  const slow = now - since >= SLOW_MS;
  return (
    <Band size="table" live="off" actions={slow && showLogs && row.urls.terminal ? (
      <LinkButton size="sm" href={row.urls.terminal} iconEnd="external">{t('launch.output')}</LinkButton>
    ) : undefined}>
      <span role="status" /* reason: announce the launch step while the elapsed time updates silently */>{step}</span>{' '}
      <span aria-hidden="true">{elapsedText}</span>
      {slow ? <><br />{t(slowLaunchKey(row, !!row.urls.terminal))}</> : null}
    </Band>
  );
}
