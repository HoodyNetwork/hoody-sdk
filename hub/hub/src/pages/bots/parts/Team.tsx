// Bots list view: grouped attention/running/idle rows and mobile cards with live status, computer and chat-app counts.
import { computerSel } from '@core';
import {
  Button, CHAT_SLOTS, ChatNames, ComputerLink, CountryFlag, CutFrame, SignText, Row,
  SpeedBars, Spinner, SrOnly, Stack, StatusPill, Tabs, When, formatRelative, useStrings,
  type DataView, type Translate,
} from '@kit';
import { RealmHover } from '@kit';
import type { ReactNode } from 'react';
import type { BotRow, Computer, Delegate } from '../data';
import { type listSummary, needsYou, plainLine, scrubSecrets } from '../logic';
import { jobShown } from '../ready/said';
import { rowActiveTasks } from '../task.logic';
import strings from '../strings.en.json';
import { STATUS_TONE } from './Bits';
import { RailLine } from './RailLine';
import { ReportMark } from './ReportMark';
import { BotMark } from './BotMark';
import s from './pane.module.css';
import c from './Team.module.css';

// The list has a role and a name, no lifecycle flag. Fold only numbered helpers
// with no external reach. A new request, work or a lock always takes precedence.
export function idleHelper(r: BotRow): boolean {
  return !r.locked && !r.report && !r.wrote && r.status === 'idle' && !rowActiveTasks(r) && !r.chatsWaiting && !r.queued && !r.chatApps.length &&
    r.link === 'none' && /\bhelper\b/i.test(r.role) && /\d+$/.test(r.name);
}

export function priorityGroup(r: BotRow) {
  if (needsYou(r)) return 'requests';
  // An idle Bot whose tasks are at work is in progress too (never among the idle helpers).
  if (!r.locked && (r.status === 'working' || r.status === 'queued' || rowActiveTasks(r) > 0)) return 'active';
  return idleHelper(r) ? 'helpers' : 'others';
}

/** What each tab but the first shows: one value of one of the list's filters. */
const TAB_FILTERS = { needs: 'yes', status: 'working', apps: 'on' } as const;
type TeamTab = 'all' | keyof typeof TAB_FILTERS;

// The page's tabs, each one of the toolbar's filters; the other filters stay as they are, only "Bots" clears them all.
// Bots paused after a sign-in change have no row of their own: the tab that counts them says so, and what it opens shows them with
// their Resume (view.tsx PausedList). It is never off: a tab that is off could not say why.
export function TeamTabs({ view, sum }: { view: DataView<BotRow>; sum: ReturnType<typeof listSummary> }) {
  const t = useStrings(strings);
  const ids = Object.keys(TAB_FILTERS) as (keyof typeof TAB_FILTERS)[];
  const open: TeamTab = ids.find((id) => { const now = view.filterValue(id); return now?.kind === 'single' && now.value === TAB_FILTERS[id]; }) ?? 'all';
  const show = (id: TeamTab) => {
    if (id === 'all') { view.clearAll(); return; }
    if (open !== 'all') view.setFilter(open, undefined);
    view.setFilter(id, { kind: 'single', value: TAB_FILTERS[id] });
  };
  return (
    <Tabs<TeamTab>
      label={t('strip.label')}
      shown={4}
      value={open}
      onChange={show}
      items={[
        { id: 'all', label: t('strip.bots'), badge: sum.bots },
        { id: 'needs', label: t('strip.needs'), badge: sum.needs + sum.suspended, ...(sum.needs + sum.suspended > 0 ? { badgeTone: 'attention' as const } : {}), ...(sum.suspended > 0 ? { warn: t('strip.suspended', { count: sum.suspended }) } : {}) },
        { id: 'status', label: t('strip.working'), badge: sum.working },
        { id: 'apps', label: t('strip.inChat'), badge: sum.inChat },
      ]}
    />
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
        <span><HostName host={host} /></span>
      )}
      <span><SrOnly>{t('col.realm')} </SrOnly><RealmHover realm={bot.realm}><bdi>{bot.realmName}</bdi></RealmHover></span>
      <span><SrOnly>{t('col.model')} </SrOnly><bdi>{bot.modelLabel}<SpeedBars spec={bot.modelSpec ?? bot.model} within /></bdi></span>
      {bot.chatApps.map((kind) => (
        <span key={kind}>
          <ChatNames text={CHAT_SLOTS[kind]} />
        </span>
      ))}
      {linked && (
        <span>
          <SignText sign={{ icon: bot.linkPrivate ? 'lock' : 'link' }}>
            {bot.linkPrivate ? t('link.private') : t('reach.link')}
          </SignText>
        </span>
      )}
      {!linked && !bot.chatApps.length && <span>{t('reach.hubOnly')}</span>}
      {notes}
    </div>
  );
}

/** The computer a Bot lives on: the flag, which says its place, beside the link. A screen reader hears the place with the link. */
function HostName({ host }: { host: Computer }) {
  return (
    <span className={s.metaGroup}>
      <span aria-hidden="true"><CountryFlag code={host.flag} computer={host.id} /></span>
      <ComputerLink name={host.name} handle={computerSel(host)} variant="nav" />
    </span>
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
      ) : host && <span className={s.railHost}><CountryFlag code={host.flag} computer={host.id}>{host.name}</CountryFlag></span>}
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
      {host && <HostName host={host} />}
      <bdi><SrOnly>{t('col.realm')} </SrOnly><RealmHover realm={bot.realm}><span>{bot.realmName}</span></RealmHover></bdi>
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
          <BotMark name={name} size="team" />
          <Stack gap={1}>
            <Row gap={2} wrap className={c.nameLine}>
              <span dir="auto" className={c.name}>{name}</span>
              <StatusPill tone={locked ? 'neutral' : STATUS_TONE[status]} dot={!locked} icon={locked ? 'lock' : undefined} live={working} wrap>
                {state}
              </StatusPill>
              {(bot.report ?? bot.wrote) && <ReportMark report={(bot.report ?? bot.wrote)!} />}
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
            {title && <Spinner label={t('activity.working')} />}
            <bdi className={c.sentence} title={title || (typeof now === 'string' ? now : undefined)}>
              <SignText sign={working ? undefined : { icon: locked ? 'lock' : status === 'paused' ? 'pause' : action ? 'message' : status === 'queued' ? 'inbox' : 'clock' }}>{title || now}</SignText>
            </bdi>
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
