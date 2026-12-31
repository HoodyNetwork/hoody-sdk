// The way to the Apps page, one row below the programs: the whole store and what was opened stand there.
import { LinkButton, useStrings } from '@kit';
import { Area } from '../../../kit/look';
import { links as appLinks } from '../../apps/links';
import strings from './strings.en.json';
import s from './run.module.css';

/** The Apps page itself: the list of opened apps is a view of it. */
const shelf = appLinks.list.split('?')[0] ?? appLinks.list;

export function AppsRow() {
  const t = useStrings(strings);
  return (
    <Area
      id="store"
      sign="apps"
      className={s.appsRow ?? ''}
      title={t('store.title')}
      count={t('store.line')}
      tools={<LinkButton variant="ghost" size="sm" href={appLinks.list}>{t('store.opened')}</LinkButton>}
      action={<LinkButton size="sm" chip={false} href={shelf}>{t('store.all')}</LinkButton>}
    >
      {null}
    </Area>
  );
}
