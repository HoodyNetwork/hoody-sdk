// Settings > Helpers. Which helpers the Bot hands work to: Hoody models, Claude Code, or both, and which one new helpers run on.
// The form is the page's (the footer saves it with the Bot's other settings, fenced by the Bot's uid and revision); this part draws the fields
// as three setting groups (who may work, Hoody models, Claude Code) and says what the agent will do with the choice before it is saved.
import { Band, Button, ModelChooser, type ModelChooserProps, NumberField, Select, SettingGroup, SettingRow, SettingSwitch, Why, useStrings } from '@kit';
import { useState, type ComponentProps } from 'react';
import { providers } from '@core';
import type { BotChooser } from '../model-adapters';
import { botAccounts, type Member } from './RunsOn';
import type { Workers, DelegatedHere } from '../data';
import { pageFaq } from '../faq';
import { formAgentOf, PARALLEL_MAX, workersBackend, workersProblem, type WorkersForm } from '../logic';
import strings from '../strings.en.json';
import { ClaudeHelpers, HelperModelPick, HoodyHelpers } from './HelperModels';

interface Props {
  chooser?: BotChooser;
  accountsHere?: DelegatedHere | null;
  accountRealm?: string | null;
  leave?: ModelChooserProps['leave'];
  /** Whether the agent reports a policy at all. */
  known: boolean;
  /** What the Bot holds (as this form last knew it): the revoke note compares the form with it. */
  base: Workers;
  form: WorkersForm;
  onChange: (f: WorkersForm) => void;
  disabled: boolean;
  /** The words for a refused save (from the agent's code and details). */
  refusal: string | undefined;
  /** The helper-option field a refused save named: the refusal is drawn under the group that holds it, and on the field itself. */
  refusedField?: string;
  /** What Hoody-model helpers run on, Routing and the agents a task may name (drawn while Hoody models are allowed). */
  hoody: Omit<ComponentProps<typeof HoodyHelpers>, 'disabled'>;
  /** Claude Code's models on the Bot's computer (undefined while unread, null after a failed read). */
  claudeModels: ComponentProps<typeof ClaudeHelpers>['models'];
  /** Antigravity on the Bot's computer, when its agent lists it: its models (undefined while unread, null when not read yet or after
   *  a failed read). Absent: only Claude Code is offered (and nothing about Antigravity is drawn unless the Bot already holds it). */
  agy?: { models: ComponentProps<typeof ClaudeHelpers>['models']; state?: 'ready' | 'setup' | 'unknown' | 'absent'; signedOut?: boolean };
}

type Kind = 'who' | 'llm' | 'acp' | 'par';

/** The group a refused field belongs to; a refusal that names no helper option is about who may work. */
const groupOf = (field: string | undefined): Kind =>
  field === 'worker_model' || field === 'worker_thinking'
    ? 'llm'
    : field === 'worker_delegated_model' || field === 'worker_delegated_effort' || field === 'worker_delegated_agent'
      ? 'acp'
      : field === 'parallel_helpers' || field === 'max_parallel_helpers'
        ? 'par'
        : 'who';

