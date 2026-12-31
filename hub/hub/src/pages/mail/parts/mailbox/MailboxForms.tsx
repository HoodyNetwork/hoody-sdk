// The fields of a mailbox's settings, in the Hub's one form for settings: a name, a short help and the control in a row.
// Only fields: what is saved, when, and what is asked before it stays in MailboxSettings.tsx.
import { AccountModelSelect, NumberField, SettingGroup, SettingRow, SettingsForm, SettingSwitch, TextField, useStrings } from '@kit';
import { DateTimePick } from '@kit/pick';
import { hostEnv } from '@core';
import type { ReactNode } from 'react';
import { ONCE_DAYS, type AiFilter, type AutoReply } from '../../logic';
import strings from '../../strings.en.json';
import { Select, WhenField } from '../Choose';

/** How a field gets its name and help: from its row, or its own. */
type Naming = { 'aria-label': string; 'aria-describedby'?: string } | { label: string; description?: string };

/** A field in a row. A terminal's field says its name itself, with its marks (required, disabled) and its help. */
function FieldRow({ label, help, below = false, children }: { label: string; help?: string | undefined; below?: boolean; children: (naming: Naming) => ReactNode }) {
  if (hostEnv().browserPage !== true) return <>{children({ label, ...(help ? { description: help } : {}) })}</>;
  return (
    <SettingRow below={below} label={label} help={help}>
      {(ids) => children({ 'aria-label': label, ...(ids.helpId ? { 'aria-describedby': ids.helpId } : {}) })}
    </SettingRow>
  );
}

/** Name, signature and plus addressing. */
export function IdentityForm({ name, sig, plus, setName, setSig, setPlus, disabled, plusWhy }: {
  name: string; sig: string; plus: boolean;
  setName: (x: string) => void; setSig: (x: string) => void; setPlus: (on: boolean) => void;
  disabled: boolean; /** Why plus addressing cannot be changed, in place of its help. */ plusWhy: string | undefined;
}) {
  const t = useStrings(strings);
  return (
    <SettingsForm>
      <SettingGroup variant="field" label={t('box.identity')}>
        <FieldRow below label={t('box.displayName')} help={t('box.displayNameHelp')}>
          {(naming) => <TextField {...naming} value={name} onChange={setName} isDisabled={disabled} />}
        </FieldRow>
        <FieldRow below label={t('box.signature')}>
          {(naming) => <TextField {...naming} value={sig} onChange={setSig} isDisabled={disabled} multiline rows={4} />}
        </FieldRow>
        <SettingSwitch label={t('box.plus')} help={plusWhy ?? t('guide.plus.body')} isSelected={plus} isDisabled={plusWhy !== undefined} onChange={setPlus} />
      </SettingGroup>
    </SettingsForm>
  );
}

/** The AI filter: its model, then the rules for each direction. */
export function FilterForm({ f, set, disabled, inOff, outOff, outHelp }: {
  f: AiFilter; set: (patch: Partial<AiFilter>) => void; disabled: boolean;
  /** The direction cannot be switched now (the plan, a filter that cannot run, a key that may not send). */
  inOff: boolean; outOff: boolean;
  outHelp: string;
}) {
  const t = useStrings(strings);
  const noModel = f.model === null;
  const off = disabled || noModel;
  // Without a model nothing below can be used: it opens with the model (and stays while something is set).
  const bare = noModel && !f.enabledIn && !f.enabledOut && !f.strict && f.rulesIn === '';
  return (
    <SettingsForm>
      <SettingGroup variant="field" label={t('aifilter.title')}>
        {/* The chooser brings its own name, its help and the line for a list that could not be read. */}
        <div>
          <AccountModelSelect label={t('aifilter.model')} value={f.model} onChange={(m) => set({ model: m })} isDisabled={disabled} description={noModel && !disabled ? t('aifilter.pickFirst') : undefined} />
        </div>
        {bare ? null : (
          <SettingSwitch label={t('aifilter.strict')} help={t('aifilter.strictHelp')} isSelected={f.strict} isDisabled={off} onChange={(on) => set({ strict: on })} />
        )}
      </SettingGroup>
      {bare ? null : (
        <SettingGroup variant="field" label={t('aifilter.in')}>
          <SettingSwitch label={t('aifilter.in')} help={t('aifilter.inHelp')} isSelected={f.enabledIn} isDisabled={off || inOff} onChange={(on) => set({ enabledIn: on })} />
          <FieldRow below label={t('aifilter.rulesIn')} help={t('aifilter.rulesHelp')}>
            {(naming) => <TextField {...naming} value={f.rulesIn} onChange={(x) => set({ rulesIn: x })} multiline rows={4} isDisabled={off} />}
          </FieldRow>
        </SettingGroup>
      )}
      {bare ? null : (
        <SettingGroup variant="field" label={t('aifilter.out')}>
          <SettingSwitch label={t('aifilter.out')} help={outHelp} isSelected={f.enabledOut} isDisabled={off || outOff} onChange={(on) => set({ enabledOut: on })} />
          {f.enabledOut && (
            <FieldRow below label={t('aifilter.rulesOut')}>
              {(naming) => <TextField {...naming} value={f.rulesOut} onChange={(x) => set({ rulesOut: x })} multiline rows={4} isDisabled={off} />}
            </FieldRow>
          )}
        </SettingGroup>
      )}
    </SettingsForm>
  );
}

