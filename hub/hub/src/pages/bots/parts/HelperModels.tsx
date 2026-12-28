// Settings > Helpers, "More for experts": what a person may set beside the helpers' one model. Every part is kit setting rows, for
// the SettingGroup its caller puts around them; each says in one sentence what it changes, with an example. The fields are the page's
// Helpers form (the footer saves them with the rest of the section); nothing here sends anything.
//   PerTask       one model for easy tasks and one for hard ones (the agent's routing)
//   SecondModel   another model the Bot may hand a task to (both kinds of model allowed)
//   HelperAgents  what an agent is, and which agents of the AI page a helper may work as
// How hard the helpers think stands in their model's row (helperThink), or under "the Bot's own model" (HelperLevel), not among these.
import { plan, type agent, type providers } from '@core';
import { Band, Combobox, Link, modelLevels, PickerPanel, Select, SettingRow, SettingSwitch, ThinkLevelField, ThinkLevelSelect, usePageLink, useStrings, type Option, type PickerItem, type ThinkLevelLineProps } from '@kit';
import { links as ai } from '../../ai/links';
import { specLabel, WORKER_EFFORTS, type HelperAgents as Agents, type ModelRow, type WorkerEffort } from '../data';
import { helpersSecond, helpersWithSecond, workersBackend, type RoutingForm, type WorkersForm } from '../logic';
import strings from '../strings.en.json';
import agentStrings from './HelperAgents.strings.en.json';

type T = ReturnType<typeof useStrings<typeof strings>>;

/** A model's name as this page lists it: its row's label, else the spec without its provider. */
export const nameOf = (models: readonly ModelRow[], spec: string): string => plan.planModelName(spec) || models.find((m) => m.spec === spec)?.label || specLabel(spec);

/**
 * The ordinary models a helper may run on: the computer's own, never an ensemble (the agent refuses those), the held one kept
 * when unlisted. A row listed only because another field holds it (heldOnly) is not offered here.
 */
function ordinaryOptions(models: readonly ModelRow[], held: string): Option[] {
  const rows = models.filter((m) => m.source !== 'fusion' && !m.spec.startsWith('fusion/') && (!m.heldOnly || m.spec === held));
  const out: Option[] = rows.map((m) => ({ value: m.spec, label: m.label || specLabel(m.spec), group: m.providerLabel || m.provider }));
  if (held && !out.some((o) => o.value === held)) out.unshift({ value: held, label: nameOf(models, held) });
  return out;
}

/** The thinking levels of an ordinary model, as the computer lists them; none where it does not say. */
const levelsOf = (models: readonly ModelRow[], spec: string): readonly agent.Effort[] => models.find((m) => m.spec === spec)?.efforts ?? [];

/** The field of the two models a refused save named, or the reason the form cannot be sent. */
export type RoutingProblem = { tier: 'light' | 'heavy' | null; field: 'model' | 'thinking' | 'mode' | 'fusion' } | undefined;

interface PerTaskProps {
  form: RoutingForm;
  onChange: (f: RoutingForm) => void;
  models: readonly ModelRow[];
  disabled: boolean;
  problem: RoutingProblem;
  /** Suggesting needs one ordinary model that all helpers run on. */
  suggest: boolean;
}

function Tier({ tier, form, onChange, models, disabled, problem, t }: Omit<PerTaskProps, 'suggest'> & { tier: 'light' | 'heavy'; t: T }) {
  const v = form[tier];
  // A level already held stays in the list so it can be taken away; one the model refuses comes back as the field's own refusal
  // (routing.<tier>.thinking).
  const levels = levelsOf(models, v.model);
  const thinking = levels.length > 0 || v.thinking !== '';
  const mine = problem?.tier === tier ? problem.field : undefined;
  const modelError = mine === 'model' ? (v.model.trim() === '' ? t('routing.pickModel') : t('routing.refused.model')) : mine === 'fusion' ? t('routing.noFusion') : undefined;
  return (
    <>
      <SettingRow label={t(`routing.${tier}`)}>
        <Combobox
          aria-label={t(`routing.${tier}`)}
          options={ordinaryOptions(models, v.model)}
          value={v.model || undefined}
          placeholder={t('routing.choose')}
          emptyText={t('routing.noModels')}
          isDisabled={disabled}
          errorMessage={modelError}
          // A new model starts on its own default thinking: a level the old model took may be one the new one refuses (as the AI page's effort).
          onChange={(model) => onChange({ ...form, [tier]: { model, thinking: model === v.model ? v.thinking : '' } })}
        />
      </SettingRow>
      {thinking && (
        <SettingRow label={t(`routing.${tier}.thinking`)}>
          <ThinkLevelSelect
            aria-label={t(`routing.${tier}.thinking`)}
            levels={levels}
            value={v.thinking}
            isDisabled={disabled}
            errorMessage={mine === 'thinking' ? t('routing.refused.thinking') : undefined}
            onPick={(th) => onChange({ ...form, [tier]: { ...v, thinking: th } })}
          />
        </SettingRow>
      )}
    </>
  );
}

