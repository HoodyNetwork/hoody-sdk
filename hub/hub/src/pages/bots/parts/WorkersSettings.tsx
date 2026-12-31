// Settings > Helpers: three groups of rows in the one form for settings (kit SettingsForm).
//   Model             whose model they use: the Bot's own, or another one. Only with another one: the same list as everywhere
//                     (ModelSettings), a model each for easy and hard tasks, and a second model.
//   What they may do  the agents they may work as, for helpers on an ordinary model.
//   Limits            how the helpers that one helper starts run (parallel_helpers, max_parallel_helpers).
//
// Contract:
//   - The form is the page's: the footer saves it with the Bot's other settings, fenced by the Bot's uid and revision. Only what the
//     person changed is sent (logic.ts workersPatch), so a choice made elsewhere that this page has no row for stays as it is.
//   - Following the Bot means that nothing is set for the helpers. A combined model is never handed on to them: the first row then
//     states that another one is used, and why.
//   - Every choice is in words: the agent's "unset" and 0 are choices of the list, never a number to know.
//   - A field that keeps the form from being saved, or that a save was refused for, says so itself; nothing here is folded.
import { plan } from '@core';
import { Band, RowNote, Select, SettingGroup, SettingRow, SettingsForm, Why, useStrings, type ModelChooserProps, type Option } from '@kit';
import { WORKER_EFFORTS, type DelegatedHere, type LeadCap, type ModelRow, type Workers } from '../data';
import { pageFaq } from '../faq';
import { helpersMain, helpersPick, PARALLEL_MAX, workersBackend, workersFormOf, type RoutingForm, type WorkersForm } from '../logic';
import { specOf, type BotChooser, type ModelNames } from '../model-adapters';
import strings from '../strings.en.json';
import { TooOldLine } from './AgentTooOld';
import { HelperAgents, HelperLevel, helperThink, PerTask, SecondModel, type HelperAgentsProps, type RoutingProblem } from './HelperModels';
import { handedOn } from './HelperThink';
import { ModelSettings } from './ModelSettings';

interface Props {
  /** The Bot's own model: its spec, its name ('' = none to say), and whether it is a combined one, which helpers cannot follow. */
  bot: { spec: string; model: string; combined: boolean };
  chooser: BotChooser;
  names: ModelNames;
  /** The realm the Bot lives in ('global' or its id). */
  realm: string;
  /** Whether the computer can run a model of the person's own plan (ModelSettings `cap`). */
  cap: LeadCap;
  leave: ModelChooserProps['leave'];
  /** What the Bot holds (as this form last knew it). */
  base: Workers;
  /** The Bot's agent takes a level for helpers that follow the Bot, and they go on following it (useHelperLevelCap). */
  levelAlone: boolean;
  form: WorkersForm;
  onChange: (f: WorkersForm) => void;
  disabled: boolean;
  /** The words for a refused save (from the agent's code and details). */
  refusal: string | undefined;
  /** The helper option a refused save named: the refusal is drawn at the field itself. */
  refusedField?: string;
  /** The ordinary models helpers may run on. */
  models: readonly ModelRow[];
  routing: RoutingForm;
  onRouting: (f: RoutingForm) => void;
  routingProblem: RoutingProblem;
  agents: HelperAgentsProps;
  /** The person's own plans on the Bot's computer; undefined while unread, null after a failed read. */
  plans: DelegatedHere | null | undefined;
}

/** The fields a refused save can name that say it themselves; any other refusal is about the model. */
const THINKING = ['worker_thinking', 'worker_delegated_effort'];
const PARALLEL = ['parallel_helpers', 'max_parallel_helpers'];
/** The list's value for a setting the Bot does not hold: the helper's own agent has it. */
const UNSET = 'agent';

