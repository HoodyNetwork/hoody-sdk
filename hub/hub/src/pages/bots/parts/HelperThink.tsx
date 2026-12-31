// How hard a Bot thinks, in its own message box (kit ThinkLevel): one chip, from its next message. It is the Bot's `effort`, on an agent
// that has it (capability bot_effort); in the terminal only where the model the Bot answers with has levels. Anywhere else there is no chip: the level of its
// helpers is another setting (Settings → Helpers), and under the same word here it would be read as the Bot's.
import { agent, hostEnv, providers } from '@core';
import { levelRefusal, OutcomeBanner, ThinkLevel, useStrings } from '@kit';
import { heldAttempt, WORKER_EFFORTS, type BotView, type Change, type DelegatedHere, type ModelRow, type SavedSettings, type SettingsPatch, type WorkerEffort } from '../data';
import { isCombined, leadNow } from '../logic';
import strings from '../strings.en.json';

/** The ordinary model a Bot hands on to helpers that follow it, '' when it hands on none (the agent's rule: not Hoody Free, no
 *  combined model, and a Bot without a model of its own follows the AI page). */
export const handedOn = (model: string): string => (model === providers.FREE || isCombined(model) ? '' : model);

/** What the Bot's computer lists: its models with their levels, and those of the Claude and Google plans there (undefined: not read). */
export interface Listed {
  models: readonly ModelRow[] | undefined;
  plans: DelegatedHere | undefined;
}
/** The levels of a plan's model, as the computer lists them; none while they are not read. */
const planLevels = (plans: Listed['plans'], delegated: string | undefined, model: string): readonly agent.Effort[] =>
  (delegated === 'antigravity' ? plans?.agy?.efforts ?? [] : agent.claudeLevels(plans, model));

/** Whether the plans' levels are wanted: the Bot answers with a model of one. */
export const onPlan = (bot: Pick<BotView, 'lead'> | undefined): boolean => bot?.lead?.backend === 'acp';

/** The levels of the model the Bot itself answers with, and the one it has; null: nothing to choose here (`takes`: its agent has the
 *  setting). */
export function botLevels(bot: Pick<BotView, 'lead' | 'model' | 'effort'>, { models, plans }: Listed, takes: boolean): { levels: agent.Effort[]; value: WorkerEffort } | null {
  if (!takes) return null;
  const levels = bot.lead?.backend === 'acp' ? planLevels(plans, bot.lead.delegatedAgent, bot.lead.delegatedModel) : models?.find((m) => m.spec === bot.model)?.efforts ?? [];
  // A model without levels shows none: the agent refuses one for it (Hoody Free among them), so there is nothing to choose.
  return levels.length > 0 ?{ levels: [...levels], value: bot.effort ?? '' } : null;
}

/** The Bot's level where it waits for the next conversation with the model that waits; null: it counts from the next message, as a level
 *  does, or nothing tells. The agent gives a running conversation no level its model does not take. */
export function levelWaits(bot: Pick<BotView, 'lead' | 'model' | 'effort' | 'sessionId' | 'sessionModel'>, here: Listed, takes: boolean): agent.Effort | null {
  const next = botLevels(bot, here, takes);
  const level = next?.levels.find((x) => x === next.value);
  if (!level) return null;
  const now = leadNow(bot);
  const taken: readonly agent.Effort[] | undefined = now === 'acp' ? (bot.lead?.sessionAgent === 'antigravity' ? agent.AGY_EFFORTS : agent.EFFORTS)
    : now === 'llm' ? bot.sessionModel === providers.FREE ? [] : here.models?.find((m) => m.spec === bot.sessionModel)?.efforts : undefined;
  return taken && !taken.includes(level) ? level : null;
}

/** The save of a level pressed in the message box, its own (data.ts useSaveSettings, slot "think"). */
export type LevelSave = Change<SavedSettings, { patch: SettingsPatch; uid?: string; revision?: number }>;

/** A level whose save got no answer, with the pane's other notices: checked, never sent again. One that did not go through is said on the chip. */
export function LevelNote({ save }: { save: LevelSave }) {
  const t = useStrings(strings);
  if (save.outcome !== 'pending') return null;
  return <OutcomeBanner kind="pending" /* noDetails: an unknown outcome has no rejection to pass */ title={t('settings.maybe')} body={t('settings.maybeBody')} attempt={heldAttempt(save)} onCheck={() => save.readBack()} onDismiss={() => save.dismiss()} />;
}

export interface ThinkProps extends Listed {
  bot: BotView;
  /** Its agent takes a level for the Bot itself. */
  takes: boolean;
  save: LevelSave;
}

/** Whether there is a level to show beside this Bot's message box. */
export const hasThink = (p: Pick<ThinkProps, 'bot' | 'models' | 'plans' | 'takes'>): boolean => botLevels(p.bot, p, p.takes) !== null;

const isEffort = (level: string): level is WorkerEffort => (WORKER_EFFORTS as readonly string[]).includes(level);

export function BotThink({ bot, models, plans, takes, save }: ThinkProps) {
  const t = useStrings(strings);
  const own = botLevels(bot, { models, plans }, takes);
  if (!own) return null;
  return (
    <ThinkLevel
      // The Hub's message box has room for its word on a phone too; the terminal's one row does not.
      {...(hostEnv().browserPage === true ? { always: true } : { bare: 'phone' as const })}
      levels={own.levels}
      value={own.value}
      onPick={(level) => { if (isEffort(level)) void save.run({ patch: { effort: level }, uid: bot.uid, revision: bot.guardrailRevision }); }}
      busy={save.running}
      failed={save.outcome === 'failed' || save.outcome === 'not_sent' || save.outcome === 'stale'}
      refused={save.outcome === 'failed' ? levelRefusal(save.code, save.details) : undefined}
      why={save.outcome === 'pending' ? t('settings.maybe') : undefined}
    />
  );
}
