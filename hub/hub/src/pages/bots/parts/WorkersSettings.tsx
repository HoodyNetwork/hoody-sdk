// Settings > Helpers. It opens with what a helper is (the section's own two sentences, and a drawing of the Bot with three of them,
// which the terminal leaves out), then asks one question: which model do they use? Checked (HelperFollow), they use the Bot's own.
// Unchecked, the same list as everywhere (ModelSettings), where a pick is the whole choice: a plan's model is signed in right under its
// row, and nothing is allowed or switched on beside it. How hard they think stands in that row (helperThink), or under the question while
// they use the Bot's own model (HelperLevel), where the model has levels. Everything else is folded under "More for experts", whose line
// says what is set there.
//
// Contract:
//   - The form is the page's: the footer saves it with the Bot's other settings, fenced by the Bot's uid and revision. Only what the
//     person changed is sent (logic.ts workersPatch), so a choice made elsewhere that this page has no row for stays as it is.
//   - A field that keeps the form from being saved, or that a save was refused for, is never out of sight: the fold opens for it.
import { plan } from '@core';
import { Band, Disclosure, Drawing, NumberField, RowNote, Select, SettingGroup, SettingRow, Stack, SubSection, Why, artHelpers, byLocale, useStrings, type ModelChooserProps } from '@kit';
import { useState } from 'react';
import type { DelegatedHere, LeadCap, ModelRow, Workers } from '../data';
import { pageFaq } from '../faq';
import { helpersMain, helpersPick, helpersSecond, PARALLEL_MAX, workersBackend, workersFormOf, type RoutingForm, type WorkersForm } from '../logic';
import { specOf, type BotChooser, type ModelNames } from '../model-adapters';
import strings from '../strings.en.json';
import { TooOldLine } from './AgentTooOld';
import { HelperFollow } from './HelperFollow';
import { HelperAgents, HelperLevel, helperThink, PerTask, SecondModel, nameOf, type HelperAgentsProps, type RoutingProblem } from './HelperModels';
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

/** A few things as one list, each language with its own commas and its own "and". */
const listOf = byLocale((locale) => new Intl.ListFormat(locale, { type: 'conjunction' }));

/** The fields a refused save can name that say it themselves; any other refusal is about the model. */
const THINKING = ['worker_thinking', 'worker_delegated_effort'];
const PARALLEL = ['parallel_helpers', 'max_parallel_helpers'];