/** Easy and hard tasks: one model for all, a note of what would suit each, or a model for each of the two. */
export function PerTask({ suggest, ...p }: PerTaskProps) {
  const t = useStrings(strings);
  const modes = (['off', 'suggest', 'auto'] as const).filter((m) => m !== 'suggest' || suggest || p.form.mode === 'suggest');
  return (
    <>
      <SettingRow label={t('routing.mode')} help={t(`routing.mode.${p.form.mode}.help`)}>
        {(ids) => (
          <Select<RoutingForm['mode']>
            aria-label={t('routing.mode')}
            aria-describedby={ids.helpId}
            options={modes.map((m) => ({ value: m, label: t(`routing.mode.${m}`) }))}
            value={p.form.mode}
            isDisabled={p.disabled}
            errorMessage={p.problem?.field === 'mode' ? t('routing.refused.mode') : undefined}
            onChange={(mode) => p.onChange({ ...p.form, mode })}
          />
        )}
      </SettingRow>
      {p.form.mode !== 'off' && (
        <>
          <Tier tier="light" {...p} t={t} />
          <Tier tier="heavy" {...p} t={t} />
        </>
      )}
    </>
  );
}

/** The Select values that are no model (a model's spec always holds a '/'). */
const NONE = 'none';
const AI_PAGE = 'ai-page';

interface SecondProps {
  form: WorkersForm;
  onChange: (f: WorkersForm) => void;
  /** The ordinary models helpers may run on. */
  models: readonly ModelRow[];
  /** The models of the person's own plans on the Bot's computer. */
  plans: ReadonlyArray<{ spec: string; label: string }>;
  disabled: boolean;
}

/** The second model: of a plan beside an ordinary one, or the other way round (the agent holds one of each). */
export function SecondModel({ form, onChange, models, plans, disabled }: SecondProps) {
  const t = useStrings(strings);
  const second = helpersSecond(form);
  const offered: Option[] = workersBackend(form) === 'acp' ? ordinaryOptions(models, second ?? '') : plans.map((m) => ({ value: m.spec, label: m.label }));
  const held = second === null ? NONE : second === '' ? AI_PAGE : second;
  const options: Option[] = [
    { value: NONE, label: t('helpers.second.none') },
    ...(held === AI_PAGE ? [{ value: AI_PAGE, label: t('helpers.aiPage') }] : []),
    ...(second && !offered.some((o) => o.value === second) ? [{ value: second, label: nameOf(models, second) }] : []),
    ...offered,
  ];
  return (
    <SettingRow label={t('helpers.second')} help={t('helpers.second.help')}>
      {(ids) => (
        <Select
          aria-label={t('helpers.second')}
          aria-describedby={ids.helpId}
          options={options}
          value={held}
          isDisabled={disabled}
          onChange={(v) => {
            if (v !== held) onChange(helpersWithSecond(form, v === NONE ? null : v));
          }}
        />
      )}
    </SettingRow>
  );
}

interface LevelProps {
  form: WorkersForm;
  onChange: (f: WorkersForm) => void;
  /** The one model they run on, as a spec; '' names none, and there is nothing to choose then. */
  spec: string;
  models: readonly ModelRow[];
  evidence: providers.Evidence | null;
  disabled: boolean;
  refusal: string | undefined;
}

/** How hard the helpers think, for the line in their model's row (kit ModelRows `think`): the levels of its model as the computer lists
 *  them, a plan's or an ordinary one's; none where it lists none (a held one can be taken away). */
