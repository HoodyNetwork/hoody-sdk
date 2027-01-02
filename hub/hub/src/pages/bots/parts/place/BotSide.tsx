// Beside the conversation: the Bot's tasks, what it shared and where people write to it, and the computer it lives on. Everything
// here was read by the open Bot already; nothing is asked for this column. Its own question is not here: that stands in the chat.
import { cx, Link, When, useNow, useStrings, type PixelSignName } from '@kit';
import { Area, Rows, ThingRow, type ThingState } from '@kit/look';
import { ComputerSide } from '@kit/thing';
import type { ReactNode } from 'react';
import { useInMenu } from '../../../ai/menu/shown';
import type { BotView, Computer, Delegate } from '../../data';
import { botLinks } from '../../links';
import type { FilesHere } from '../../made.data';
import strings from '../../strings.en.json';
import { panelOrderOf, stateWordOf, taskLineOf } from '../../task.logic';
import { fileTitle, wayOf } from '../FileRow';
import fileStrings from '../Files.strings.en.json';
import { STATE_KEY, taskLineWords, taskTitle } from '../taskWords';
import { UpdateSide, type Update } from './UpdateSide';
import s from './desk.module.css';

const TASKS = 3;
const FILES = 3;
const TONE: Record<string, ThingState['tone']> = { waiting: 'wait', working: 'on' };
const FILE_SIGN: Record<string, PixelSignName> = { site: 'web', app: 'program' };

interface Props {
  bot: BotView;
  computer: Computer | undefined;
  /** Every computer: a shared file may lie on another one. */
  computers: readonly Computer[];
  tasks: readonly Delegate[] | undefined;
  /** The last read of the tasks failed, or the Hub is offline. */
  stale: boolean;
  failed: boolean;
  files: FilesHere;
  onTask: (sessionId: string) => void;
  /** The place shown: what it lists is not said a second time beside it. */
  shown: string;
  /** The ways to write to it (Reach), each a row that opens what it names. */
  reach: ReactNode;
  /** The update its computer waits for: the first thing here. */
  update: Update | null;
}

export function BotSide({ update, bot, computer, computers, tasks, stale, failed, files, onTask, shown, reach }: Props) {
  const t = useStrings(strings);
  const f = useStrings(fileStrings);
  const open = panelOrderOf(tasks ?? []);
  const now = useNow(!stale && open.some((x) => x.state === 'working'), 60_000);
  // The menu shows this Bot's places and its agents: here only what does not stand there, so of its work what waits.
  const inMenu = useInMenu(bot.key);
  const made = inMenu || shown === 'files' ? [] : files.files?.made ?? [];
  const listed = shown === 'work' ? [] : inMenu ? open.filter((x) => x.state === 'waiting') : open;
  // On Tasks nothing of the Bot's work is said again here: the area is about where people write to it.
  const reachOnly = (shown === 'work' || (inMenu && listed.length === 0)) && made.length === 0;
  const nothing = reachOnly && (shown === 'apps' || shown === 'link');
  // A press opens it as its row in Files does: at its place, or the Bot's copy of a picture shown large. Everything else leads to its row.
  const fileHref = (x: (typeof made)[number]) => {
    const way = wayOf(x, computers, computer);
    return way?.k === 'files' ? way.href : `${botLinks.tab(bot.key, 'files')}${way?.k === 'view' ? `&win=${encodeURIComponent(`bot-picture-made:${x.id}`)}` : ''}`;
  };
  const allTasks = <Link variant="nav" href={botLinks.tab(bot.key, 'work')} iconEnd="chevron-right">{t('place.allTasks')}</Link>;
  // Beside the menu only where more of them wait than stand here.
  const action = inMenu ? (listed.length > TASKS ? allTasks : undefined)
    : reachOnly ? <Link variant="nav" href={botLinks.tab(bot.key, 'apps')} iconEnd="chevron-right">{t('tab.apps')}</Link>
      : shown === 'work' ? undefined : allTasks;
  return (
    <aside className={cx(s.side, update && s.updates)} aria-label={t('place.beside')}>
      {update && <UpdateSide update={update} />}
      {!nothing && <Area
        yields title={t(reachOnly ? 'place.reach' : inMenu ? 'place.waits' : 'place.now')} sign={reachOnly ? 'plug' : 'list'} count={listed.length > 0 ? listed.length : undefined}
        action={action}
      >
        {listed.length > 0 ? (
          <Rows label={t('rail.tasks')}>
            {listed.slice(0, TASKS).map((x) => (
              <ThingRow
                key={x.sessionId} sign="terminal" name={taskTitle(x, t)} line={taskLineWords(taskLineOf(x), t, now) || undefined}
                state={{ tone: TONE[x.state] ?? 'off', label: t(STATE_KEY[stateWordOf(x)]) }}
                onPress={() => onTask(x.sessionId)}
              />
            ))}
          </Rows>
        ) : !reachOnly && shown !== 'work' && <p className={s.quiet}>{!tasks ? t(failed ? 'bg.unreadFailed' : 'bg.unread') : t('place.quiet')}</p>}
        {stale && listed.length > 0 && <p className={s.quiet}>{t('bg.stale')}</p>}
        {made.length > 0 && (
          <div className={s.group}>
            <div className={s.groupHead}>
              <h3>{f('made.shared', { bot: bot.name })}</h3>
              <Link variant="nav" href={botLinks.tab(bot.key, 'files')} iconEnd="chevron-right">{t('place.allFiles')}</Link>
            </div>
            <Rows label={f('tab')}>
              {made.slice(0, FILES).map((x) => (
                <ThingRow
                  key={x.id} sign={FILE_SIGN[x.kind] ?? 'list'} name={fileTitle(x)} end={<span className={s.when}><When at={x.at} /></span>}
                  href={fileHref(x)}
                />
              ))}
            </Rows>
          </div>
        )}
        {shown !== 'apps' && shown !== 'link' && (
          <div className={reachOnly ? undefined : s.group}>
            {!reachOnly && (
              <div className={s.groupHead}>
                <h3>{t('place.reach')}</h3>
                {!inMenu && <Link variant="nav" href={botLinks.tab(bot.key, 'apps')} iconEnd="chevron-right">{t('tab.apps')}</Link>}
              </div>
            )}
            {reach}
          </div>
        )}
      </Area>}
      {/* Alone in the column it is the part that gives way when the window is low */}
      {computer && <Area yields={nothing} title={t('place.lives')} sign="home"><ComputerSide id={computer.id} name={computer.name} color={computer.color} state={computer.state} /></Area>}
    </aside>
  );
}

export type HomeComputer = Pick<Computer, 'id' | 'name' | 'color' | 'state' | 'flag' | 'city' | 'server'>;
