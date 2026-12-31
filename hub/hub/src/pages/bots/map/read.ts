// The map of a Bot: the Bot, its open tasks and who gave each its work, read from what the Bot's page holds already (its view, its
// messages and its list of tasks). Pure: every form of the map draws this and asks for nothing. Today a task is always given by the Bot
// itself; `from` names the giver, so a task that gives work on has its place as soon as the agent says so.
import type { Translate } from '@kit';
import type { BotView, Delegate, LogRow, TaskAsk } from '../data';
import { plainLine, scrubSecrets, statusOf } from '../logic';
import type strings from '../strings.en.json';
import { specLabel } from '../models.logic';
import { taskRunsOn } from '../taskAbout.logic';
import { doneStepsOf, panelOrderOf, stateWordOf, stepWordOf, taskLineOf } from '../task.logic';
import { reportLine } from '../parts/taskReport.pure';
import { STATE_KEY, stepWords, taskFailed, taskLineWords, taskTitle } from '../parts/taskWords';

type T = Translate<typeof strings>;

/** Where a task stands for the person: it waits for them, it works, or it has nothing to do now. */
export type MapGroup = 'needs' | 'works' | 'done';
export const MAP_GROUPS: readonly MapGroup[] = ['needs', 'works', 'done'];

export interface MapTask {
  /** The task's conversation. */
  id: string;
  title: string;
  group: MapGroup;
  /** Its state in words, as the list says it. */
  state: string;
  /** What it said or does last: the request it waits with, its last report, else the step it is on. '' when it says nothing. */
  line: string;
  /** Beside a last report: the step it is on now. '' for none. */
  doing: string;
  /** Since when the state holds, else when it started. */
  at: string;
  /** Who gave it the work: BOT_NODE, or another task's id. */
  from: string;
  /** Another agent than Hoody's own does it ("Claude Code"); '' for Hoody's. */
  by: string;
  /** The computer it runs on, when that is not the Bot's own; ''. */
  computer: string;
  /** The request it waits with; undefined: none can be named. */
  ask: TaskAsk | undefined;
  /** How many more requests wait behind that one. */
  moreAsks: number;
  detail: MapDetail;
  task: Delegate;
}

/** The finer facts of a box, each '' or null when the agent did not say it. */
export interface MapDetail {
  /** What the request wants: the command or the question, on one line. */
  wants: string;
  /** Its last words. */
  said: string;
  /** What it does right now, with for how long. */
  doing: string;
  /** Since when it waits or rests. */
  since: string;
  started: string;
  /** Where it runs. */
  computer: { name: string; color: string | undefined } | null;
  /** The model that does the work, by its name. */
  model: string;
  /** The workflow step it is on. */
  steps: { at: number; of: number } | null;
  /** Its last report says that it failed, or its last workflow did; null: neither. */
  failed: 'report' | 'workflow' | null;
}

export const BOT_NODE = 'bot';

export interface MapBot {
  name: string;
  group: MapGroup;
  state: string;
  /** Its last message, on one line. */
  line: string;
  at: string;
  /** It waits with a request of its own. */
  asks: boolean;
  /** What that request wants, on one line; ''. */
  wants: string;
  model: string;
  computer: { name: string; color?: string | undefined } | null;
}

export interface BotMapData {
  bot: MapBot;
  /** What waits first (oldest wait first), then what works, then the rest. */
  tasks: MapTask[];
  needs: number;
}

/** The request answered on the map now: who asks (BOT_NODE, a task's id; '' for nobody) and which of a task's requests. */
export interface Held { at: string; ask: string }
export const NOBODY: Held = { at: '', ask: '' };

/** The one held (`was`) for as long as it waits, so a request that arrives never takes the place of the one a person is answering; else
 *  the next of the same task, else the first that waits: the Bot's own, then its tasks' in their order. `opens` false: none opens by
 *  itself (there is no room for it), only the one asked for. */
export function heldAsk({ bot, tasks }: Pick<BotMapData, 'bot' | 'tasks'>, was: Held, opens = true): Held {
  const idsAt = (at: string): string[] => {
    if (at === BOT_NODE) return bot.asks ? [''] : [];
    const x = tasks.find((k) => k.id === at);
    return x?.ask ? (x.task.asks ?? []).map((a) => a.id) : [];
  };
  const here = idsAt(was.at);
  if (here.includes(was.ask)) return was;
  if (here[0] !== undefined) return { at: was.at, ask: here[0] };
  if (!opens) return NOBODY;
  if (bot.asks) return { at: BOT_NODE, ask: '' };
  const first = tasks.find((x) => x.ask);
  return first?.ask ? { at: first.id, ask: first.ask.id } : NOBODY;
}

