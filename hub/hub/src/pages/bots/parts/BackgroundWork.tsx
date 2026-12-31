// BackgroundWork: what opens the Bot's tasks from the conversation's one line (ActivityTab), right after its words. The line
// says what works; this adds only what the words leave out ("2 tasks", "1 task needs approval": the host's `label`), or, when
// they say it all, nothing but its mark.
//
// Contract, in plain words:
//   - What it counts: the Bot's open tasks as the Tasks tab reads them (BotPane's one delegates read, every 10 s, paused while
//     the browser tab is hidden; nothing more is read here, opening the panel included). Working and waiting tasks only, each
//     once whatever it asks. While that list is unread, the Bot's own count (the view's working_delegates) says "N active
//     tasks"; with neither, or nothing at work, nothing is drawn (never a zero).
//   - It is a frameless button of the line, named by the whole count ("1 task needs approval · 1 working. Show open tasks"); a
//     waiting task gives its label the warning mark. Hover or keyboard focus shows the tasks at work in its tooltip (title and
//     step, one line each, at most three, then how many more); a press (click, Enter, Space, a tap) opens the panel.
//   - The panel (kit Popover; the full sheet on a phone) lists the open tasks (OpenTasks): waiting on an approval first, then other
//     waiting, failed, working, stopping, idle. A row opens the task (its live view on the Tasks tab, where a request is decided
//     in the task's own conversation: the panel itself decides nothing); Open in AI goes to the task's chat on the AI page; Stop
//     asks first, in the task. Past three tasks, View all tasks opens the Tasks tab. While only the count is known the panel says
//     the details are loading (or could not be read) and always offers View all tasks.
//   - An open panel stays until the person closes it: a task that ends while it is open keeps its row, as finished, at the end.
//   - One polite, atomic status region says its label when it changes (a second task, a request arriving), and once that nothing
//     is at work when that ends and the line says nothing in its place; never what the line's own words say (they have their
//     region), a minute tick or a poll that changed nothing. The first list read is where it starts from, so opening a page with
//     tasks at work says nothing.
import { Button, formatNumber, LinkButton, Notice, Popover, PopoverBody, PopoverFooter, Row, SR_ONLY, Tooltip, useStrings } from '@kit';
import { useCallback, useEffect, useRef, useState, type ReactElement } from 'react';
import type { Delegate } from '../data';
import { OpenTasks } from './OpenTasks';
import { backgroundWordsOf, panelOrderOf, stateWordOf, taskLineOf } from '../task.logic';
import strings from '../strings.en.json';
import { backgroundWords, STATE_KEY, taskFailed, taskLineWords, taskTitle } from './taskWords';

export interface BackgroundWorkProps {
  /** What the line's words leave out of the tasks at work; '' when they say it all. */
  label: string;
  /** The label leaves out what waits on the person (their question stands above it): no warning mark. */
  calm?: boolean;
  /** The line says something (default). While it does not, nothing is drawn here either, and the end of the work is heard here. */
  lineSays?: boolean;
  /** The Bot's open tasks as last read (BotPane's delegates read); undefined until that read first answered. */
  tasks: readonly Delegate[] | undefined;
  /** The Bot's own count of tasks at work (the view's working_delegates); read only while `tasks` is unread. */
  busyCount?: number | undefined;
  /** The last refresh of the list failed: the tasks shown are the last ones read. */
  stale?: boolean;
  /** When the list was last read (epoch ms): while it is `stale` the elapsed times stop there, as on the Tasks tab. */
  readAt?: number;
  /** The list was never read and its read failed: only the count is known, and the details could not be read. */
  unreadFailed?: boolean;
  /** A task's address: its live view on the Tasks tab. */
  taskHref: (sessionId: string) => string;
  /** Opens the task here (a plain press on its title): one history entry, which closing the task steps back over. */
  onOpenTask?: (sessionId: string) => void;
  /** Stops a task (asks first, in the task itself). Not given while nothing can be stopped. */
  onStopTask?: ((sessionId: string) => void) | undefined;
  /** The task's conversation on the AI page; '' for none. */
  aiHref: (sessionId: string) => string;
  /** The Bot's Tasks tab. */
  tasksHref: string;
}

/** Past this many tasks the panel also offers the whole Tasks tab, and the tooltip says how many more. */
const SHOWN = 3;
/** So many stand in the panel, those that wait first, then those at work; the others are on the Tasks tab. */
const LISTED = 8;

