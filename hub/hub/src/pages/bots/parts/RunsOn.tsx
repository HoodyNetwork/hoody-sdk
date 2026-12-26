// Membership details. Only the model chooser changes the conversation provider.
import { Band, type ModelChooserProps, Select, SettingGroup, SettingRow, TextButton, TextField, useStrings, type Option } from '@kit';
import { useState, type ReactNode } from 'react';
import type { DelegatedHere, Lead, LeadCap } from '../data';
import { formAgentOf, type LeadForm } from '../logic';
import strings from '../strings.en.json';
import { TooOldLine } from './AgentTooOld';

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
  /** Claude Code on the Bot's computer, with Antigravity beside it when the agent lists it: undefined while unread, null after a failed read. */
  claude: DelegatedHere | null | undefined;
  /** The computer the Bot runs on, by name; '' while none is chosen (New Bot). */
  computer: string;
  /** The field a refused save named, with its words. */
  refused?: { field: 'backend' | 'model' | 'other'; text: string };
}

type Accounts = NonNullable<ModelChooserProps['accounts']>;
export type Member = NonNullable<Accounts['selected']>;

/**
 * The same scoped status read drives the account cards and their detail fields. Both cards always stand: while the reads run
 * they say so, and where the computer's agent is too old to run a Bot on them (`cap` false) or does not know Antigravity
 * (its answer names none) they say that. `cap` null (the read failed): both say Check again, and a press asks again. `cap` has no
 * default: one that is not read yet (undefined) must not pass for a yes.
 */
export function botAccounts(here: DelegatedHere | null | undefined, selected: Member | undefined, onChoose: (member: Member) => void, cap: LeadCap, retryCap?: () => void): Accounts {
  if (cap === false) return { claude: 'unavailable', antigravity: 'unavailable' };
  if (cap === null) return { claude: 'unknown', antigravity: 'unknown', ...(retryCap ? { recheck: retryCap } : {}) };
  if (cap === undefined || here === undefined) return { selected, claude: 'checking', antigravity: 'checking', onChoose };
  const agy = here?.agy;
  return {
    selected,
    claude: here?.state === 'absent' ? 'setup' : here?.state === 'setup' && here.login !== 'in' ? 'signedOut' : here?.state ?? 'unknown',
    antigravity: agy?.signedOut ? 'signedOut' : agy?.state === 'absent' ? 'setup' : agy?.state ?? (here === null || selected === 'antigravity' ? 'unknown' : 'unavailable'),
    onChoose,
  };
}

export function selectAccount(f: LeadForm, c: Member): LeadForm {
  const agy = c === 'antigravity';
  const same = (formAgentOf(f) === 'antigravity') === agy;
  return { backend: 'acp', model: same ? f.model : '', ...(agy ? { agent: 'antigravity' as const } : {}) };
}

