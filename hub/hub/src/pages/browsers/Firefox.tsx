// Who wants Firefox for themselves comes here first. One quiet line leads on to the app, on the same computer: Apps has it as a program
// with a window of its own. Firefox is the only browser in that list, so no other is named.
import { chooseComputer } from '@core';
import { TextButton, followPageLink, useGo, usePageLink, useStrings } from '@kit';
import type { Machine } from './logic';
import strings from './strings.en.json';
import s from './wall.module.css';

/** The app's key in the list of Apps (its catalogue id). */
const APP = '?app=firefox';

export function Firefox({ on }: { on: Machine | undefined }) {
  const t = useStrings(strings);
  const go = useGo();
  const apps = usePageLink('apps');
  if (!apps || !on) return null;
  // Apps shows the computer of the top bar.
  const open = () => { chooseComputer(on); followPageLink({ ...apps, href: apps.href + APP }, go); };
  return <p className={s.other}>{t('ownFirefox')} <TextButton onPress={open}>{t('ownFirefoxOpen')}</TextButton></p>;
}
