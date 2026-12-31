// Settings > Files: what the Bot takes from its owner, and how much. Rows in the one form for settings (kit SettingsForm).
//
// Contract:
//   - The file types stand under "Accept files from me" and only while it is on; turned off, the Bot keeps them as they were.
//   - The agent holds the two sizes in bytes and counts them in 1024s: 10 MB here is 10 × 1024 × 1024 bytes. A size nobody edits is
//     sent back to the byte, also one that is no round number of MB.
//   - The numbers and the rare picture question are folded. The fold opens for a number that keeps Save off.
import { MoreSettings, NumberField, Select, SettingGroup, SettingRow, SettingSwitch, byLocale, formatBinaryBytes, formatBytes, formatNumber, useStrings } from '@kit';
import { FILE_LIMITS, OWNER_KINDS, fileLimitsFit, type FilePolicy, type FileUsage } from '../files.logic';
import strings from '../strings.en.json';

const utcDate = byLocale((locale) => new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' }));
const MB = 1024 * 1024;
const limits = ['max_file_bytes', 'max_files_per_message', 'retention_days', 'max_disk_bytes'] as const;
const isSize = (key: (typeof limits)[number]): boolean => key === 'max_file_bytes' || key === 'max_disk_bytes';
/** The smallest size the field takes, in MB: it shows two decimals. */
const LEAST_MB = 0.01;

/** The bytes for a size typed in MB; `held` while the field only repeats it, rounded to what it shows. */
function bytesOf(mb: number, held: number): number {
  if (!Number.isFinite(mb)) return Number.NaN;
  return Math.abs(mb - Math.max(held / MB, LEAST_MB)) <= LEAST_MB / 2 ? held : Math.round(mb * MB);
}

export function FilesSettings({ policy, saved = policy, disabled, onChange }: { policy: FilePolicy; saved?: FilePolicy; disabled: boolean; onChange: (policy: FilePolicy) => void }) {
  const t = useStrings(strings);
  const allowed = policy.allowed_kinds;
  // A kind only a newer agent knows gets no switch. It stays in the list, so a save sends it back as it was.
  const turn = (kind: string, on: boolean) => onChange({ ...policy, allowed_kinds: on ? [...allowed, kind] : allowed.filter((item) => item !== kind) });
  const pdfOld = !saved.supported_kinds?.includes('pdf');
  const limitWrong = !fileLimitsFit(policy);
  return (
    <>
      <SettingGroup title={t('files.takes')}>
        <SettingSwitch label={t('files.accept')} help={t('files.acceptHelp')} isDisabled={disabled} isSelected={policy.accept_owner} onChange={(accept_owner) => onChange({ ...policy, accept_owner })} />
        {policy.accept_owner && (
          <SettingSwitch dependent label={t('files.any')} help={t('files.anyWarning')} isDisabled={disabled} isSelected={policy.any_type_owner} onChange={(any_type_owner) => onChange({ ...policy, any_type_owner })} />
        )}
      </SettingGroup>
      {policy.accept_owner && (
        <SettingGroup title={t('files.allowed')}>
          {OWNER_KINDS.map((kind) => (kind === 'pdf' ? null
            : <SettingSwitch key={kind} label={t(`files.kind.${kind}`)} isDisabled={disabled} isSelected={allowed.includes(kind)} onChange={(on) => turn(kind, on)} />))}
          <SettingSwitch label={t('files.kind.pdf')} help={t(pdfOld ? 'files.pdfOld' : 'files.pdfHelp')} isDisabled={disabled || pdfOld}
            isSelected={!pdfOld && allowed.includes('pdf')} onChange={(on) => turn('pdf', on)} />
        </SettingGroup>
      )}
      <MoreSettings title={t('files.limits')} description={t('files.experts')} mustSee={limitWrong}>
        <SettingGroup variant="field" label={t('files.limits')}>
          {limits.map((key) => (
            <SettingRow key={key} label={t(`files.setting.${key}`)}>
              {isSize(key) ? (
                <NumberField aria-label={t(`files.setting.${key}`)} unit="MB" isDisabled={disabled} minValue={LEAST_MB} maxValue={FILE_LIMITS[key] / MB} formatOptions={{ maximumFractionDigits: 2 }}
                  value={policy[key] / MB} onChange={(value) => onChange({ ...policy, [key]: bytesOf(value, policy[key]) })} />
              ) : (
                <NumberField aria-label={t(`files.setting.${key}`)} isDisabled={disabled} minValue={1} maxValue={FILE_LIMITS[key]}
                  value={policy[key]} onChange={(value) => onChange({ ...policy, [key]: value })} />
              )}
            </SettingRow>
          ))}
          {/* Under its name: both choices are sentences, and a field beside the name cuts them. */}
          <SettingRow below label={t('files.vision')}>
            <Select aria-label={t('files.vision')} value={policy.vision_fallback} onChange={(vision_fallback) => {
              if (vision_fallback === 'agent' || vision_fallback === 'say') onChange({ ...policy, vision_fallback });
            }} isDisabled={disabled} options={[
              { value: 'agent', label: t('files.visionAgent') },
              { value: 'say', label: t('files.visionSay') },
            ]} />
          </SettingRow>
        </SettingGroup>
      </MoreSettings>
    </>
  );
}

/** What was used: values to read, one row each. */
export function FileUsageFacts({ usage }: { usage: FileUsage }) {
  const t = useStrings(strings);
  return (
    <SettingGroup title={t('files.usage')}>
      <SettingRow label={t('files.usageDisk')}>{t('files.usageDiskValue', { used: formatBinaryBytes(usage.diskBytes), total: formatBinaryBytes(usage.diskMaxBytes) })}</SettingRow>
      <SettingRow label={t('files.usageFiles')}>{formatNumber(usage.filesToday)}</SettingRow>
      <SettingRow label={t('files.usageBytes')}>{formatBytes(usage.bytesToday)}</SettingRow>
      <SettingRow label={t('files.usageVision')}>{formatNumber(usage.visionTurnsToday)}</SettingRow>
      <SettingRow label={t('files.usageDay')}>{utcDate().format(new Date(usage.day))}</SettingRow>
    </SettingGroup>
  );
}
