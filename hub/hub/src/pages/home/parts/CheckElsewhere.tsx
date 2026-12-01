// Where no check can start here because the Hub is not a browser page: one line says where to do it. The terminal
// sibling adds this page's address in a browser, with its copy.
import { Band, useStrings } from '@kit';
import strings from '../strings.en.json';

export function CheckElsewhere() {
  const t = useStrings(strings);
  return <Band icon="info">{t('setup.check.terminal')}</Band>;
}