/** A moment in a row; a terminal's own field brings its name itself. */
function WhenRow({ label, help, error, value, onChange, isDisabled }: { label: string; help: string; error?: string | undefined; value: number | null; onChange: (ms: number | null) => void; isDisabled: boolean }) {
  if (hostEnv().browserPage !== true) return <WhenField label={label} description={help} errorMessage={error} value={value} onChange={onChange} isDisabled={isDisabled} />;
  return (
    <SettingRow label={label} help={error ? <>{help} <span role="status">{error}</span></> : help}>
      {(ids) => <DateTimePick label={label} aria-describedby={ids.helpId} isInvalid={error !== undefined} value={value} onChange={onChange} isDisabled={isDisabled} canClear />}
    </SettingRow>
  );
}

/** The automatic answer: the switch, and with it the message and when it is sent. */
export function AutoReplyForm({ a, set, disabled, onOff, onHelp, open, badRange }: {
  a: AutoReply; set: (patch: Partial<AutoReply>) => void; disabled: boolean;
  /** It cannot be switched on now; `onHelp` says why. */
  onOff: boolean; onHelp: string;
  /** The message and its times stand open. */
  open: boolean; badRange: boolean;
}) {
  const t = useStrings(strings);
  return (
    <SettingsForm>
      <SettingGroup variant="field" label={t('ar.title')}>
        <SettingSwitch label={t('ar.on')} help={onHelp} isSelected={a.enabled} isDisabled={disabled || onOff} onChange={(on) => set({ enabled: on })} />
        {open && (
          <FieldRow below label={t('compose.subject')}>
            {(naming) => <TextField {...naming} value={a.subject} onChange={(x) => set({ subject: x })} isDisabled={disabled} isRequired />}
          </FieldRow>
        )}
        {open && (
          <FieldRow below label={t('ar.message')}>
            {(naming) => <TextField {...naming} value={a.body} onChange={(x) => set({ body: x })} multiline rows={5} isDisabled={disabled} isRequired />}
          </FieldRow>
        )}
      </SettingGroup>
      {open && (
        <SettingGroup variant="field" title={t('ar.when')}>
          <WhenRow label={t('ar.starts')} help={t('ar.startsHelp')} value={a.startsAt} onChange={(x) => set({ startsAt: x })} isDisabled={disabled} />
          <WhenRow label={t('ar.ends')} help={t('ar.endsHelp')} error={badRange ? t('ar.badRange') : undefined} value={a.endsAt} onChange={(x) => set({ endsAt: x })} isDisabled={disabled} />
          <FieldRow label={t('ar.once')}>
            {(naming) => <NumberField {...naming} value={a.onceDays} onChange={(x) => set({ onceDays: x })} minValue={ONCE_DAYS.min} maxValue={ONCE_DAYS.max} isDisabled={disabled} />}
          </FieldRow>
        </SettingGroup>
      )}
    </SettingsForm>
  );
}

interface Days { readonly value: string; readonly options: readonly { value: string; label: string }[]; readonly onChange: (x: string) => void }

/** How long mail and Trash are kept. Each choice is saved at once by the page. */
export function KeepForm({ keep, trash, keepHelp, disabled }: { keep: Days; trash: Days; keepHelp: string | undefined; disabled: boolean }) {
  const t = useStrings(strings);
  return (
    <SettingsForm>
      <SettingGroup variant="field" label={t('box.data')}>
        <FieldRow label={t('box.retention')} help={keepHelp}>
          {(naming) => <Select letters={false} {...naming} isDisabled={disabled} value={keep.value} options={keep.options} onChange={keep.onChange} />}
        </FieldRow>
        <FieldRow label={t('box.trashDays')}>
          {(naming) => <Select letters={false} {...naming} isDisabled={disabled} value={trash.value} options={trash.options} onChange={trash.onChange} />}
        </FieldRow>
      </SettingGroup>
    </SettingsForm>
  );
}
