// Agent sign-in lifetime: how many days an agent stays signed in from this browser. Kept in this browser only; the
// section's save footer saves or discards edits.
import { hostEnv } from '@core';
import { Row, RowNote, SettingGroup, SettingRow, TextField, useStrings } from '@kit';
import strings from '../strings.en.json';

export interface AgentSectionProps {
  value: string;
  onChange: (v: string) => void;
  error?: string;
}

/** Narrow day-count input with days unit for per-browser agent sign-in lifetime. */
export function AgentSection({ value, onChange, error }: AgentSectionProps) {
  const t = useStrings(strings);
  const web = hostEnv().browserPage === true;
  if (web) {
    return (
      <SettingGroup variant="field">
        {/* Both facts stand under the label: the narrow day field has no room for a description of its own. */}
        <SettingRow label={t('ag.row')} help={`${t('ag.rowHelp')} ${t('ag.help')}`}>
          <Row gap={2} align="center">
            <TextField
              aria-label={t('ag.days')}
              width="xs"
              inputMode="numeric"
              maxLength={3}
              mono
              value={value}
              onChange={onChange}
              errorMessage={error}
            />
            <RowNote>{t('ag.daysUnit')}</RowNote>
          </Row>
        </SettingRow>
      </SettingGroup>
    );
  }
  return (
    <SettingRow label={t('ag.row')} help={t('ag.rowHelp')}>
      <TextField
        aria-label={t('ag.days')}
        description={t('ag.help')}
        inputMode="numeric"
        maxLength={3}
        mono
        value={value}
        onChange={onChange}
        errorMessage={error}
      />
    </SettingRow>
  );
}
