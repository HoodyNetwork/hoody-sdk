// The card's place while the first cards are on their way: the card's own shape at once, with words that say so. The question's
// lines and the answers stand where they will stand, so nothing moves when the card comes. A blank frame is never shown: it
// reads as "there is nothing for you". Nothing here can be pressed.
import { useStrings } from '@kit';
import strings from '../strings.en.json';
import s from '../feed.module.css';

export function ComingCard() {
  const t = useStrings(strings);
  return (
    <div className={s.card} data-feed-coming="">
      <div className={s.body}>
        <div className={s.say}>
          <div className={s.who} role="status" /* reason: the first cards are being written, said in the card's own head line while its shape stands empty */><span className={s.whoName}>{t('card.coming')}</span></div>
          <span className={s.comingLine} data-of="question" />
          <span className={s.comingLine} data-of="question" data-short="" />
          <span className={s.comingLine} />
        </div>
        <div className={s.answers} aria-hidden="true">
          <span className={s.comingAnswer}><span className={s.comingLine} /></span>
          <span className={s.comingAnswer}><span className={s.comingLine} data-short="" /></span>
        </div>
      </div>
    </div>
  );
}
