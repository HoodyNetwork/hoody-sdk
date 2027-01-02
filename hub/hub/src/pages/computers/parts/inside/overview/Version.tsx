// A new version of a computer's programs: a band under the page's head on every tab, and one row in the computer's "..." menu, which
// asks for the same restart. The band also says how a restart goes on that was pressed here, until its programs answer again.
import { restartView, routingNode, subscribeRestart, useCan, type VersionFact } from '@core';
import { useEffect, useRef, useSyncExternalStore } from 'react';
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
  // Pressed from this band: it keeps its place until it is settled, also when the list or the version changes its word meanwhile.
  // What it was pressed for is kept with it: "Try again" must know that it was for a new version, and that none waits any more.
  const offered = useRef<VersionFact | undefined>(undefined);
  // One that was not sent has nothing to try again once none waits.
  const none = version?.fact?.programs?.ready === false;
  const open = () => { const { at } = restartView(c.id); return at === 'working' || (at === 'notSent' && !none) || at === 'refused' || at === 'slow'; };
  const unsettled = useSyncExternalStore(subscribeRestart, open, open);
  const fact = waits ? version?.fact : undefined;
  useEffect(() => { if (fact) offered.current = fact; else if (!unsettled) offered.current = undefined; }, [fact, unsettled]);
  if (!says && !waits && !goesOn && !(unsettled && offered.current)) return null;
  const who = { name: c.name }, silent = says === 'silent';
  return (
    <NewVersionLine
      band asked={asked} computer={c} fact={fact ?? (unsettled ? offered.current : undefined)}
      meanwhile={[t(silent ? 'ov.tryTerminal' : 'ov.opensSoon', who), t(silent ? 'ov.opensSoon' : 'ov.tryTerminal', who), t('ov.noAnswer', who)]}
      {...(says === 'over' ? { ended: t('ov.noAnswer', who) } : {})}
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