// Returns an element or nothing: the terminal sibling draws nothing when no task is at work (BackgroundWork.term.tsx).
export function BackgroundWork({ label, calm = false, lineSays = true, tasks, busyCount, stale = false, readAt, unreadFailed = false, taskHref, onOpenTask, onStopTask, aiHref, tasksHref }: BackgroundWorkProps): ReactElement | null {
  const t = useStrings(strings);
  const [open, setOpen] = useState(false);
  const words = backgroundWordsOf(tasks, busyCount);
  const summary = words ? backgroundWords(words, t) : '';
  const said = useSaid(words ? label : null, lineSays ? '' : t('bg.none'), tasks !== undefined);
  // Nothing at work, or a line without words: nothing to open. A panel that is open stays, and says so.
  const idle = words === null || !lineSays;
  useEffect(() => setOpen(false), [tasksHref]); // another Bot
  // What waits on the person first, then what failed (it needs a look too, and is never behind View all tasks), then the rest.
  const placeOf = (d: Delegate): number => (d.state === 'waiting' ? 0 : taskFailed(d) ? 1 : 2);
  const rows = tasks ? panelOrderOf(tasks).sort((a, b) => placeOf(a) - placeOf(b)) : [];
  const atWork = rows.filter((d) => d.state === 'waiting' || d.state === 'working');
  // No time in the tooltip: the line beside it says one, and the panel each task's.
  const lineOf = (d: Delegate): string => taskLineWords(taskLineOf(d), t, Number.NaN) || t(STATE_KEY[stateWordOf(d)]);
  // The tasks this open panel has listed: one that left the open list since is finished, and keeps a row until the panel closes.
  const [seen, setSeen] = useState<readonly Delegate[]>([]);
  useEffect(() => {
    setSeen((was) => {
      if (!open || !tasks) return open ? was : [];
      const listed = panelOrderOf(tasks);
      return [...listed, ...was.filter((d) => !listed.some((x) => x.sessionId === d.sessionId))];
    });
  }, [open, tasks]);
  const ended = seen.filter((d) => !rows.some((x) => x.sessionId === d.sessionId)).map(({ now: _step, ...d }): Delegate => ({ ...d, state: 'closed', waitingOn: null, asks: [] }));
  const leave = (go: ((sessionId: string) => void) | undefined) => go && ((sessionId: string) => { setOpen(false); go(sessionId); });
  // The panel stands over the line, from its start: not on the arrow, where its lower edge touched Stop.
  const line = useRef<Element | null>(null);
  const findLine = useCallback((el: HTMLElement | null) => { line.current = el?.closest('[data-activity-line]') ?? el?.parentElement ?? null; }, []);
  const warn = words?.kind === 'tasks' && words.bg.waiting > 0;
  // The tooltip: when the last refresh failed, that first (its heading line; the summary moves under it), else the summary;
  // then up to three tasks at work (title, then what it does or waits on), then how many more.
  const tip = [
    ...(stale ? [summary] : []),
    ...atWork.slice(0, SHOWN).map((d) => `${taskTitle(d, t)} · ${lineOf(d)}`),
    ...(atWork.length > SHOWN ? [t('bg.tipMore', { count: atWork.length - SHOWN })] : []),
  ];
  const unread = tasks === undefined;
  return (
    <Row gap={0}>
      {(!idle || open) && (
        <Tooltip content={stale ? t('bg.stale') : summary} lines={tip}>
          <Popover
            label={t('work.title')}
            title={t('work.title')}
            {...(rows.length > 0 ? { count: formatNumber(rows.length) } : {})}
            width="picker"
            placement="top start"
            anchor={line}
            phone="sheet"
            isOpen={open}
            onOpenChange={setOpen}
            trigger={
              // One button whatever its label, so the keyboard on it stays as tasks come and go. On a narrow line its label is
              // cut, never its name.
              <Button size="sm" variant="ghost" shrink literal iconEnd="chevron-down" {...(warn && label && !calm ? { icon: 'warn' as const } : {})} aria-label={summary ? t('bg.trigger', { summary }) : t('work.title')} data-bg-work="" data-bare-words="">
                {label || undefined}
              </Button>
            }
          >
            <PopoverBody label={t('work.title')}>
              {/* Also here, not only in the tooltip: a phone has no hover. */}
              {stale && <Notice level="warn" inline>{t('bg.stale')}</Notice>}
              {unread ? (
                <Notice level={unreadFailed ? 'warn' : 'calm'} inline>{unreadFailed ? t('bg.unreadFailed') : t('bg.unread')}</Notice>
              ) : rows.length + ended.length === 0 ? (
                <Notice level="calm" inline>{t('bg.none')}</Notice>
              ) : (
                <OpenTasks tasks={[...rows.slice(0, LISTED), ...ended]} stoodAt={stale ? readAt : undefined} taskHref={taskHref} onOpenTask={leave(onOpenTask)} aiHref={aiHref} onStopTask={leave(onStopTask)} />
              )}
            </PopoverBody>
            {(unread || rows.length > SHOWN) && (
              <PopoverFooter>
                <LinkButton size="sm" href={tasksHref}>{t('bg.viewAll')}</LinkButton>
              </PopoverFooter>
            )}
          </Popover>
        </Tooltip>
      )}
      {/* Kept in place in both states (never remounted, so a screen reader hears its changes); out of the flow, so the line
          keeps no room for it. */}
      <div ref={findLine} role="status" aria-atomic="true" className={SR_ONLY} data-bg-said="">{said}</div>{/* reason: spoken only, the label's changes as they happen; the kit has no sr-only announcer */}
    </Row>
  );
}

/** The words a polite status region says: the label whenever it changes (null: nothing at work), and `none` once after the work
 *  ended. It starts from the first list read (`ready`): the count's words before it, and that first read itself, say nothing (a
 *  page that opens with tasks at work does not announce them: the line is there to read). */
function useSaid(label: string | null, none: string, ready: boolean): string {
  const last = useRef<string | null | undefined>(undefined);
  const [said, setSaid] = useState('');
  useEffect(() => {
    if (!ready || label === last.current) return;
    if (last.current !== undefined) setSaid(label ?? none);
    last.current = label;
  }, [label, none, ready]);
  return said;
}