export function RunsOnFields({ form, onChange, disabled, cap, claude, refused }: Props) {
  const t = useStrings(strings);
  const choice = form.backend === 'acp' && formAgentOf(form) === 'antigravity' ? 'agy' : form.backend;
  // "Another model id" shows its field until a listed model is picked again.
  const [other, setOther] = useState(() => choice === 'acp' && !claudeModelOk(form.model));
  const held = form.model.trim();
  const listed = claude?.models ?? [];
  // The models Claude Code takes on that computer (its aliases included), the held one kept when unlisted, then any other id.
  const options: Option[] = [{ value: '', label: t('runs.model.default') }, ...listed.map((m) => ({ value: m.id, label: m.label }))];
  if (held && !options.some((o) => o.value === held)) options.push({ value: held, label: held });
  options.push({ value: OTHER, label: t('runs.model.other') });
  const off = disabled || cap !== true;
  const badId = other && !claudeModelOk(form.model);
  return (
    <>
      {choice === 'agy' && <AgyFields {...{ form, onChange, claude, refused, off }} />}
      {choice === 'acp' && (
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
      {choice === 'acp' && other && (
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

/** Runs on Antigravity: its model from the list the computer's agent reads from Antigravity (no typed id: Antigravity names its
 *  own models), the held one kept when unlisted. */
function AgyFields({ form, onChange, claude, refused, off }: Pick<Props, 'form' | 'onChange' | 'claude' | 'refused'> & { off: boolean }) {
  const t = useStrings(strings);
  const held = form.model.trim();
  const models = claude?.agy?.models;
  const options: Option[] = [{ value: '', label: t('runs.agy.model.default') }, ...(models ?? []).map((m) => ({ value: m.id, label: m.label }))];
  if (held && !options.some((o) => o.value === held)) options.push({ value: held, label: held });
  return (
    <SettingRow label={t('runs.agy.model')} help={claude === null || (claude && claude.agy && claude.agy.state !== 'absent' && models === null) ? t('runs.agy.model.read') : t('runs.agy.model.help')}>
      {(ids) => (
        <Select
          aria-label={t('runs.agy.model')}
          aria-describedby={ids.helpId}
          options={options}
          value={held}
          isDisabled={off}
          errorMessage={refused?.field === 'model' ? refused.text : undefined}
          onChange={(model) => onChange({ ...form, model })}
        />
      )}
    </SettingRow>
  );
}

/** A failed capability read, with its Check again: never read as "too old" nor left saying it is still checking. */
export function RunsOnCapFailed({ cap, computer, computerId, onRetry }: { cap: LeadCap; computer: string; computerId: string | undefined; onRetry?: () => void }) {
  const t = useStrings(strings);
  if (cap === false && computer) return <Band size="table"><TooOldLine computerId={computerId ?? ''} name={computer} needs="bot_backend" {...(onRetry ? { onReady: onRetry } : {})}>{t('model.membersOld', { computer })}</TooOldLine></Band>;
  if (cap !== null || computer === '') return null;
  return (
    <Band tone="warn" size="table" actions={onRetry ? <TextButton onPress={onRetry}>{t('runs.capRetry')}</TextButton> : undefined} /* noDetails: the /version read failed; the words say what is not known and Check again asks it again */>
      {t('runs.capFailed', { computer })}
    </Band>
  );
}

export function RunsOnNeeds({ claude, computer, agy = false }: Pick<Props, 'claude' | 'computer'> & { agy?: boolean }) {
  const t = useStrings(strings);
  const state = agy ? claude?.agy?.state : claude?.state;
  if (agy && claude?.agy?.signedOut) return <Band size="table">{t('model.signIn', { computer })}</Band>;
  if (state === 'absent' || state === 'setup') return <Band size="table">{t('model.accountMissing')}</Band>;
  return null;
}

/** Settings > Runs on's body: the fields as one setting group, a refused save attached to it (from the agent's code and details,
 *  never its text), then what Claude Code needs on that computer while it is chosen. */
export function RunsOnSettings(props: Props & { label: string; sideRow?: ReactNode }) {
  const { refused, label, sideRow, ...fields } = props;
  return (
    <>
      <Band
        tone="danger"
        /* noDetails: the words come from the refusal's code and details (logic.ts leadRefusalKey); the agent's own text is not shown */
        attach={
          <SettingGroup variant="field" label={label}>
            <RunsOnFields {...fields} refused={refused} />
            {sideRow}
          </SettingGroup>
        }
      >
        {refused && refused.field !== 'model' ? refused.text : undefined}
      </Band>
    </>
  );
}

/** Whether the form can be sent: a model id the form sends must be one the agent could take. A model the Bot already holds is not
 *  sent again (leadPatch), so it is never judged here: the agent took and stored it. `base`: what the Bot holds (none: New Bot). */
export const runsOnProblem = (f: LeadForm, base?: Lead): 'badId' | undefined =>
  f.backend === 'acp' && formAgentOf(f) === 'claude' && f.model.trim() !== (base?.delegatedModel ?? '') && !claudeModelOk(f.model) ? 'badId' : undefined;