export function WorkersSettings({ bot, chooser, names, realm, cap, leave, base, levelAlone, form, onChange, disabled, refusal, refusedField = '', models, routing, onRouting, routingProblem, agents, plans }: Props) {
  const t = useStrings(strings);
  const { byId } = pageFaq(t);
  const [opened, setOpened] = useState(false);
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
  const pick = (spec: string) => {
    onChange(helpersPick(form, spec));
    // One model picked for all of them: no longer one per task.
    if (routing.mode === 'auto') onRouting({ ...routing, mode: 'off' });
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
  const agentsStop = form.llm && !agents.anyAgent && agents.picked.length === 0;
  const mustSee = parallelRefused || agentsStop || routingProblem !== undefined;
  const inside = base.parallel !== undefined && (form.pMode !== '' || form.pMax !== null);
  // What is set in the fold, in a few words, so nobody has to open it to know.
  const set = [
    ...(!following && mode !== 'off' ? [t('helpers.set.perTask')] : []),
    ...(!following && helpersSecond(form) !== null ? [t('helpers.set.second')] : []),
    ...(form.llm && !agents.anyAgent ? [t('helpers.set.agents')] : []),
    ...(inside ? [t('helpers.set.inside')] : []),
  ];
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

  return (
    <>
      <Drawing art={artHelpers} />
      <SubSection title={t('helpers.which')}>
        <Stack gap={3}>
          {form.follow !== undefined && <HelperFollow access model={bot.model} combined={bot.combined} follow={form.follow} onFollow={setFollow} isDisabled={disabled} />}
          {!following && base.options && (
            <ModelSettings
              chooser={chooser}
              value={perTask ? '' : main}
              names={names}
              realm={realm}
              cap={cap}
              onPick={(c) => pick(specOf(c))}
              isDisabled={disabled}
              leave={leave}
              restore={null}
              think={perTask ? null : helperThink(think)}
              helpers={{ unset: !perTask ? t('helpers.aiPage') : routing.light.model === '' || routing.heavy.model === '' ? t('helpers.nowRouting') : t('helpers.perTask', { easy: nameOf(models, routing.light.model), hard: nameOf(models, routing.heavy.model) }) }}
            />
          )}
          {base.options && following && levelAlone && base.follows === true && <HelperLevel {...think} />}
          {/* One band, never two: why a save was refused, or that this computer's agent is too old to choose here. */}
          {(modelRefused || tooOld) && <Band tone={modelRefused ? 'danger' : undefined} size="table" /* noDetails: the words come from the refusal's code and details (workersRefusalKey); the agent's own text is not shown */>{modelRefused ? refusal : <TooOldLine computerId={chooser.computer?.id ?? ''} name={chooser.computer?.name}>{t('model.helperLegacy')}</TooOldLine>}</Band>}
          <RowNote>{t(following ? 'helpers.cheaper' : 'helpers.cheaperPick')}</RowNote>
          {/* In view, never behind the question below: a change is for new helpers, and those at work keep what they have. */}
          {!(following && base.follows === true) && <RowNote>{t('workers.applies')}</RowNote>}
        </Stack>
      </SubSection>
      <Disclosure title={t('experts.title')} description={set.length === 0 ? t('experts.none') : t('experts.set', { list: listOf().format(set) })} isExpanded={opened || mustSee} onExpandedChange={setOpened}>
        <Stack gap={3}>
          {following ? (
            <RowNote>{t('helpers.expertsFollow')}</RowNote>
          ) : base.options && (
            <SettingGroup variant="field" title={t('helpers.x.model')}>
              <PerTask form={{ ...routing, mode }} onChange={setRouting} models={models} disabled={disabled} problem={routingProblem} suggest={workersBackend(form) === 'llm'} />
              <SecondModel form={form} onChange={choose}models={models} plans={planRows.map((spec) => ({ spec, label: planLabel(spec) }))} disabled={disabled} />
            </SettingGroup>
          )}
          {form.llm && (
            <SettingGroup variant="field" title={t('helpers.x.agents')}>
              <HelperAgents {...agents} disabled={disabled} />
            </SettingGroup>
          )}
          {/* How the helpers that one helper starts run (parallel_helpers, max_parallel_helpers). It never limits how many helpers the Bot
              itself starts, so it says whose helpers it is about. Unset is its own choice: the helper decides. */}
          {base.parallel ? (
            <SettingGroup variant="field" title={t('workers.parallel.title')}>
              <SettingRow label={t('workers.parallel.mode')} help={t('workers.parallel.applies')}>
                {(ids) => (
                  <Select aria-label={t('workers.parallel.mode')} aria-describedby={ids.helpId} isDisabled={disabled}
                    value={form.pMode === '' ? 'agent' : form.pMode}
                    onChange={(v) => onChange({ ...form, pMode: v === 'agent' ? '' : v })}
                    errorMessage={parallelRefused && refusedField === 'parallel_helpers' ? refusal : undefined}
                    options={[
                      { value: 'agent', label: t('workers.parallel.agent') },
                      { value: 'auto', label: t('workers.parallel.auto') },
                      { value: 'off', label: t('workers.parallel.off') },
                    ]} />
                )}
              </SettingRow>
              {/* One at a time: the limit is kept, unused, and not offered. */}
              {form.pMode !== 'off' && (
                <SettingRow label={t('workers.parallel.max')} help={t('workers.parallel.max.help')}>
                  {(ids) => (
                    <NumberField aria-label={t('workers.parallel.max')} aria-describedby={ids.helpId} isDisabled={disabled} minValue={0} maxValue={PARALLEL_MAX} step={1}
                      placeholder={t('workers.parallel.max.empty')}
                      errorMessage={parallelRefused && refusedField === 'max_parallel_helpers' ? refusal : undefined}
                      value={form.pMax ?? Number.NaN}
                      onChange={(v) => onChange({ ...form, pMax: Number.isNaN(v) ? null : v })} />
                  )}
                </SettingRow>
              )}
            </SettingGroup>
          ) : (
            <Band size="table">{t('workers.parallel.unknown')}</Band>
          )}
        </Stack>
      </Disclosure>
      {why}
    </>
  );
}
