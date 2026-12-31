// A new version of a computer's programs: a band under the page's head on every tab, and one row in the computer's "..." menu, which
// asks for the same restart. The band also says how a restart goes on that was pressed here, until its programs answer again.
import { routingNode, useCan, type VersionFact } from '@core';
import { NewVersionLine, StatusPill, formatTime, useRestartGoesOn, useStrings, type MenuEntry } from '@kit';
import { Lamp } from '@kit/chat/Lamp';
import { bucket } from '../../../logic';
import pageStrings from '../../../strings.en.json';
import type { Computer } from '../../../types';
import { useRestartSays } from '../../restarting';
import strings from './strings.en.json';

export type VersionNow = { fact: VersionFact | undefined; since: string | null } | undefined;

/** Whether one waits: known, and no restart on its way that brings it. "Later" puts only the band away. */
function useWaits(c: Computer, version: VersionNow): boolean {
  const goesOn = useRestartGoesOn(c.id);
  return bucket(c.status) === 'running' && !goesOn && !version?.since && !!version?.fact?.programs?.ready;
}

/** The menu's row, with the small "!": it opens the question about the restart. Not for a sign-in that can't restart it. */
export function useVersionEntry(c: Computer, version: VersionNow, onAsk: () => void): Exclude<MenuEntry, '-'> | null {
  const t = useStrings(strings);
  const may = useCan('computers.actions.restart');
  const waits = useWaits(c, version);
  return waits && may && routingNode(c) ? { id: 'version', picture: <Lamp state="needs" size={12} />, label: t('version.row'), description: t('version.row.what', { name: c.name }), onAction: onAsk } : null;
}

/** `asked`: how often the menu's row was pressed. */
export function VersionBand({ c, version, asked }: { c: Computer; version: VersionNow; asked: number }) {
  const t = useStrings(pageStrings);
  const goesOn = useRestartGoesOn(c.id);
  const says = useRestartSays(c.id);
  const waits = useWaits(c, version);
  const node = routingNode(c);
  if (!says && !waits && !goesOn) return null;
  return (
    <NewVersionLine
      band asked={asked} computer={c} fact={waits ? version?.fact : undefined} meanwhile={t(says === 'silent' ? 'ov.tryTerminal' : 'ov.opensSoon', { name: c.name })}
      {...(says === 'over' ? { ended: t('ov.noAnswer', { name: c.name }) } : {})}
      target={node && c.project_id ? { project: { id: c.project_id }, container: { id: c.id, server_name: node } } : null}
    />
  );
}

/** Settings: since when it is up to date, after a restart that this page saw. */
export function VersionSince({ c, version }: { c: Computer; version: VersionNow }) {
  const t = useStrings(pageStrings);
  const goesOn = useRestartGoesOn(c.id);
  const says = useRestartSays(c.id);
  return version?.since && !says && (!goesOn || goesOn === 'back') ? <StatusPill quiet>{t('ov.currentSince', { time: formatTime(version.since) })}</StatusPill> : null;
}
