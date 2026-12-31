// The last sentence of the finished chats the overview draws. The overview asks for it once its lists stand: a plain read (result.ts), which
// neither opens a chat nor counts as having seen it.
import { useEffect } from 'react';
import { useResult } from './result';
import { useWork, type Work, type WorkItem } from './useWork';

export interface DoneWordsProps {
  /** The chats, each as "realm/number". */
  of: readonly string[];
  onWords: (chat: string, words: string) => void;
}

const nameOf = ({ chat }: WorkItem): string => (chat ? `${chat.realm}/${chat.sid}` : '');

export function DoneWords({ of, onWords }: DoneWordsProps) {
  const work = useWork();
  return <>{work.readers}{work.done.filter((x) => of.includes(nameOf(x))).map((x) => <One key={x.id} item={x} work={work} onWords={onWords} />)}</>;
}

function One({ item, work, onWords }: { item: WorkItem; work: Work; onWords: DoneWordsProps['onWords'] }) {
  const words = useResult(item, work) ?? '', chat = nameOf(item);
  useEffect(() => { if (words && words !== item.line) onWords(chat, words); }, [chat, words, item.line, onWords]);
  return null;
}
