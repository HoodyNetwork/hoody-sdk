// The clock of a message box that starts a chat on a computer (the box on a computer's or program's page, a new chat on the Board): what the
// person wrote in the chats of that computer. The list of chats is read when the clock opens, not before: these boxes stand on many pages.
// "Repeat" writes the message into the box and sends it from there, so it goes with what the box adds and with what is chosen beside it.
import { chatListRealm, chatPlace, useCore, type ChatListIn, type ChatSessionPage, type Target } from '@core';
import { queuedIsCommand, useStrings } from '@kit';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { SentHost } from '@kit/chat/before/SentBefore';
import { askOwnWords } from '@kit/ask';
import { chatRows } from './chats.logic';
import { source, type ChatsAt } from './data.pure';
import { useSentBefore } from './useSentBefore';
import strings from '../new/start/start.strings.en.json';

const NONE: ReadonlyMap<string, string> = new Map();
const NOWHERE: Target = { project: { id: '' }, container: { id: '' } };

export interface SentOnBox {
  /** What stands in the box now. */
  words: string;
  /** Nothing is on its way, and the box could send. */
  isFree: boolean;
  put: (raw: string, standing: string) => void;
  /** Sends what stands in the box, as its own button does. */
  send: () => void;
}

/** null: no computer or no realm yet, so no clock. */
export function useSentOn(place: { project: string; computer: string; server?: string | undefined; realm: string } | null, box: SentOnBox): SentHost | null {
  const t = useStrings(strings);
  const { gen, account } = useCore();
  const { project = '', computer = '', server, realm = '' } = place ?? {};
  const at = useMemo<ChatsAt | null>(() => (project && computer && realm ? { target: { project: { id: project }, container: { id: computer, ...(server ? { server_name: server } : {}) } }, realm } : null), [project, computer, server, realm]);
  const key = at ? `${gen}|${account ?? ''}|${computer}|${realm}` : '';
  const [opened, setOpened] = useState('');
  const on = key !== '' && opened === key;
  const list = at ? chatListRealm(chatPlace(at.target, realm), realm) : { realm, here: false };
  const read = source.useQuery<ChatSessionPage, ChatListIn>(list.here ? 'chats.sessionsHere' : 'chats.sessions', { target: at?.target ?? NOWHERE, realm: list.realm, page: 1 }, { enabled: on });
  const sessions = on ? read.data?.sessions : undefined;
  // Only rows that say themselves which Bot they belong to (every agent of today): of an older one a Bot's words would look like the person's.
  const chats = useMemo(() => sessions && chatRows({ sessions: sessions.filter((x) => x.state !== undefined), gates: [], bots: [], delegates: NONE, states: NONE, now: Date.now() }), [sessions]);
  const sent = useSentBefore(at, chats);

  // Once the box holds the message and knows what it mentions, it goes; when the box can't send it, it stays there.
  const [again, setAgain] = useState<string | null>(null);
  const now = useRef(box);
  now.current = box;
  useEffect(() => {
    if (again === null) return;
    setAgain(null);
    if (now.current.words.trim() === again) now.current.send();
  }, [again]);

  if (!at) return null;
  return {
    rows: sent.rows,
    more: sent.more || (on && read.isFetching),
    failed: !sent.rows && !!read.error,
    onRetry: () => void read.refetch(),
    onOpen: () => { if (on) void read.refetch(); setOpened(key); sent.read(); },
    whole: sent.whole,
    onNear: (row) => void sent.whole(row),
    put: box.put,
    repeat: (row) => {
      const no = box.words.trim() !== '' ? t('again.box.words') : !box.isFree ? t('again.box.wait') : row.cut || queuedIsCommand(row.text) ? t('again.unread') : '';
      if (no) return { line: '', off: no, go: () => undefined };
      const raw = row.sent ?? row.text;
      return { line: t('again.box'), facts: t('again.box.facts'), go: () => { box.put(raw, ''); setAgain(askOwnWords(raw).trim()); } };
    },
  };
}
