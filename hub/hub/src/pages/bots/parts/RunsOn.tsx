// Runs on: what the Bot's own conversation runs on. Hoody AI models (Hoody's own loop on the Bot's model, the default) or
// Claude Code on the Bot's computer (the Bot's own instructions and tools, thinking off, on that computer's Claude Code
// sign-in), with Claude Code's model there. Settings > Runs on and New Bot draw the same fields; the caller holds the form,
// saves it and says what the agent did with it. The choice is offered only where the computer's agent lists bot_backend: an
// older agent would drop the field and run the Bot on Hoody AI models, so there the control stays off and says why.
import type { agent } from '@core';
import { Band, SegmentedControl, Select, SettingGroup, SettingRow, TextButton, TextField, useStrings, type Option } from '@kit';
import { useState } from 'react';
import type { Lead, LeadBackend, LeadCap } from '../data';
import type { LeadForm } from '../logic';
import strings from '../strings.en.json';

/** The Select value of "another model id" (a Claude model id never holds a ':', so it never collides with one). */
const OTHER = ':other';
/** A model as the agent's Bot routes take it (providers.ClaudeCodeModel): an id of letters, digits, '.', '_', '-', '[', ']', or the
 *  same with the `anthropic/` or `claude-code/` prefix the agent also takes and stores. */
const ID_RE = /^(?:anthropic\/|claude-code\/(?:anthropic\/)?)?[a-z0-9][a-z0-9._[\]-]{0,99}$/i;

/** Whether a typed Claude model is one the agent could take ('' = the default). */
export const claudeModelOk = (model: string): boolean => model.trim() === '' || ID_RE.test(model.trim());

interface Props {
  form: LeadForm;
  onChange: (f: LeadForm) => void;
  /** The form is held (an agent too old, a read not answered yet, a save running, no right to edit). */
  disabled: boolean;
  /** Whether the computer's agent lists bot_backend: undefined while unknown, null after a failed read, false for an older agent. */
  cap: LeadCap;
  /** Ask the capability read again (offered after a failed read). */
  onRetryCap?: () => void;
  /** Claude Code on the Bot's computer: undefined while unread, null after a failed read. */
  claude: agent.ClaudeSet | null | undefined;
  /** The computer the Bot runs on, by name; '' while none is chosen (New Bot). */
  computer: string;
  /** The field a refused save named, with its words. */
  refused?: { field: 'backend' | 'model' | 'other'; text: string };
}

/** The words under the choice while it cannot be made: an older agent, or a capability read not answered. */
function capWhy(t: ReturnType<typeof useStrings<typeof strings>>, cap: LeadCap, computer: string): string | undefined {
  if (computer === '') return t('runs.needComputer');
  if (cap === false) return t('runs.needsUpdate', { computer });
  if (cap === null) return t('runs.capFailed', { computer });
  if (cap === undefined) return t('runs.capUnknown', { computer });
  return undefined;
}

export function RunsOnFields({ form, onChange, disabled, cap, claude, computer, refused }: Props) {
  const t = useStrings(strings);
  const held = form.model.trim();
  const listed = claude?.models ?? [];
  // The models Claude Code takes on that computer (its aliases included), the held one kept when unlisted, then any other id.
  const options: Option[] = [{ value: '', label: t('runs.model.default') }, ...listed.map((m) => ({ value: m.id, label: m.label }))];
  if (held && !options.some((o) => o.value === held)) options.push({ value: held, label: held });
  options.push({ value: OTHER, label: t('runs.model.other') });
  // "Another model id" shows its field until a listed model is picked again.
  const [other, setOther] = useState(false);
  const why = capWhy(t, cap, computer);
  const off = disabled || cap !== true;
  const badId = other && !claudeModelOk(form.model);
  return (
    <>
      <SettingRow label={t('runs.on')} help={why ?? t(`runs.on.${form.backend}.help`, { computer })}>
        {(ids) => (
          <SegmentedControl<LeadBackend>
            label={t('runs.on')}
            aria-describedby={ids.helpId}
            isDisabled={off}
            value={form.backend}
            onChange={(backend) => onChange({ ...form, backend })}
            items={(['llm', 'acp'] as const).map((b) => ({ id: b, label: t(`runs.on.${b}`) }))}
          />
        )}
      </SettingRow>
      {form.backend === 'acp' && (
        <SettingRow label={t('runs.model')} help={claude === null ? t('runs.model.read') : t('runs.model.help')}>
          {(ids) => (
            <Select
              aria-label={t('runs.model')}
              aria-describedby={ids.helpId}
              options={options}
              value={other ? OTHER : held}
              isDisabled={off}
              errorMessage={refused?.field === 'model' && !other ? refused.text : undefined}
              onChange={(v) => {
                if (v === OTHER) {
                  setOther(true);
                  return;
                }
                setOther(false);
                onChange({ ...form, model: v });
              }}
            />
          )}
        </SettingRow>
      )}
      {form.backend === 'acp' && other && (
        <SettingRow label={t('runs.model.id')} help={t('runs.model.idHelp')}>
          {(ids) => (
            <TextField
              aria-label={t('runs.model.id')}
              aria-describedby={ids.helpId}
              value={form.model}
              onChange={(model) => onChange({ ...form, model })}
              isDisabled={off}
              errorMessage={badId ? t('runs.model.badId') : refused?.field === 'model' ? refused.text : undefined}
            />
          )}
        </SettingRow>
      )}
    </>
  );
}

