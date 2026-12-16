// The language in This browser: the same list as the top bar's language button (kit LanguageMenu). The choice is
// kept on this device and the page reloads in it; nothing is sent.
import { LanguageMenu, SettingRow, chooseLanguage, languageChangeReloads, useStrings } from '@kit';
import strings from '../strings.en.json';

/** Per-browser display language selector row. */
export function LanguageRow() {
  const t = useStrings(strings);
  return (
    <SettingRow label={t('lang.label')} help={t(languageChangeReloads() ? 'lang.helpReloads' : 'lang.help')}>
      <LanguageMenu onChange={chooseLanguage} />
    </SettingRow>
  );
}
