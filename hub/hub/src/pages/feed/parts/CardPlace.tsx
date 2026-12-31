// Where a question of the Bot sends the person: a page of the web, with its address to be read before it is opened, or a page of a
// computer in the Hub. It opens beside the Feed, so the question waits where it was.
import { ExtLink, Link, TextButton, useShellData, useStrings } from '@kit';
import { useState } from 'react';
import type { CardLink } from '../types';
import strings from './CardPlace.strings.en.json';
import s from './Run.module.css';

/** The kit shows only the host of such an address: a long id in it can be a key. */
const LONG_ID = /[0-9a-f]{24}/i;

export function CardPlace({ link }: { link: CardLink }) {
  const t = useStrings(strings);
  const [isWhole, setWhole] = useState(false);
  const { computers } = useShellData();
  if (link.to === 'hub') {
    // The Hub knows a computer by the end of its id. What stands before it can be the bare word "computer", which is no name.
    const id = /\.([0-9a-f]{12})&/.exec(link.path)?.[1] ?? '';
    const computer = computers.find((c) => id !== '' && c.id.endsWith(id))?.name || (link.computer === 'computer' ? t('place.unnamed') : link.computer);
    return <span className={s.place} data-feed-place-link="hub"><Link href={link.path} underlined>{t(`place.${link.tab}`, { computer })}</Link></span>;
  }
  return (
    <span className={s.place} data-feed-place-link="web">
      <ExtLink url={link.url} showHost revealed={isWhole} />
      {LONG_ID.test(link.url) && <> <TextButton onPress={() => setWhole(!isWhole)}>{t(isWhole ? 'place.less' : 'place.whole')}</TextButton></>}
    </span>
  );
}
