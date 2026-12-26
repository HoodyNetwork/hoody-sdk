// What a helper (a Bot's task) runs on, since when it works, how far it is and where: the facts of its small card
// (parts/TaskAbout). Pure. The model is read from the helper's own record only (its model, backend and delegated agent), never
// from the Bot's; what the record does not say is said as not reported, never guessed.
import type { BotView, Computer, Delegate } from './data';
import { claudeModelKey, leadAgentOf, leadModelNow, leadNow } from './logic';
import { specLabel } from './models.logic';
import { doneStepsOf } from './task.logic';

/** Who runs a conversation, and the model's name in plain words ('' = not reported). `other`: an agent this Hub does not know. */
export interface RunsOn {
  agent: 'hoody' | 'claude' | 'antigravity' | 'other';
  model: string;
}

/** One helper's card. */
export interface TaskFacts {
  title: string;
  runsOn: RunsOn;
  /** What the Bot itself runs on, only when that is known to be another model. */
  botRunsOn: RunsOn | null;
  startedAt: string;
  working: boolean;
  /** Its steps, when the workflow it runs says them. */
  steps: { done: number; total: number } | null;
  /** The computer it works on; '' when that is not one of the listed ones. */
  computer: string;
}

const CLAUDE_ID = /^claude-([a-z]+)-(\d+)(?:-(\d{1,2}))?(?:-\d{8})?(?:\[[a-z0-9]+\])?$/;
const CLAUDE_ALIAS = /^(fable|opus|sonnet|haiku)(?:\[[a-z0-9]+\])?$/;
const capital = (word: string): string => word.charAt(0).toUpperCase() + word.slice(1);

/** A Claude model id in words: the family with its version for a full id, the family alone for an alias; '' for an id of another form. */
export function claudeWords(id: string): string {
  const m = CLAUDE_ID.exec(id);
  if (m) return `Claude ${capital(m[1] ?? '')} ${m[2] ?? ''}${m[3] ? `.${m[3]}` : ''}`;
  const alias = CLAUDE_ALIAS.exec(id);
  return alias ? `Claude ${capital(alias[1] ?? '')}` : '';
}

/** A catalogue model in plain words: Hoody's by its public name, Anthropic's as above, any other by its own id. */
function specWords(spec: string): string {
  if (!spec) return '';
  return (spec.startsWith('anthropic/') ? claudeWords(claudeModelKey(spec)) : '') || specLabel(spec);
}

/** The model a delegated agent names. A name with a provider before it is a Hoody catalogue model: not what that agent runs, so it
 *  counts as not reported. */
function agentWords(agent: RunsOn['agent'], model: string): string {
  if (agent === 'claude') {
    const id = claudeModelKey(model);
    return claudeWords(id) || (id.startsWith('claude-') ? id : '');
  }
  if (agent !== 'antigravity') return '';
  const id = model.trim().replace(/^antigravity\//, '');
  if (id.includes('/')) return '';
  return id.startsWith('gemini-') ? id.split('-').map(capital).join(' ') : id;
}

/** What a helper runs on, from its own record. An empty delegated agent on `acp` is Claude Code, the agent's own default. */
export function taskRunsOn(d: Pick<Delegate, 'model' | 'backend' | 'delegatedAgent'>): RunsOn {
  if (d.backend !== 'acp') return { agent: d.backend === 'llm' ? 'hoody' : 'other', model: specWords(d.model) };
  const named = d.delegatedAgent ?? '';
  const agent = named === '' || named === 'claude' ? 'claude' : named === 'antigravity' ? 'antigravity' : 'other';
  return { agent, model: agentWords(agent, d.model) };
}

/** What the Bot itself runs on now, or its next conversation when it holds none; null when that cannot be told. `spec`: the model
 *  the Bot answers with (useBotModelSpec), '' while unknown. */
export function botRunsOn(bot: Pick<BotView, 'sessionId' | 'lead' | 'sessionModel'>, spec: string): RunsOn | null {
  if (!bot.lead) return null;
  const now = leadNow(bot);
  if ((now ?? bot.lead.backend) === 'llm') {
    const model = specWords((now === 'llm' && bot.sessionModel) || spec);
    return model ? { agent: 'hoody', model } : null;
  }
  const agent = (now === 'acp' ? bot.lead.sessionAgent : leadAgentOf(bot.lead)) === 'antigravity' ? 'antigravity' : 'claude';
  return { agent, model: agentWords(agent, now === 'acp' ? (leadModelNow(bot) ?? '') : bot.lead.delegatedModel) };
}

/** Whether two are known to run on different models. A family without a version may be any version of it, and an agent that did not
 *  say its model may run any of its own: neither is called different. */
export function otherModel(a: RunsOn, b: RunsOn): boolean {
  if (a.model && b.model) return a.model !== b.model && !a.model.startsWith(`${b.model} `) && !b.model.startsWith(`${a.model} `);
  const [silent, named] = a.model ? [b, a] : [a, b];
  return named.model !== '' && (silent.agent === 'claude' || silent.agent === 'antigravity') && !/^(Claude|Gemini) /.test(named.model) && named.agent !== silent.agent;
}

/** The facts of one helper's card. `home`: the Bot's own computer, where a helper that names none works. */
export function taskFactsOf(d: Delegate, bot: RunsOn | null, home: Pick<Computer, 'id' | 'name'> | undefined, computers: readonly Pick<Computer, 'id' | 'name'>[]): TaskFacts {
  const runsOn = taskRunsOn(d);
  const at = d.computerId || home?.id;
  return {
    title: d.title, runsOn, botRunsOn: bot && otherModel(runsOn, bot) ? bot : null, startedAt: d.startedAt, working: d.state === 'working',
    steps: doneStepsOf(d), computer: (at === home?.id ? home?.name : computers.find((c) => c.id === at)?.name) ?? '',
  };
}
