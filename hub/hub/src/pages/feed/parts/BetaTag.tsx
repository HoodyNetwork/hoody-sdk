// The short word the menu has after the page's name (page.ts `nav.tag`), after the name on the page too, and what it means.
import { Tag, useStrings } from '@kit';
import strings from '../strings.en.json';

export function BetaTag() {
  const t = useStrings(strings);
  return <Tag tip={t('nav.tagTip')}>{t('nav.tag')}</Tag>;
}
