// SpeedBars: the five rising bars beside the name of Hoody Free, two of them filled, and the small card that says why an
// answer can take longer and what else there is. A fixed fact about the model, never a measurement: no live value, no
// "now", and no other model has bars (the part draws nothing for any other id, so a place passes the id it shows).
//   On its own (default), beside a name that is plain text: a stop of its own. Hover, keyboard focus, Enter or a tap opens
//   the card.
//   `within` a control that keeps its press (a button, a list row): hover or a tap on the bars opens the card, every other
//   press stays the control's. No stop of its own; a reader hears "Speed: 2 of 5" right after the name, or, with `wordsId`,
//   the control's aria-describedby reads the speed and the sentence (a control whose aria-label replaces its words).
// The card is the kit's InfoTip. The bars rise in reading direction and take the ink of the name beside them.
import { providers } from '@core';
import { SrOnly } from '../data/Display';
import { InfoTip } from '../overlays/InfoTip';
import { useStrings } from '../strings';
import strings from './SpeedBars.strings.en.json';
import s from './SpeedBars.module.css';

export interface SpeedBarsProps {
  /** The id of the model the name beside it stands for. Only Hoody Free has bars; any other id draws nothing. */
  spec: string | null | undefined;
  /** The bars sit inside a button or a list row, which keeps its own press. */
  within?: boolean;
  /** With `within`: the id of the hidden words the control points its aria-describedby at. */
  wordsId?: string;
  /** "Use your own account" on the card: the place's own way there (its model chooser at the accounts). Without it the
   *  card has its text alone. */
  onOwn?: () => void;
}

/** Say beside the name that this model answers at a relaxed speed. */
export function SpeedBars({ spec, within, wordsId, onOwn }: SpeedBarsProps) {
  const t = useStrings(strings);
  if (spec !== providers.FREE) return null;
  const words = `${t('speed.name')}. ${t('speed.text')}`;
  const after = ` ${t('speed.name')}`; // the space keeps it apart from the model's name in a control's name
  return (
    <>
      <InfoTip
        text={t('speed.text')}
        subject={t('speed.title')}
        title={t('speed.title')}
        name={t('speed.name')}
        within={within}
        action={onOwn && { label: t('speed.own'), onPress: onOwn }}
        mark={
          <span className={s.bars} aria-hidden="true">
            <span className={s.on} />
            <span className={s.on} />
            <span />
            <span />
            <span />
          </span>
        }
      />
      {within && (wordsId ? <span id={wordsId} hidden>{words}</span> : <SrOnly>{after}</SrOnly>)}
    </>
  );
}
