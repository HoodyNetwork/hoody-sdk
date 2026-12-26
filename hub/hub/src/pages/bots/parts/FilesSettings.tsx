import { Disclosure, Facts, NumberField, Select, SettingGroup, SettingRow, SettingSwitch, byLocale, formatBytes, formatNumber, useStrings } from '@kit';
import { useState } from 'react';
import { DISK_MAX, FILE_COUNT, FILE_MAX, OWNER_KINDS, type FilePolicy, type FileUsage } from '../files.logic';
import strings from '../strings.en.json';

const utcDate = byLocale((locale) => new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' }));
const limits = ['max_file_bytes', 'max_files_per_message', 'retention_days', 'max_disk_bytes'] as const;
/** The agent's own caps: it refuses a save above them, so a field never takes more. */
const LIMIT_MAX: Record<(typeof limits)[number], number> = { max_file_bytes: FILE_MAX, max_files_per_message: FILE_COUNT, retention_days: 90, max_disk_bytes: DISK_MAX };

export function FilesSettings({ policy, disabled, onChange }: { policy: FilePolicy; disabled: boolean; onChange: (policy: FilePolicy) => void }) {
  const t = useStrings(strings);
  const [opened, setOpened] = useState(false);
  const limitWrong = limits.some((key) => !Number.isSafeInteger(policy[key]) || policy[key] < 1 || policy[key] > LIMIT_MAX[key]);
  return (
    <>
      <SettingGroup>
        <SettingSwitch label={t('files.accept')} help={t('files.acceptHelp')} isDisabled={disabled} isSelected={policy.accept_owner} onChange={(accept_owner) => onChange({ ...policy, accept_owner })} />
        <SettingSwitch label={t('files.any')} help={t('files.anyWarning')} isDisabled={disabled} isSelected={policy.any_type_owner} onChange={(any_type_owner) => onChange({ ...policy, any_type_owner })} />
      </SettingGroup>
      <SettingGroup title={t('files.allowed')}>
        {OWNER_KINDS.map((kind) => (
          <SettingSwitch key={kind} label={t(`files.kind.${kind}`)} isDisabled={disabled} isSelected={policy.allowed_kinds.includes(kind)}
            onChange={(enabled) => onChange({
              ...policy, allowed_kinds: OWNER_KINDS.filter((item) => item === kind ? enabled : policy.allowed_kinds.includes(item)),
            })} />
        ))}
      </SettingGroup>
      {/* Caps and the rare picture question: folded, and opened by itself while a number in it keeps Save off. */}
      <Disclosure title={t('experts.title')} description={t('files.experts')} isExpanded={opened || limitWrong} onExpandedChange={setOpened}>
        <SettingGroup label={t('files.limits')}>
          {limits.map((key) => (
            // The agent counts sizes in bytes; the line under each says the same size as a person reads it.
            <SettingRow key={key} label={t(`files.setting.${key}`)} help={key.endsWith('_bytes') && Number.isFinite(policy[key]) ? t('files.sizeIs', { size: formatBytes(policy[key]) }) : undefined}>
              {(ids) => (
                <NumberField aria-label={t(`files.setting.${key}`)} aria-describedby={ids.helpId} isDisabled={disabled} minValue={1}
                  maxValue={LIMIT_MAX[key]}
                  value={policy[key]} onChange={(value) => onChange({ ...policy, [key]: value })} />
              )}
            </SettingRow>
          ))}
          {/* Its own label above it: the longer choice needs the row's whole width in a terminal. */}
          <Select label={t('files.vision')} value={policy.vision_fallback} onChange={(vision_fallback) => {
            if (vision_fallback === 'agent' || vision_fallback === 'say') onChange({ ...policy, vision_fallback });
          }} isDisabled={disabled} options={[
            { value: 'agent', label: t('files.visionAgent') },
            { value: 'say', label: t('files.visionSay') },
          ]} />
        </SettingGroup>
      </Disclosure>
    </>
  );
}

export function FileUsageFacts({ usage }: { usage: FileUsage }) {
  const t = useStrings(strings);
  return (
    <SettingGroup title={t('files.usage')}>
      <Facts label={t('files.usage')} columns={2} items={[
        { label: t('files.usageDay'), value: utcDate().format(new Date(usage.day)) },
        { label: t('files.usageFiles'), value: formatNumber(usage.filesToday) },
        { label: t('files.usageBytes'), value: formatBytes(usage.bytesToday) },
        { label: t('files.usageDisk'), value: t('files.usageDiskValue', { used: formatBytes(usage.diskBytes), total: formatBytes(usage.diskMaxBytes) }) },
        { label: t('files.usageVision'), value: formatNumber(usage.visionTurnsToday) },
      ]} />
    </SettingGroup>
  );
}
