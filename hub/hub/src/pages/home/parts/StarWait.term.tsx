// The same line in the terminal, as a link.
import { Link, useStrings } from '@kit';
import { SDK_REPO } from '../stars';
import type * as Web from './StarWait';
import strings from './star.strings.en.json';

export const StarWait: typeof Web.StarWait = () => {
  const t = useStrings(strings);
  return <Link href={SDK_REPO}>{t('wait')}</Link>;
};
