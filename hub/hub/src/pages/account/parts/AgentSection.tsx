// Agent sign-in lifetime: how many days an agent stays signed in from this browser. Kept in this browser only; the
// section's save footer saves or discards edits.
import { hostEnv } from '@core';
import { Row, SettingGroup, SettingRow, TextField, useStrings } from '@kit';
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
        {/* The card's line says whose sign-ins these are (ag.rowHelp, view.tsx); the numbers stand under the label, as the
            narrow day field has no room for a description of its own. */}
        <SettingRow label={t('ag.row')} help={t('ag.help')}>
          <Row justify="end">
            <TextField
              aria-label={t('ag.days')}
              width="xs"
              inputMode="numeric"
              maxLength={3}
              mono
              suffix={t('ag.daysUnit')}
              value={value}
              onChange={onChange}
              errorMessage={error}
            />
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
