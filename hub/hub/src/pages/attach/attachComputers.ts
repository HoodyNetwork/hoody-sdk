// The computers and first places of the two windows that choose something on a computer: From a computer… (AttachComputerDialog) and
// Mention a file… (MentionDialog). The kit FileChooser on the Files reads, over every computer of the shown realm, the chat's own first
// and opened at the chat's folder. A host (a Bot's chat) says which computers it can use: the others stay in the list, greyed, with why.
import { useCallback, useMemo, useRef } from 'react';
import type { Target } from '@core';
import { useStrings, type ChooserPlaceLink } from '@kit';
import { chooserDir, useFileChooserHost, type FilesComputer } from '../files/links';
import strings from './Attach.strings.en.json';

/** The chat's computer and folder while it is the computer shown: the windows open there. */
export type AttachPlace = { target: Target; cwd: string } | null;

/** What a host with rules of its own says of computers and places. */
export interface ComputerRules {
  /** The host's own folder on the chat's computer, as the first place ("This Bot's folder"). */
  folder: string;
  /** Why the host cannot use this computer, in one line; null when it can. It stays in the list, greyed, with that line. undefined: a
   *  computer that was chosen and is in the list no more. */
  reach: (computer: FilesComputer | undefined) => string | null;
}

/** The chat's folder as the chooser's first folder: under the top folder, ending in "/". */
export const startPath = chooserDir;

/** The chat's computer as the Files reads take it, before the list of computers answers (its rules not known). */
const filesComputerOf = (target: Target): FilesComputer =>
  ({ id: target.container.id, name: target.container.id.slice(-4), project_id: target.project.id, server_name: target.container.server_name ?? '', status: '', rules: 'unknown' });

/** Where the windows open first. A chat whose folder is not known (yet) has no start; one that works in the top folder starts there. */
export const startOf = (cwd: string): string | undefined => (cwd ? chooserDir(cwd) : undefined);

/** What both windows give the chooser, by its props' names, and the computer behind a row's id (`computerOf`). */
export function useAttachComputers(at: AttachPlace, rules: ComputerRules | undefined) {
  const t = useStrings(strings);
  const own = at?.target.container.id;
  const ownTarget = at?.target;
  const extra = useMemo(() => (ownTarget ? filesComputerOf(ownTarget) : undefined), [ownTarget?.container.id, ownTarget?.project.id, ownTarget?.container.server_name]); // eslint-disable-line react-hooks/exhaustive-deps -- the ids name the computer
  const host = useFileChooserHost(extra);

  const cwd = at?.cwd ?? '';
  const folder = rules?.folder;
  const places = useCallback((computer: string | null): readonly ChooserPlaceLink[] => [
    ...(own !== undefined && computer === own && cwd ? [{ id: 'chat', label: folder ?? t('conv.add.computer.chatFolder'), dir: chooserDir(cwd), icon: 'ai' as const }] : []),
    ...host.places,
  ], [own, cwd, folder, host.places, t]);

  // The chat's own computer first; one the host cannot use stays in the list and says why (a computer that is off says that).
  const { computers: listed, computerOf } = host;
  const reach = rules?.reach;
  const computers = useMemo(() => {
    if (!reach || listed === null) return listed;
    const rows = listed.map((c) => {
      const known = computerOf(c.id);
      const why = c.disabledReason || !known ? null : reach(known);
      return why ? { ...c, disabledReason: why } : c;
    });
    return [...rows.filter((c) => c.id === own), ...rows.filter((c) => c.id !== own)];
  }, [listed, computerOf, reach, own]);

  // The list and the rules as they are now: a choice made earlier is asked again as it is taken (the computer was stopped, or the host may
  // not use it any more).
  const now = useRef({ computers, reach });
  now.current = { computers, reach };
  const refusedNow = useCallback((id: string): string | null => {
    const row = now.current.computers?.find((c) => c.id === id);
    return row ? row.disabledReason ?? null : now.current.reach?.(undefined) ?? null;
  }, []);

  return {
    computerOf, refusedNow, current: own, reads: host.reads, computers, computersStatus: host.computersStatus, places,
    start: startOf(cwd), elsewhere: 'home/', recents: rules ? 'bot-attach' : 'ai-attach',
  };
}
