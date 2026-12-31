// "@" of Home's box: which computers, and what on them, the chosen one may use. It draws nothing and tells the box; its code loads with the
// first "@" (AskBox). A Bot has limits of its own (pages/bots BotMentions), a chat has those of its realm.
import type { MentionHost } from '@kit';
import { Suspense, useEffect } from 'react';
import { BotMentions } from '../../bots/links';
import { useMentionHost } from '../../mention/links';

/** Who gets the words, as "@" needs it. */
export interface WritesTo {
  /** A Bot has limits of its own. */
  bot?: { readonly key: string; readonly allowed: readonly string[] | null };
  /** The chat's realm; 'all' while a new one has none: then its own computer alone is offered. */
  realm: string;
  /** Its computer. An empty name: the list of computers has it. */
  computer: { readonly id: string; readonly name: string; readonly project: string; readonly server: string } | null;
}

export interface AskMentionsProps {
  who: WritesTo;
  /** Names the draft of its mentions. */
  place: string;
  /** undefined: not known yet; null: "@" is not to be had now. */
  onHost: (host: MentionHost | null | undefined) => void;
}

export function AskMentions({ who, place, onHost }: AskMentionsProps) {
  const { bot, computer } = who;
  return bot && computer
    ? <Suspense fallback={null}><BotMentions botKey={bot.key} allowed={bot.allowed} computer={computer} draft={place} onHost={onHost} /></Suspense>
    : <ChatMentions who={who} place={place} onHost={onHost} />;
}

function ChatMentions({ who: { bot, realm, computer }, place, onHost }: AskMentionsProps) {
  const host = useMentionHost(bot ? null : { realm, draft: place, own: computer ? { ...computer, folder: '' } : null });
  useEffect(() => { onHost(host); }, [host, onHost]);
  useEffect(() => () => onHost(undefined), [onHost]);
  return null;
}