export function helperThink({ form, onChange, spec, models, evidence, disabled, refusal }: LevelProps): ThinkLevelLineProps | null {
  if (spec === '') return null;
  const onPlan = workersBackend(form) === 'acp';
  return {
    helpersOn: nameOf(models, spec),
    levels: onPlan ? modelLevels(evidence, spec) : levelsOf(models, spec),
    value: onPlan ? form.effort : form.hThinking,
    // No level set: a model chosen for the helpers starts with the least it can do; a plan, or a model they follow, with its own setting.
    unset: onPlan || form.follow === true ? 'own' : 'least',
    onPick: (level) => { if (!onPlan) onChange({ ...form, hThinking: level }); else if (isEffort(level)) onChange({ ...form, effort: level }); },
    isDisabled: disabled,
    refused: refusal,
  };
}

/** The same as a row of its own, for helpers that use the Bot's model: no list of models stands there. */
export function HelperLevel(p: LevelProps) {
  const t = useStrings(strings);
  const think = helperThink(p);
  if (!think) return null;
  const { levels, value, unset, onPick } = think;
  return <ThinkLevelField label={t('helpers.think')} help={t('helpers.think.help')} levels={levels} value={value} unset={unset ?? 'own'} onPick={onPick} isDisabled={p.disabled} errorMessage={p.refusal} />;
}

const isEffort = (level: string): level is WorkerEffort => (WORKER_EFFORTS as readonly string[]).includes(level);

export interface HelperAgentsProps {
  /** The realm's agents; undefined while unread, null after a failed read. */
  agents: Agents | null | undefined;
  anyAgent: boolean;
  onAnyAgent: (v: boolean) => void;
  picked: readonly string[];
  onPicked: (ids: string[]) => void;
  /** The Bot is on another computer or realm than the one shown: the AI page would list that one's agents, so no link. */
  elsewhere?: boolean;
}

/** An agent of the realm as this list reads it: what it is good for, and whether Hoody owns it (both absent: not known). */
type ListedAgent = Agents['agents'][number] & { description?: string; productOwned?: boolean };

/** An agent Hoody refuses for a Bot's helper: the ones it owns and starts by itself. script-writer is the one it owns that a helper may
 *  work as. */
const refusedForHelpers = (a: ListedAgent): boolean => a.productOwned === true && a.name !== 'script-writer';

/** The agents of the AI page a helper may work as: every one, or only those ticked. What an agent is to this Bot is said right here in
 *  one sentence, with the way to the page that lists them. The tip beside it says whose model counts: the one chosen for the helpers,
 *  and an agent's own only while they use the Bot's. The tip at the list says which agent a helper works as by itself. */
export function HelperAgents({ agents, anyAgent, onAnyAgent, picked, onPicked, elsewhere = false, disabled }: HelperAgentsProps & { disabled: boolean }) {
  const t = useStrings(strings);
  const ta = useStrings(agentStrings);
  // Only where this load serves the AI page.
  const served = usePageLink('ai');
  const toAgents = served && !elsewhere ? ai.agents : null;
  const listed: readonly ListedAgent[] = agents?.agents ?? [];
  // Every agent the realm lists that a helper can work as, then any ticked one that is not among them (a tick never vanishes from
  // under the person: one the realm no longer lists, or one that was picked although Hoody refuses it).
  const offered = listed.filter((a) => !refusedForHelpers(a) || picked.includes(a.name));
  const items: PickerItem[] = [
    ...offered.map((a) => ({ id: a.name, label: a.name, ...(a.description ? { description: a.description } : {}) })),
    ...picked.filter((id) => !offered.some((a) => a.name === id)).map((id) => ({ id, label: id })),
  ];
  // What the list cannot show and what the form cannot send: a warn band attached to the list (it describes the list).
  const note = agents === null ? (picked.length === 0 ? `${t('agents.readFailed')} ${t('agents.pickOne')}` : t('agents.readFailed')) : picked.length === 0 ? t('agents.pickOne') : undefined;
  return (
    <>
      <SettingSwitch
        label={t('agents.any')}
        // The link leaves the drawer: unsaved changes ask first (the drawer's own guard holds the way out).
        help={<>{ta('what')} {toAgents && <Link href={toAgents}>{ta('see')}</Link>}</>}
        info={ta('model')}
        isSelected={anyAgent}
        onChange={onAnyAgent}
        isDisabled={disabled}
      />
      {!anyAgent && (
        <SettingRow label={t('agents.label')} info={ta('default')}>
          <Band tone="warn" /* noDetails: a read that failed or a pick the form cannot send, not a rejection */ attach={<PickerPanel label={t('agents.label')} mode="multi" items={items} value={[...picked]} onChange={onPicked} emptyText={t('agents.none')} isDisabled={disabled} />}>
            {note}
          </Band>
        </SettingRow>
      )}
    </>
  );
}