/** A failed capability read, with its Check again: never read as "too old" nor left saying it is still checking. */
export function RunsOnCapFailed({ cap, computer, onRetry }: { cap: LeadCap; computer: string; onRetry?: () => void }) {
  const t = useStrings(strings);
  if (cap !== null || computer === '') return null;
  return (
    <Band tone="warn" size="table" actions={onRetry ? <TextButton onPress={onRetry}>{t('runs.capRetry')}</TextButton> : undefined} /* noDetails: the /version read failed; the words say what is not known and Check again asks it again */>
      {t('runs.capFailed', { computer })}
    </Band>
  );
}

/** What running on Claude Code takes, said while it is chosen: installed and logged in on that computer, on the owner's own
 *  Claude plan or key, thinking off. Claude Code's own read of that computer adds what is missing there now. */
export function RunsOnNeeds({ claude, computer }: { claude: agent.ClaudeSet | null | undefined; computer: string }) {
  const t = useStrings(strings);
  const state = claude?.state;
  const missing = state === 'absent' ? t('runs.needs.absent', { computer }) : state === 'setup' ? t('runs.needs.setup', { computer }) : undefined;
  return (
    <Band tone={missing ? 'warn' : 'neutral'} size="table" /* noDetails: nothing failed or was sent; the words say what Claude Code needs on that computer */>
      {missing && (
        <>
          {missing}{' '}
        </>
      )}
      {t('runs.needs', { computer })}
    </Band>
  );
}

/** Settings > Runs on's body: the fields as one setting group, a refused save attached to it (from the agent's code and details,
 *  never its text), then what Claude Code needs on that computer while it is chosen. */
export function RunsOnSettings(props: Props & { label: string }) {
  const { refused, label, ...fields } = props;
  return (
    <>
      <Band
        tone="danger"
        /* noDetails: the words come from the refusal's code and details (logic.ts leadRefusalKey); the agent's own text is not shown */
        attach={
          <SettingGroup variant="field" label={label}>
            <RunsOnFields {...fields} refused={refused} />
          </SettingGroup>
        }
      >
        {refused && refused.field !== 'model' ? refused.text : undefined}
      </Band>
      <RunsOnCapFailed cap={props.cap} computer={props.computer} {...(props.onRetryCap ? { onRetry: props.onRetryCap } : {})} />
      {props.form.backend === 'acp' && <RunsOnNeeds claude={props.claude} computer={props.computer} />}
    </>
  );
}

/** Whether the form can be sent: a model id the form sends must be one the agent could take. A model the Bot already holds is not
 *  sent again (leadPatch), so it is never judged here: the agent took and stored it. `base`: what the Bot holds (none: New Bot). */
export const runsOnProblem = (f: LeadForm, base?: Lead): 'badId' | undefined =>
  f.backend === 'acp' && f.model.trim() !== (base?.delegatedModel ?? '') && !claudeModelOk(f.model) ? 'badId' : undefined;