export function WorkersSettings({ bot, chooser, names, realm, cap, leave, base, levelAlone, form, onChange, disabled, refusal, refusedField = '', models, routing, onRouting, routingProblem, agents, plans }: Props) {
  const t = useStrings(strings);
  const { byId } = pageFaq(t);
  const following = form.follow === true && !bot.combined;
  const perTask = !following && form.llm && workersBackend(form) === 'llm' && routing.mode === 'auto';
  const main = helpersMain(form);
  const mode = form.llm ? routing.mode : 'off';

  // Back to following: the model's fields go back to what the Bot holds, so nothing half chosen is kept out of sight.
  const setFollow = (on: boolean) => {
    if (on) return onChange({ ...workersFormOf(base), pMode: form.pMode, pMax: form.pMax, follow: true });
    // The list opens on the model they use now: the Bot's own.
    onChange(helpersPick(form, main || bot.spec));
  };
  // A Bot on a combined model can hold "follow" with nothing to follow (its helpers have nothing set), and all of this page is offered
  // there. Any choice about the helpers' model ends that: what is shown then is what is sent.
  const choose = (f: WorkersForm) => onChange(f.follow === true ? { ...f, follow: false } : f);
  const setRouting = (r: RoutingForm) => {
    onRouting(r);
    // A model per task is picked among the ordinary ones, so that is what new helpers then run on.
    if (r.mode === 'auto' && workersBackend(form) === 'acp') return choose({ ...form, backend: 'llm', acp: form.llm, llm: true });
    // Back to one model for all, with none chosen: the one the Bot held for them, else the Bot's own, never a combined one.
    if (r.mode !== 'auto' && routing.mode === 'auto' && form.hModel === '' && workersBackend(form) === 'llm') {
      const was = helpersMain(workersFormOf(base)) || (bot.combined ? '' : bot.spec);
      if (was !== '') return onChange(helpersPick(form, was));
    }
    if (form.follow === true) choose(form);
  };

  const thinkingRefused = refusal !== undefined && THINKING.includes(refusedField);
  const parallelRefused = refusal !== undefined && PARALLEL.includes(refusedField);
  const modelRefused = refusal !== undefined && !thinkingRefused && !parallelRefused;
  const tooOld = !following && !base.options;
  const planRows = [
    // Claude's only once the person is signed in: this list has no way to sign in, and the helper would not start.
    ...(plans?.state === 'ready' || plans?.login === 'in' ? plans.models : []).map((m) => plan.planSpec('claude', m.id)),
    ...(plans?.agy?.state === 'absent' ? [] : plans?.agy?.models ?? []).map((m) => plan.planSpec('antigravity', m.id)),
  ];
  const planLabel = (spec: string): string => {
    const p = plan.planModelOf(spec);
    const from = p?.member === 'claude' ? plans?.models : plans?.agy?.models;
    return plan.planModelName(spec, from?.find((m) => m.id === p?.model)?.label);
  };

  const why = (
    <Why question={t('workers.why.q')} faq={{ item: byId.models, label: t('model.more') }}>
      {t('workers.why.a')}
    </Why>
  );
  const think = {
    form, models, disabled, evidence: chooser.catalogue.evidence, refusal: thinkingRefused ? refusal : undefined,
    onChange: following ? onChange : choose,
    spec: following && workersBackend(form) === 'llm' ? handedOn(bot.spec) : main,
  };
  // An agent too old to say anything about helpers: the section's own line says so once, and nothing is offered that could not be saved.
  if (!base.known) return why;

  // The most at once: unset, no limit (0), then the numbers. A held number outside them stays in the list.
  const most = form.pMax === null ? UNSET : String(form.pMax);
  const mostOptions: Option[] = [
    { value: UNSET, label: t('workers.parallel.agent') },
    { value: '0', label: t('workers.parallel.max.none') },
    ...Array.from({ length: PARALLEL_MAX }, (_, i) => ({ value: String(i + 1), label: String(i + 1) })),
  ];
  if (!mostOptions.some((o) => o.value === most)) mostOptions.push({ value: most, label: most });

  return (
    <SettingsForm>
      <SettingGroup variant="field" title={t('helpers.g.model')}>
        {form.follow !== undefined && (bot.combined ? (
          <SettingRow label={t('helpers.whose')} help={t('helpers.combined')}>{t('helpers.whose.own')}</SettingRow>
        ) : (
          <SettingRow label={t('helpers.whose')} help={following ? (bot.model === '' ? t('helpers.whose.sameAny') : t('helpers.whose.sameHelp', { model: bot.model })) : t('helpers.whose.ownHelp')}>
            {(ids) => (
              <Select<'same' | 'own'>
                aria-label={t('helpers.whose')}
                aria-describedby={ids.helpId}
                isDisabled={disabled}
                value={following ? 'same' : 'own'}
                onChange={(v) => { if ((v === 'same') !== following) setFollow(v === 'same'); }}
                options={[{ value: 'same', label: t('helpers.whose.same') }, { value: 'own', label: t('helpers.whose.own') }]}
              />
            )}
          </SettingRow>
        ))}
        {!following && base.options && !perTask && (
          <SettingRow below dependent={form.follow !== undefined} label={t('helpers.which')}>
            <ModelSettings
              chooser={chooser}
              value={main}
              names={names}
              realm={realm}
              cap={cap}
              onPick={(c, level) => {
                const next = helpersPick(form, specOf(c));
                const to = WORKER_EFFORTS.find((e) => e === level);
                onChange(workersBackend(next) === 'acp' ? { ...next, effort: to ?? next.effort } : { ...next, hThinking: level });
              }}
              isDisabled={disabled}
              leave={leave}
              restore={null}
              think={helperThink(think)}
              helpers={{ unset: t('helpers.aiPage') }}
            />
          </SettingRow>
        )}
        {!following && base.options && (
          <>
            <PerTask form={{ ...routing, mode }} onChange={setRouting} models={models} disabled={disabled} problem={routingProblem} suggest={workersBackend(form) === 'llm'} />
            <SecondModel form={form} onChange={choose} models={models} plans={planRows.map((spec) => ({ spec, label: planLabel(spec) }))} disabled={disabled} />
          </>
        )}
        {base.options && following && levelAlone && base.follows === true && <HelperLevel {...think} />}
        {/* One band, never two: why a save was refused, or that this computer's agent is too old to choose here. */}
        {(modelRefused || tooOld) && (
          <div>
            <Band tone={modelRefused ? 'danger' : undefined} size="table" /* noDetails: the words come from the refusal's code and details (workersRefusalKey); the agent's own text is not shown */>{modelRefused ? refusal : <TooOldLine computerId={chooser.computer?.id ?? ''} name={chooser.computer?.name}>{t('model.helperLegacy')}</TooOldLine>}</Band>
          </div>
        )}
      </SettingGroup>
      {form.llm && (
        <SettingGroup variant="field" title={t('helpers.g.may')}>
          <HelperAgents {...agents} disabled={disabled} />
        </SettingGroup>
      )}
      {/* These never limit how many helpers the Bot itself starts, so each row says whose helpers it is about. */}
      <SettingGroup variant="field" title={t('helpers.g.limits')}>
        {base.parallel ? (
          <>
            <SettingRow label={t('workers.parallel.mode')} help={t('workers.parallel.applies')}>
              {(ids) => (
                <Select aria-label={t('workers.parallel.mode')} aria-describedby={ids.helpId} isDisabled={disabled}
                  value={form.pMode === '' ? UNSET : form.pMode}
                  onChange={(v) => onChange({ ...form, pMode: v === UNSET ? '' : v })}
                  errorMessage={parallelRefused && refusedField === 'parallel_helpers' ? refusal : undefined}
                  options={[
                    { value: UNSET, label: t('workers.parallel.agent') },
                    { value: 'auto', label: t('workers.parallel.auto') },
                    { value: 'off', label: t('workers.parallel.off') },
                  ]} />
              )}
            </SettingRow>
            {/* One at a time: the limit is kept, unused, and not offered. */}
            {form.pMode !== 'off' && (
              <SettingRow label={t('workers.parallel.max')} help={t('workers.parallel.max.help')}>
                {(ids) => (
                  <Select aria-label={t('workers.parallel.max')} aria-describedby={ids.helpId} isDisabled={disabled}
                    value={most}
                    onChange={(v) => onChange({ ...form, pMax: v === UNSET ? null : Number(v) })}
                    errorMessage={parallelRefused && refusedField === 'max_parallel_helpers' ? refusal : undefined}
                    options={mostOptions} />
                )}
              </SettingRow>
            )}
          </>
        ) : (
          <div><Band size="table">{t('workers.parallel.unknown')}</Band></div>
        )}
      </SettingGroup>
      {/* In view: a change is for new helpers, and those at work keep what they have. */}
      {!(following && base.follows === true) && <RowNote>{t('workers.applies')}</RowNote>}
      {why}
    </SettingsForm>
  );
}
