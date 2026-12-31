// "Start it to ...": the words of a place that needs a computer which is off, with its Start behind them. The start is the kit's one
// (useRestartComputer): it goes on while the page changes, and every place about this computer shows how far it is. What that does
// not start (paused, a computer the shell's list does not hold, no right to an address) goes to the Computers page, where it can be.
import type { ReactNode } from 'react';
import { targetOfRow } from '@core';
import { useShellData } from '../../shell/context';
import { followPageLink, usePageLink } from '../../shell/pageLinks';
import { TextButton } from '../controls/Link';
import groupStrings from '../data/GroupNotes.strings.en.json';
import { useGo } from '../nav';
import { useStrings } from '../strings';
import hintStrings from '../widgets/AgentHint.strings.en.json';
import { useRestartComputer } from './RestartComputer';

export interface StartBehindProps {
  /** Not running. */
  computer: { id: string; name: string; project_id?: unknown; server_name?: unknown };
  /** The place's own words: what starting it is good for. They make way for how far the start is. */
  children: ReactNode;
  /** The computer's name in front of the words, where nothing beside the line says which one is meant. */
  named?: boolean;
  /** It runs: the place reads again. */
  onReady?: () => unknown;
}

export function StartBehind({ computer, children: own, named = false, onReady }: StartBehindProps) {
  const t = useStrings(hintStrings);
  const g = useStrings(groupStrings);
  const children = named && typeof own === 'string' ? g('groupNotes.named', { name: computer.name, note: own }) : own;
  const go = useGo();
  const computers = usePageLink('computers');
  const says = useRestartComputer({ computer: { id: computer.id, name: computer.name }, target: targetOfRow(computer), look: 'sentence', ...(onReady ? { onReady } : {}) });
  const standing = useShellData().computers.find((c) => c.id === computer.id)?.lifecycle;
  const off = standing === 'stopped';
  // A start that takes too long is still said, with its Check again, once the list calls the computer starting.
  if (says.at === 'working' || ((off || standing === 'starting') && says.at === 'ended')) return <><span role="status">{says.line}{says.action !== null && ' '}</span>{says.action}</>;
  if (off && says.action !== null) return <><span>{children} </span>{says.action}</>;
  return computers ? <><span>{children} </span><TextButton look="sentence" onPress={() => followPageLink(computers, go)}>{t('hint.pick.link')}</TextButton></> : children;
}
