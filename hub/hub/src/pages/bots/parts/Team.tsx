// Bots list view: grouped attention/running/idle rows and mobile cards with live status, computer and chat-app counts.
import { computerSel } from '@core';
import {
  Button, CHAT_SLOTS, ChatNames, ComputerLink, CountryFlag, CutFrame, Icon, Row,
  SpeedBars, Spinner, SrOnly, Stack, StatusPill, When, formatRelative, hubLocale, useStrings,
  type DataView, type IconName, type Translate,
} from '@kit';
import { useId, type ReactNode } from 'react';
import type { BotRow, Computer, Delegate } from '../data';
import { type listSummary, needsYou, plainLine, scrubSecrets } from '../logic';
import { jobShown } from '../ready/said';
import { rowActiveTasks } from '../task.logic';
import strings from '../strings.en.json';
import { STATUS_TONE } from './Bits';
import { RailLine } from './RailLine';
import { BotMark } from './BotMark';
import s from './pane.module.css';
import c from './Team.module.css';

// The list has a role and a name, no lifecycle flag. Fold only numbered helpers
// with no external reach. A new request, work or a lock always takes precedence.
export function idleHelper(r: BotRow): boolean {
  return !r.locked && r.status === 'idle' && !rowActiveTasks(r) && !r.chatsWaiting && !r.queued && !r.chatApps.length &&
    r.link === 'none' && /\bhelper\b/i.test(r.role) && /\d+$/.test(r.name);
}

export function priorityGroup(r: BotRow) {
  if (needsYou(r)) return 'requests';
  // An idle Bot whose tasks are at work is in progress too (never among the idle helpers).
  if (!r.locked && (r.status === 'working' || r.status === 'queued' || rowActiveTasks(r) > 0)) return 'active';
  return idleHelper(r) ? 'helpers' : 'others';
}

interface Filter {
  label: string;
  name: string;
  icon: IconName;
  count: number;
  id?: string;
  value?: string;
  hint?: string;
}

