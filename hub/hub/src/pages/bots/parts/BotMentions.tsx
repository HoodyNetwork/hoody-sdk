// "@" of a box that writes to a Bot from another page (Home, a computer's Overview): the same list, with the same limits, as in the Bot's own
// chat (Say). It draws nothing and tells its page what there is, so the page loads all this only once somebody writes to a Bot.
// Who gets the words can change while they stand: what was picked for another one stays a mention only where this Bot may use its computer.
import { mentionStrings, useGo, useStrings, type KeptMention, type MentionHost } from '@kit';
import { useCallback, useEffect, useMemo } from 'react';
import type { FilesComputer } from '../../files/links';
import { useMentionHost } from '../../mention/links';
import { outOfReach } from '../add/reach';
import { botReach } from '../data';
import { links } from '../links';

export interface BotMentionsProps {
  botKey: string;
  /** The computers its owner put on its list (null: every one of its realm). */
  allowed: readonly string[] | null;
  /** The computer it lives on. Without its project or server the list of computers says more of it. */
  computer: { readonly id: string; readonly name: string; readonly project: string; readonly server: string };
  /** Names the draft: its mentions are kept under it. */
  draft: string;
  /** null: "@" is not to be had now. undefined: not known yet, or this one is gone. */
  onHost: (host: MentionHost | null | undefined) => void;
}

export function BotMentions({ botKey, allowed, computer, draft, onHost }: BotMentionsProps) {
  const t = useStrings(mentionStrings);
  const go = useGo();
  const { realm } = botReach(botKey);
  const { id, name, project, server } = computer;
  const list = allowed?.join('\n') ?? null;
  const reach = useCallback((c: FilesComputer) => (outOfReach(c, { realm, allowed: list === null ? null : list.split('\n'), own: id }) === 'list'
    ? { why: t('off.list'), way: { label: t('off.list.way'), onPress: () => go(links.settings(botKey, 'guardrails')) } } : null), [realm, list, id, botKey, go, t]);
  const all = useMentionHost({ realm, reach, draft, own: { id, name: project !== '' && server !== '' ? name : '', project, server, folder: '' } });
  const host = useMemo(() => {
    if (!all) return all;
    const there = new Set(all.computers?.map((c) => c.id));
    const mayUse = (m: KeptMention) => list === null || list.split('\n').includes(m.computer.id);
    // One that came back with its words (a reload) does not say its realm: only the list of computers does.
    const unplaced = (m: KeptMention) => realm !== 'global' && m.realm === undefined && m.computer.id !== id && !there.has(m.computer.id);
    const items = [...all.known].filter(([, m]) => mayUse(m));
    if (all.missing === 'reading' && items.some(([, m]) => unplaced(m))) return undefined;
    const known = items.filter(([, m]) => !unplaced(m));
    return known.length === all.known.size ? all : { ...all, known: new Map(known) };
  }, [all, list, realm, id]);
  useEffect(() => { onHost(host); }, [host, onHost]);
  useEffect(() => () => onHost(undefined), [onHost]);
  return null;
}
