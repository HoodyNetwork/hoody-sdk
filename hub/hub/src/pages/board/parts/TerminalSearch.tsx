// Finding something in what a terminal printed: a window from the terminal's menu. The terminal itself is not touched.
import { Dialog, ErrorState, SearchField, Skeleton, useStrings } from '@kit';
import { useEffect, useState } from 'react';
import type { BoardComputer } from '../computers';
import { FIND_MAX, useTerminalSearch } from '../terminalSearch';
import s from './terminalSearch.module.css';
import strings from './terminalSearch.strings.en.json';

/** Lines shown, the newest first; a longer answer asks for more words instead of a longer list. */
const SHOWN = 200;

export function TerminalSearch({ computer, n, onClose }: { computer: BoardComputer | null; n: number; onClose: () => void }) {
  const t = useStrings(strings);
  return (
    <Dialog overlayId="board-terminal-search" sign="terminal" size="xl" isOpen={!!computer} onOpenChange={(open) => { if (!open) onClose(); }} title={t('title', { n })}>
      {computer ? <Search key={`${computer.id}:${n}`} computer={computer} n={n} /> : null}
    </Dialog>
  );
}

function Search({ computer, n }: { computer: BoardComputer; n: number }) {
  const t = useStrings(strings);
  const [text, setText] = useState('');
  const [words, setWords] = useState('');
  // Asked once the typing rests.
  useEffect(() => {
    const id = setTimeout(() => setWords(text.trim().slice(0, FIND_MAX)), 300);
    return () => clearTimeout(id);
  }, [text]);
  return (
    <>
      <SearchField label={t('find')} placeholder={t('find')} value={text} onChange={setText} width="full" />
      <div className={s.found} aria-live="polite">{words ? <Lines computer={computer} n={n} words={words} /> : <p className={s.quiet}>{t('hint')}</p>}</div>
    </>
  );
}

function Lines({ computer, n, words }: { computer: BoardComputer; n: number; words: string }) {
  const t = useStrings(strings);
  const q = useTerminalSearch(computer, n, words);
  if (q.isPending) return <Skeleton variant="text" rows={4} />;
  if (!q.found) return <ErrorState title={t('unread', { n })} onRetry={() => void q.refetch()} size="sm" />;
  const { lines, cut, part } = q.found;
  const less = cut ? t('cut') : lines.length > SHOWN ? t('newest', { count: SHOWN }) : part ? t('part') : null;
  if (!lines.length) return <p className={s.quiet}>{t(part ? 'part' : 'none')}</p>;
  return (
    <>
      <p className={s.quiet}>{t('lines', { count: lines.length })}{less ? ` ${less}` : ''}</p>
      <ol className={s.lines}>{lines.slice(0, SHOWN).map((x) => <li key={x.row}><Line text={x.text} words={words} /></li>)}</ol>
    </>
  );
}

/** The line as it was printed, the words in it marked. */
function Line({ text, words }: { text: string; words: string }) {
  const at = text.toLowerCase().indexOf(words.toLowerCase());
  if (at < 0) return <>{text}</>;
  return <>{text.slice(0, at)}<mark className={s.hit}>{text.slice(at, at + words.length)}</mark>{text.slice(at + words.length)}</>;
}