// The same filters as the toolbar, including the ability to combine them.
// Suspended Bots have no selectable row. The notice keeps their Resume action.
export function TeamFilters({ view, sum }: { view: DataView<BotRow>; sum: ReturnType<typeof listSummary> }) {
  const t = useStrings(strings);
  const prefix = useId();
  const filters: Filter[] = [
    { label: t('strip.bots'), name: t('strip.showAllBots'), icon: 'hoody-bots', count: sum.bots, hint: t('strip.botsOn', { count: sum.computers }) },
    { label: t('strip.needs'), name: t('strip.showNeeds'), icon: 'bell', count: sum.needs + sum.suspended, id: 'needs', value: 'yes', hint: sum.suspended ? t('group.paused', { count: sum.suspended }) : undefined },
    { label: t('strip.working'), name: t('strip.showWorking'), icon: 'play', count: sum.working, id: 'status', value: 'working' },
    { label: t('strip.inChat'), name: t('strip.showInChat'), icon: 'message', count: sum.inChat, id: 'apps', value: 'on' },
  ];
  return (
    <dl aria-label={t('strip.label')} className={s.filters}>
      {filters.map(({ label, count, name, icon, id, value, hint }) => {
        const current = id && view.filterValue(id);
        const active = id ? !!current && current.kind === 'single' && current.value === value : !view.isFiltered;
        const formatted = count.toLocaleString(hubLocale());
        const press = () => id && value ? view.setFilter(id, active ? undefined : { kind: 'single', value }) : view.clearAll();
        return (
          <div key={label}>
            <dt id={`${prefix}-${id ?? 'all'}`}><SrOnly>{name}</SrOnly></dt>
            <dd>
              <Row>
                {/* Named by the words it shows, so voice control finds it by them; what a press does is its description. */}
                <Button literal fullWidth shrink chip={false} variant="secondary" pressed={active}
                  aria-describedby={`${prefix}-${id ?? 'all'}`}
                  disabledReason={id === 'needs' && sum.suspended ? t('strip.suspended', { count: sum.suspended }) : undefined}
                  onPress={press} isDisabled={id === 'needs' && sum.suspended > 0 && !sum.needs && !active}>
                  <span className={s.filterLabel}>
                    <Icon name={active ? 'check' : icon} tone={id === 'status' ? 'ok' : undefined} />
                    <bdi className={s.number}>{formatted}</bdi>{' '}
                    <bdi>{label}</bdi>{' '}
                    {hint && <bdi className={s.filterHint}>{hint}</bdi>}
                  </span>
                </Button>
              </Row>
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

export interface ResponseAction {
  id: string;
  short: string;
  label: string;
  onAction: () => void;
}

type Props = {
  bot: BotRow;
  host?: Computer;
  menu: ReactNode;
  action?: ResponseAction;
  primary: boolean;
  now: ReactNode;
  task?: Delegate;
  notes: ReactNode;
};

/** A card's quiet line: where the Bot lives (its computer, realm and model), then how to reach it (each chat app's mark
 *  and name, its public link, or Hub only), each a part of one line (Team.module.css draws the " · " before each). A part
 *  has the page's direction, so its dot stands on the right side of it; a name inside a part has its own (<bdi>). */
function metaLine(t: Translate<typeof strings>, bot: BotRow, host: Computer | undefined, notes: ReactNode) {
  const linked = bot.link === 'active';
  return (
    <div className={c.meta}>
      {host && (
        <span className={s.reachLink}>
          <span aria-hidden="true"><CountryFlag code={host.flag} /></span>
          <ComputerLink name={host.name} handle={computerSel(host)} variant="nav" />
        </span>
      )}
      <span><SrOnly>{t('col.realm')} </SrOnly><bdi>{bot.realmName}</bdi></span>
      <span><SrOnly>{t('col.model')} </SrOnly><bdi>{bot.modelLabel}<SpeedBars spec={bot.modelSpec ?? bot.model} within /></bdi></span>
      {bot.chatApps.map((kind) => (
        <span key={kind}>
          <ChatNames text={CHAT_SLOTS[kind]} />
        </span>
      ))}
      {linked && (
        <span className={s.reachLink}>
          <Icon name={bot.linkPrivate ? 'lock' : 'link'} size="sm" />
          {bot.linkPrivate ? t('link.private') : t('reach.link')}
        </span>
      )}
      {!linked && !bot.chatApps.length && <span>{t('reach.hubOnly')}</span>}
      {notes}
    </div>
  );
}

/** The class the Bots cards' table takes: its card tracks are wider than the kit's default (Team.module.css). */
export const teamGridClass = c.grid;

/** A Bot's name in a list, a table or the rail: the text face, semibold (the list-name rule; Team.module.css). */
export const listNameClass = c.listName;

export function BotRailMeta({ host, waiting, apps, now, realm, privacy }: {
  host: Computer | undefined;
  waiting: boolean;
  apps: string;
  now: ReactNode;
  realm: string | null;
  privacy: string | null;
}) {
  return (
    <span className={c.railMeta}>
      {waiting ? (
        <span className={s.railHost}>{now}{host && <SrOnly> · {host.name}</SrOnly>}</span>
      ) : host && <span className={s.railHost}><CountryFlag code={host.flag}>{host.name}</CountryFlag></span>}
      {apps && <span className={s.railApps}><ChatNames text={apps} marksInRail /></span>}
      <span className={c.railFacts}><RailLine now={waiting ? null : now} realm={realm} privacy={privacy} /></span>
    </span>
  );
}

export function taskTitle(task: Delegate) {
  return plainLine(scrubSecrets(task.title), 80);
}

export function renderTeamCard(t: Translate<typeof strings>, { bot, host, menu, now, notes, action, primary, task }: Props) {
  const { name, status, lastActivityAt, locked } = bot;
  const job = jobShown(bot.role);
  const location = (
    <div className={s.place}>
      {host && (
        <span className={s.reachLink}>
          <span aria-hidden="true"><CountryFlag code={host.flag} /></span>
          <ComputerLink name={host.name} handle={computerSel(host)} variant="nav" />
        </span>
      )}
      <bdi><SrOnly>{t('col.realm')} </SrOnly>{bot.realmName}</bdi>
      <bdi><SrOnly>{t('col.model')} </SrOnly><span>{bot.modelLabel}<SpeedBars spec={bot.modelSpec ?? bot.model} within /></span></bdi>
    </div>
  );
  if (idleHelper(bot)) return (
    <div className={s.helperRow}>
      <bdi className={s.author}>{name}</bdi>
      {location}
      <span className={s.help}><bdi>{job}</bdi> · <bdi>{now}</bdi> · {t('reach.hubOnly')}</span>
      {menu}
    </div>
  );
  const title = task && taskTitle(task);
  const started = title && task?.startedAt;
  const at = started || lastActivityAt;
  const when = at ? formatRelative(at) : '';
  const working = !locked && status === 'working';
  const active = rowActiveTasks(bot);
  const state = locked ? t('status.locked') : status === 'queued' ? t('status.queuedRail', { count: bot.queued }) : active ? t('bg.active', { count: active }) : t(`status.${status}`);
  return (
    <div className={s.teamCard} data-team={priorityGroup(bot)}>
      <CutFrame innerClassName={s.teamBody}>
        {/* One skeleton for every card (Team.module.css): head, what it is for, one quiet line, the foot. */}
        <div className={`${s.intro} ${c.head}`}>
          <BotMark name={name} />
          <Stack gap={1}>
            <Row gap={2} wrap className={c.nameLine}>
              <span dir="auto" className={c.name}>{name}</span>
              <StatusPill tone={locked ? 'neutral' : STATUS_TONE[status]} dot={!locked} icon={locked ? 'lock' : undefined} live={working} wrap>
                {state}
              </StatusPill>
            </Row>
            {job && <bdi className={c.role} title={job}>{job}</bdi>}
          </Stack>
          {menu}
        </div>
        <div className={s.context}>
          {metaLine(t, bot, host, notes)}
        </div>
        <div className={`${s.activityLine} ${c.foot}`} data-state={locked ? 'locked' : status}>
          <div className={c.current}>
            {!working && <Icon name={locked ? 'lock' : status === 'paused' ? 'pause' : action ? 'message' : status === 'queued' ? 'inbox' : 'clock'} size="sm" />}
            {title ? (
              <>
                <Spinner label={t('activity.working')} />
                <bdi className={c.sentence} title={title}>{title}</bdi>
              </>
            ) : (
              <bdi className={c.sentence} title={typeof now === 'string' ? now : undefined}>{now}</bdi>
            )}
          </div>
          {at && !locked && status !== 'idle' && (
            <span className={c.when}>
              <When at={at} text={t(started ? 'activity.taskStarted' : 'now.idle', { when })} />
            </span>
          )}
          {action && (
            <Row className={c.act}>
              <Button literal variant={primary ? 'primary' : 'secondary'} onPress={action.onAction} aria-label={action.label}>
                {action.short}
              </Button>
            </Row>
          )}
        </div>
      </CutFrame>
    </div>
  );
}
