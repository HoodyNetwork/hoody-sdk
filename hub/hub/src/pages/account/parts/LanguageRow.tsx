// The language in This browser: the same list as the top bar's language button (kit LanguageMenu). The choice is
// kept on this device and the page reloads in it; nothing is sent.
import { hostEnv } from '@core';
import { Button, LanguageMenu, SettingRow, chooseLanguage, hubLanguage, languageChangeReloads, languageName, useStrings } from '@kit';
import languageStrings from '@kit/pickers/LanguageMenu.strings.en.json';
import { createRef, useState } from 'react';
import strings from '../strings.en.json';

/** Per-browser display language selector row. */
export function LanguageRow() {
  const t = useStrings(strings);
  const tl = useStrings(languageStrings);
  const web = hostEnv().browserPage === true;
  // A ref that lives as long as the row. Not useRef: the explanation lint cannot tell its call from text in `anchor`.
  const [button] = useState(() => createRef<HTMLButtonElement>());
  const [open, setOpen] = useState(false);
  const name = languageName(hubLanguage());
  // On the web the button is the row's action, at the row's end as the switch and the button of the rows below it; the
  // menu opens from it. The terminal keeps the menu with its own button in the value column.
  return (
    <>
      <SettingRow
        label={t('lang.label')}
        help={t(languageChangeReloads() ? 'lang.helpReloads' : 'lang.help')}
        actions={
          web ? (
            <Button ref={button} iconEnd="chevron-down" literal aria-label={tl('language.named', { name })} aria-haspopup="menu" aria-expanded={open} onPress={() => setOpen(true)}>
              {name}
            </Button>
          ) : undefined
        }
      >
        {web ? undefined : <LanguageMenu onChange={chooseLanguage} />}
      </SettingRow>
      {web && <LanguageMenu trigger={null} anchor={button} isOpen={open} onOpenChange={setOpen} onChange={chooseLanguage} placement="bottom end" />}
    </>
  );
}
