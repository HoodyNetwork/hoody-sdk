// The SDK's public repository as one quiet link, with its number of stars once that is known: at the end of the line of facts under
// the plans (pages/billing/lineup/PlansFoot.tsx). The number is the one of the star button (../stars.ts), read once for both.
import { formatNumber, Icon, Link, useStrings } from '@kit';
import { SDK_REPO, useSdkStars } from '../stars';
import strings from './starLink.strings.en.json';
import s from './starLink.module.css';

/** The room of a usual number is kept while none is there, so that nothing beside the link moves when it comes. */
const USUAL = 1000;

export function StarLink() {
  const t = useStrings(strings);
  const stars = useSdkStars();
  const after = (n: number) => ` · ${t('stars', { count: n, n: formatNumber(n) })}`;
  const kept = stars === null ? after(USUAL) : undefined;
  return (
    <span className={s.star}>
      <Icon name="github" size="sm" />
      <span>
        <Link href={SDK_REPO}>{stars === null ? t('github') : `${t('github')}${after(stars)}`}</Link>
        {kept && <span className={s.room} aria-hidden="true">{kept}</span>}
      </span>
    </span>
  );
}
