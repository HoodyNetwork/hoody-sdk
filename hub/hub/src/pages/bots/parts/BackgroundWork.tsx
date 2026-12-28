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
//   - The panel (kit Popover; the full sheet on a phone) lists every open task: waiting on an approval first, then other
//     waiting, working, stopping, idle. A row's title opens the task (its live view on the Tasks tab, where a request is decided
//     in the task's own conversation: the panel itself decides nothing); Open in AI goes to the task's chat on the AI page.
//     Past three tasks, View all tasks opens the Tasks tab. While only the count is known the panel says the details are
//     loading (or could not be read) and always offers View all tasks.
//   - One polite, atomic status region says its label when it changes (a second task, a request arriving), and once that nothing
//     is at work when that ends and the line says nothing in its place; never what the line's own words say (they have their
//     region), a minute tick or a poll that changed nothing. The first list read is where it starts from, so opening a page with
//     tasks at work says nothing.
import { Button, ItemList, LinkButton, Notice, Popover, PopoverBody, PopoverFooter, Row, SR_ONLY, Tooltip, useNow, useStrings, type ItemProps } from '@kit';
import { useEffect, useRef, useState, type ReactElement } from 'react';
import type { Delegate } from '../data';
import { reportLine } from './taskReport.pure';
import { backgroundWordsOf, panelOrderOf, stateWordOf, taskLineOf } from '../task.logic';
import strings from '../strings.en.json';
import { backgroundWords, STATE_KEY, taskLineWords, taskTitle } from './taskWords';

export interface BackgroundWorkProps {
  /** What the line's words leave out of the tasks at work; '' when they say it all. */
  label: string;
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
  /** The task's conversation on the AI page; '' for none. */
  aiHref: (sessionId: string) => string;
  /** The Bot's Tasks tab. */
  tasksHref: string;
}

const STATE_TONE = { working: 'info', waiting: 'warn', question: 'warn', needsYou: 'warn', idle: 'neutral', stopping: 'neutral', closed: 'neutral' } as const;
/** Past this many tasks the panel also offers the whole Tasks tab, and the tooltip says how many more. */
const SHOWN = 3;

// Returns an element or nothing: the terminal sibling draws nothing when no task is at work (BackgroundWork.term.tsx).
export function BackgroundWork({ label, lineSays = true, tasks, busyCount, stale = false, readAt, unreadFailed = false, taskHref, onOpenTask, aiHref, tasksHref }: BackgroundWorkProps): ReactElement | null {
  const t = useStrings(strings);
  const [open, setOpen] = useState(false);
  const words = backgroundWordsOf(tasks, busyCount);
  const summary = words ? backgroundWords(words, t) : '';
  const said = useSaid(words ? label : null, lineSays ? '' : t('bg.none'), tasks !== undefined);
  // Nothing at work, or a line without words: the panel closes with it (no empty panel stays open).
  const idle = words === null || !lineSays;
  useEffect(() => {
    if (idle) setOpen(false);
  }, [idle]);
  // The elapsed times move only while the panel is shown, by the minute; on an out-of-date list they stay at its last read.
  const ticking = useNow(open && !stale, 60_000);
  const now = stale && readAt ? readAt : ticking;
  const rows = tasks ? panelOrderOf(tasks) : [];
  const atWork = rows.filter((d) => d.state === 'waiting' || d.state === 'working');
  const lineOf = (d: Delegate): string => taskLineWords(taskLineOf(d), t, now) || t(STATE_KEY[stateWordOf(d)]);
  const item = (d: Delegate): ItemProps => {
    const title = taskTitle(d, t);
    const word = stateWordOf(d);
    const line = taskLineWords(taskLineOf(d), t, now);
    // A working or waiting task's last report under its line (an idle task's line is its report already).
    const report = d.lastReport && d.state !== 'idle' ? t('work.step.report', { report: reportLine(d.lastReport, 140) }) : '';
    const ai = aiHref(d.sessionId);
    return {
      id: d.sessionId,
      title,
      name: t('work.openOne', { title }),
      href: taskHref(d.sessionId),
      ...(onOpenTask ? { onOpen: () => { setOpen(false); onOpenTask(d.sessionId); } } : {}),
      status: { tone: STATE_TONE[word], label: t(STATE_KEY[word]) },
      statusBelow: true,
      ...(line && report ? { meta: [line, report] as const } : line || report ? { meta: [line || report] as const } : {}),
      ...(ai ? { actions: { inline: [{ id: `ai-${d.sessionId}`, label: t('task.view.openAI'), name: t('bg.openAIName', { title }), href: ai, icon: 'arrow-right' as const }] as const } } : {}),
    };
  };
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
      {!idle && (
        <Tooltip content={stale ? t('bg.stale') : summary} lines={tip}>
          <Popover
            label={t('work.title')}
            title={t('work.title')}
            width="lg"
            placement="top start"
            phone="sheet"
            isOpen={open}
            onOpenChange={setOpen}
            trigger={
              // One button whatever its label, so the keyboard on it stays as tasks come and go. On a narrow line its label is
              // cut, never its name.
              <Button size="sm" variant="ghost" shrink literal iconEnd="chevron-down" {...(warn && label ? { icon: 'warn' as const } : {})} aria-label={t('bg.trigger', { summary })} data-bg-work="" data-bare-words="">
                {label || undefined}
              </Button>
            }
          >
            <PopoverBody label={t('work.title')}>
              {/* Also here, not only in the tooltip: a phone has no hover. */}
              {stale && <Notice level="warn" inline>{t('bg.stale')}</Notice>}
              {unread ? (
                <Notice level={unreadFailed ? 'warn' : 'calm'} inline>{unreadFailed ? t('bg.unreadFailed') : t('bg.unread')}</Notice>
              ) : (
                <ItemList label={t('work.title')} items={rows.map(item)} />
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
      <div role="status" aria-atomic="true" className={SR_ONLY} data-bg-said="">{said}</div>{/* reason: spoken only, the label's changes as they happen; the kit has no sr-only announcer */}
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