export function WorkersSettings({ known, base, form, onChange, disabled, refusal, refusedField, hoody, claudeModels, agy, chooser, accountsHere, accountRealm, leave }: Props) {
  const t = useStrings(strings);
  const { byId } = pageFaq(t);
  const backend = workersBackend(form);
  const [pick, setPick] = useState<'default' | 'ordinary' | null>(null);
  const member = backend === 'acp' ? formAgentOf(form) : undefined;
  const defaultName = member ? t(`model.member.${member}`) : form.hModel ? hoody.models.find((m) => m.spec === form.hModel)?.label || form.hModel : t('model.helperDefault');

  // Taking Claude Code away while it is what new helpers run on: the agent moves them to Hoody models and keeps the Claude model it holds.
  const revoking = known && base.allowed.includes('acp') && !form.acp;
  // One sentence about a group (a refused save, or a choice that cannot be sent) is a band attached to that group.
  const refusedIn = refusal ? groupOf(refusedField) : undefined;
  const whoSay = refusedIn === 'who' ? refusal : workersProblem(form) !== undefined ? t('workers.none') : undefined;
  // Delegated helpers run Claude Code or, where the computer's agent lists it, Antigravity (one agent for all of them).
  const onAgy = formAgentOf(form) === 'antigravity';
  // Antigravity helpers chosen while the Bot's computer has no ready Antigravity: offered, with what they need (a helper runs on
  // the computer it is sent to, so this one's state does not refuse the choice).
  const agyNeeds = form.acp && onAgy && agy?.state !== undefined && agy.state !== 'ready';
  // Installed there but signed out reads startable (a launch may be tried): with Antigravity picked, the group says it needs a
  // sign-in rather than looking ready. Claude Code helpers hear nothing about it.
  const agySignIn = form.acp && onAgy && agy?.signedOut === true;
  // Another agent: its model and effort are the other agent's ('' = its own default), never carried over.
  const pickAgent = (a: Member) => {
    const next: WorkersForm = { ...form, acp: true, backend: 'acp' };
    if (a !== formAgentOf(form)) {
      next.model = '';
      next.effort = '';
      delete next.modelEntryBad;
      if (a === 'antigravity') next.agent = 'antigravity';
      else delete next.agent;
    }
    onChange(next);
    setPick(null);
  };
  const pickDirect = (spec: string) => {
    onChange({
      ...form,
      llm: true,
      backend: pick === 'ordinary' ? form.backend : 'llm',
      hModel: spec,
      hThinking: spec === form.hModel ? form.hThinking : '',
    });
    setPick(null);
  };
  const setAcp = (v: boolean) => {
    // Turning delegated helpers off discards the model box, and with it a refused entry (Save never waits on a hidden field).
    const next: WorkersForm = { ...form, acp: v };
    if (!v) delete next.modelEntryBad;
    onChange(next);
  };
  // When a saved change applies is said where new helpers' model is chosen: new helpers only, helpers at work keep theirs.
  const helpersHelp = [t('model.helperPolicy'), t('workers.applies')].join(' ');
  if (pick && chooser) {
    // Helper routes take ready provider models only, and never an ensemble. Older agents inherit.
    const ordinary = pick === 'ordinary';
    const rules = providers.rulesFor('default', { inherit: true });
    return (
      <>
        <Button variant="ghost" icon="arrow-left" size="sm" onPress={() => setPick(null)}>{t('model.backHelpers')}</Button>
        {!base.options && <Band size="table">{t('model.helperLegacy')}</Band>}
        <ModelChooser
          id="helper-mc"
          label={t('model.helperModel')}
          catalogue={chooser.catalogue}
          computer={chooser.computer}
          accountRealm={accountRealm}
          accounts={ordinary ? undefined : { ...botAccounts(accountsHere, member, pickAgent), inheritOnly: !base.options }}
          value={member && !ordinary ? '' : form.hModel}
          rules={{ ...rules, eligible: (spec, ev) => !!base.options && rules.eligible(spec, ev) && (providers.readinessOf(ev, spec) === 'needs_key' || hoody.models.some((m) => m.spec === spec && !m.heldOnly)) }}
          fallback={base.options ? chooser.fallback.filter((row) => row.spec === providers.FREE) : []}
          purpose="default"
          leave={leave}
          isDisabled={disabled}
          onChoose={(c) => {
            if (c.kind === 'inherit') pickDirect('');
            else if (base.options && c.kind === 'model' && providers.judge(c, c.spec, chooser.catalogue.evidence, chooser.catalogue.scope, rules).ok) pickDirect(c.spec);
          }}
        />
      </>
    );
  }
  return (
    <>
      {/* A refusal or a choice that cannot be sent is a band attached to the group it is about: the group is described by
          it, and it is a polite status (read with the group), not an alert. */}
      <Band
        tone={refusedIn === 'who' ? 'danger' : 'warn'}
        /* noDetails: the words come from the refusal's code and details (workersRefusalKey), or name a choice the form cannot send; the agent's own text is not shown */
        attach={
          <SettingGroup variant="field" label={t('workers.allow')}>
            <SettingRow label={t('model.helperModel')} help={helpersHelp} actions={
              <Button variant="ghost" size="sm" aria-label={t('model.helperChange')} onPress={() => setPick('default')} isDisabled={!chooser || disabled}>{t('newBot.model.change')}</Button>
            }>
              {defaultName}
            </SettingRow>
            <SettingSwitch label={t('model.helperOrdinary')} help={t('workers.allow.llm.help')}
              isSelected={form.llm} onChange={(v) => onChange({ ...form, llm: v })} isDisabled={disabled || (form.llm && !form.acp)} />
            <SettingSwitch label={t('model.helperAccounts')}
              help={t('model.helperAccountHint')}
              isSelected={form.acp} onChange={setAcp} isDisabled={disabled || (form.acp && !form.llm)} />
            {revoking && <SettingRow label={t('workers.default')} help={base.model !== '' ? [t('workers.revoke'), t('workers.revoke.kept')].join(' ') : t('workers.revoke')} />}
          </SettingGroup>
        }
      >
        {whoSay}
      </Band>
      {(form.acp || refusedIn === 'acp') && <Band
        tone={refusedIn === 'acp' ? 'danger' : 'warn'}
        /* noDetails: the words come from the refusal's code and details (workersRefusalKey); the agent's own text is not shown */
        attach={
          form.acp ? <SettingGroup variant="field" title={t(onAgy ? 'model.member.antigravity' : 'model.member.claude')}>
                <ClaudeHelpers
                  models={onAgy ? (agy ? (agy.state === 'absent' ? [] : agy.models) : null) : claudeModels}
                  value={form.model}
                  // A pick or a taken entry clears a refused one: the box now shows what is saved.
                  onChange={(model) => {
                    const next: WorkersForm = { ...form, model };
                    delete next.modelEntryBad;
                    onChange(next);
                  }}
                  entryBad={form.modelEntryBad === true}
                  onEntryBad={(bad) => {
                    const next: WorkersForm = { ...form };
                    if (bad) next.modelEntryBad = true;
                    else delete next.modelEntryBad;
                    onChange(next);
                  }}
                  disabled={disabled}
                  agy={onAgy}
                  effort={base.options && { value: form.effort, onChange: (effort) => onChange({ ...form, effort }), refused: refusedField === 'worker_delegated_effort' }}
                />
          </SettingGroup> : undefined
        }
      >
        {refusedIn === 'acp' ? refusal : agySignIn ? t('workers.agySignIn') : agyNeeds ? t('workers.agyNeeds') : undefined}
      </Band>}
      {(form.llm || refusedIn === 'llm') && <Band
        tone="danger"
        /* noDetails: the words come from the refusal's code and details (workersRefusalKey); the agent's own text is not shown */
        attach={
          form.llm ? <SettingGroup variant="field" title={t('workers.llm.title')}>
              <HoodyHelpers
                {...hoody}
                disabled={disabled}
                modelPicked={base.options !== undefined && form.hModel !== ''}
                pick={
                  base.options && (
                    <HelperModelPick
                      hideModel={!!chooser && !member}
                      models={hoody.models}
                      onPick={chooser ? () => setPick(member ? 'ordinary' : 'default') : undefined}
                      model={form.hModel}
                      thinking={form.hThinking}
                      onChange={(v) => onChange({ ...form, hModel: v.model, hThinking: v.thinking })}
                      disabled={disabled}
                      refused={refusedField === 'worker_model' ? 'model' : refusedField === 'worker_thinking' ? 'thinking' : undefined}
                    />
                  )
                }
              />
          </SettingGroup> : undefined
        }
      >
        {refusedIn === 'llm' ? refusal : undefined}
      </Band>}
      {/* Helpers inside a task: how the helpers a task's helper starts run (the Bot's parallel_helpers / max_parallel_helpers). Not part of
          who may work: it applies to either kind. Unset is its own choice (the helper's agent decides, and it may say one at a time), so
          it never reads as at the same time. A read that does not carry the setting says so and offers nothing to change. */}
      {base.parallel ? (
        <Band
          tone="danger"
          /* noDetails: the words come from the refusal's code and details (workersRefusalKey); the agent's own text is not shown */
          attach={
            <SettingGroup variant="field" title={t('workers.parallel.title')}>
              <SettingRow label={t('workers.parallel.mode')} help={t('workers.parallel.applies')}>
                {(ids) => (
                  <Select aria-label={t('workers.parallel.mode')} aria-describedby={ids.helpId} isDisabled={disabled} width="md"
                    value={form.pMode === '' ? 'agent' : form.pMode}
                    onChange={(v) => onChange({ ...form, pMode: v === 'agent' ? '' : v })}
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
                    <NumberField aria-label={t('workers.parallel.max')} aria-describedby={ids.helpId} isDisabled={disabled} minValue={0} maxValue={PARALLEL_MAX} step={1} width="xs"
                      placeholder={t('workers.parallel.max.empty')}
                      isInvalid={refusedField === 'max_parallel_helpers' || undefined}
                      value={form.pMax ?? Number.NaN}
                      onChange={(v) => onChange({ ...form, pMax: Number.isNaN(v) ? null : v })} />
                  )}
                </SettingRow>
              )}
            </SettingGroup>
          }
        >
          {refusedIn === 'par' ? refusal : undefined}
        </Band>
      ) : (
        <Band size="table">{t('workers.parallel.unknown')}</Band>
      )}
      <Why question={t('workers.why.q')} faq={{ item: byId.models, label: t('model.more') }}>
        {t('workers.why.a')}
      </Why>
    </>
  );
}