const GROUP: Record<Delegate['state'], MapGroup> ={ waiting: 'needs', working: 'works', stopping: 'works', idle: 'done', closed: 'done' };
const one = (text: string, max: number): string => plainLine(scrubSecrets(text), max);

function byOf(d: Delegate): string {
  if (d.backend !== 'acp') return '';
  return d.delegatedAgent === 'antigravity' ? 'Antigravity' : 'Claude Code';
}

type Place = { name: string; color?: string | undefined };

function detailOf(d: Delegate, doing: string, place: Place | undefined): MapDetail {
  const steps = doneStepsOf(d);
  return {
    wants: d.state === 'waiting' ? one((d.asks?.find((a) => a.summary !== '')?.summary ?? d.waitingOn ?? '').replace(/^bash: /, ''), 200) : '',
    // The state in the head says already that it went well.
    said: d.lastReport ? reportLine(scrubSecrets(d.lastReport), 220).replace(/^done: (.)/u, (_, c: string) => c.toLocaleUpperCase()) : '', doing,
    since: d.now && (d.state === 'waiting' || d.state === 'idle') ? d.now.since : '', started: d.startedAt,
    computer: place ? { name: place.name, color: place.color } : null, model: taskRunsOn(d).model,
    steps: steps && { at: steps.done + 1, of: steps.total }, failed: taskFailed(d) ? 'report' : d.state === 'idle' && d.lastRun?.state === 'failed' ? 'workflow' : null,
  };
}

function taskOf(d: Delegate, home: string, placeOf: (id: string) => Place | undefined, t: T, now: number): MapTask {
  const nameOf = (id: string): string | undefined => placeOf(id)?.name;
  const step = d.state === 'working' && d.now
    ? d.now.kind === 'tool' ? stepWords(stepWordOf(d.now.tool), d.now.since, t, now, d.now.run) : d.now.kind === 'model' ? stepWords('model', d.now.since, t, now) : ''
    : '';
  const said = d.state !== 'waiting' && d.lastReport ? one(d.lastReport, 220) : '';
  return {
    id: d.sessionId, title: taskTitle(d, t), group: GROUP[d.state], state: t(STATE_KEY[stateWordOf(d)]),
    line: said || taskLineWords(taskLineOf(d), t, now), doing: said ? step : '', at: d.state === 'waiting' && d.now ? d.now.since : d.startedAt, from: BOT_NODE,
    by: byOf(d), computer: d.computerId && d.computerId !== home ? nameOf(d.computerId) ?? '' : '',
    ask: d.state === 'waiting' ? d.asks?.[0] : undefined, moreAsks: Math.max(0, (d.asks?.length ?? 0) - 1),
    detail: detailOf(d, step, placeOf(d.computerId || home)), task: d,
  };
}

/** `now`: the time the elapsed words count to (a list that could not be read again stops at its last read). */
export function botMapOf({ bot, rows, tasks, home, placeOf, t, now }: {
  bot: Pick<BotView, 'name' | 'model' | 'gate' | 'turnRunning' | 'pausedAtLimit' | 'queued'>; rows: readonly LogRow[] | undefined; tasks: readonly Delegate[];
  home: string; placeOf: (id: string) => Place | undefined; t: T; now: number;
}): BotMapData {
  const last = rows?.findLast((r) => r.kind === 'bot' && r.text.trim() !== '');
  const all = panelOrderOf(tasks).map((d) => taskOf(d, home, placeOf, t, now));
  const status = statusOf(bot);
  const asks = bot.gate != null;
  return {
    bot: {
      name: bot.name, group: asks ? 'needs' : status === 'working' ? 'works' : 'done', state: t(`status.${status}`),
      line: last ? one(last.text, 220) : '', at: last?.at ?? '', asks,
      wants: one((bot.gate?.summary ?? '').replace(/^bash: /, ''), 200),
      model: bot.model ? specLabel(bot.model) : '', computer: placeOf(home) ?? null,
    },
    tasks: all,
    needs: all.filter((x) => x.group === 'needs').length + (asks ? 1 : 0),
  };
}
