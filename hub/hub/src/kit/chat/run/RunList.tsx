// The commands of a chat, the oldest first and the newest last, as in a terminal: a command that runs grows at the end, nothing that is
// being read moves. It opens at its end, with the newest (or the running) command open, and stays at the end while one is there. A command
// that comes later is one more line: the one being read stays open.
import { memo, useCallback, useDeferredValue, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Icon } from '../../icons';
import { Heading } from '../../layouts/anatomy/Heading';
import { useStrings } from '../../strings';
import { failedRun, findRuns, sameRun, type Run, type RunGroup } from './run.pure';
import { RunRow, type RunActs } from './RunRow';
import stepStrings from '../../agent/SessionView.strings.en.json';
import strings from './run.strings.en.json';
import s from './run.module.css';

/** With fewer, everything is in view: no search. */
const SEARCH_FROM = 9;

/** The nearest box around it that scrolls. */
function scroller(el: HTMLElement | null): HTMLElement | null {
  let x = el?.parentElement ?? null;
  while (x && !/auto|scroll/u.test(getComputedStyle(x).overflowY)) x = x.parentElement;
  return x;
}

/** One line of the list, drawn again only when its own command changed. */
const Line = memo(function Line({ run, open, onOpen, acts }: { run: Run; open: boolean; onOpen: (id: string, open: boolean) => void; acts: RunActs }) {
  return <RunRow run={run} open={open} onOpen={(o) => onOpen(run.id, o)} {...acts} />;
}, (a, b) => a.open === b.open && a.onOpen === b.onOpen && a.acts === b.acts && sameRun(a.run, b.run));

export function RunList({ groups, onAgain, onShow }: { groups: readonly RunGroup[] } & RunActs) {
  const t = useStrings(strings), ts = useStrings(stepStrings);
  const [words, setWords] = useState('');
  const [failed, setFailed] = useState(false);
  const all = useMemo(() => groups.flatMap((g) => g.runs), [groups]);
  const bad = all.filter(failedRun).length;
  // The one that is open at the start: the newest, or the one that runs.
  const [first] = useState(() => all.findLast((r) => r.state === 'running')?.id ?? all.at(-1)?.id);
  // What the person opened or closed.
  const [asked, setAsked] = useState<ReadonlyMap<string, boolean>>(new Map());
  // The search goes through every output: typing does not wait for it.
  const find = useDeferredValue(words);
  const shown = useMemo(() => findRuns(groups, find, failed && bad > 0), [groups, find, failed, bad]);
  // The host's acts are new with each drawing; the lines get ones that stay, and call the latest.
  const host = useRef<RunActs>({});
  useLayoutEffect(() => { host.current = { onAgain, onShow }; });
  const again = !!onAgain, show = !!onShow;
  const acts = useMemo<RunActs>(() => ({
    onAgain: again ? (command) => host.current.onAgain?.(command) : undefined,
    onShow: show ? (id) => host.current.onShow?.(id) : undefined,
  }), [again, show]);
  const box = useRef<HTMLDivElement>(null);
  const atEnd = useRef(true);
  useLayoutEffect(() => {
    const el = scroller(box.current);
    if (!el) return undefined;
    const read = () => { atEnd.current = el.scrollHeight - el.scrollTop - el.clientHeight < 24; };
    el.addEventListener('scroll', read, { passive: true });
    return () => el.removeEventListener('scroll', read);
  }, []);
  const onOpen = useCallback((id: string, open: boolean) => { atEnd.current = false; setAsked((was) => new Map(was).set(id, open)); }, []);
  const last = all.at(-1), whole = words === '' && !failed;
  useLayoutEffect(() => {
    const el = scroller(box.current);
    if (el && atEnd.current && whole) el.scrollTop = el.scrollHeight;
  }, [last?.id, last?.state, last?.output, whole]);
  return (
    <div ref={box} className={s.list}>
      {all.length >= SEARCH_FROM && (
        <div className={s.find}>
          <label><Icon name="search" size="sm" /><input type="search" value={words} placeholder={t('run.find')} aria-label={t('run.find')} onChange={(e) => setWords(e.target.value)} /></label>
          {bad > 0 && <button type="button" aria-pressed={failed} onClick={() => setFailed(!failed)}>{ts('sv.step.failed')} <b>{bad}</b></button>}
        </div>
      )}
      {shown.length === 0 && <p className={s.none}>{t('run.none')}</p>}
      {shown.map((g) => (
        <div key={g.key} role="group" className={s.group} aria-label={g.title || t('run.list')}>
          {groups.length > 1 && g.title && <div className={s.request} dir="auto" title={g.title}><Heading>{g.title}</Heading></div>}
          <ol>
            {g.runs.map((r) => <Line key={r.id} run={r} open={asked.get(r.id) ?? (r.id === first && whole)} onOpen={onOpen} acts={acts} />)}
          </ol>
        </div>
      ))}
    </div>
  );
}
