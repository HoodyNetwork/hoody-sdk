// What every server comes with, under the offers: the words the Hub's menu uses, standing still, in as many rows as they need.
import { Disclosure, SignText, useMedia, useStrings } from '@kit';
import { FEATURES } from './features';
import s from './arrival.module.css';
import strings from './strings.en.json';

export function Included() {
  const t = useStrings(strings);
  const phone = useMedia('(width < 768px)');
  const words = (
    <ul className={s.words}>
      {FEATURES.map(({ icon, word }) => <li key={word}><SignText sign={{ icon }}><b>{t(word)}</b></SignText></li>)}
    </ul>
  );
  // On a phone the words are folded under their title.
  if (phone) return <div data-included=""><Disclosure title={t('included.label')}>{words}</Disclosure></div>;
  return (
    <div className={s.included} role="group" aria-label={t('included.label')} data-included="">
      <span aria-hidden="true">{t('included.label')}</span>
      {words}
    </div>
  );
}
