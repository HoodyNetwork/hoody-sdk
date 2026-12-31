// "Start from an example", under a message box: a card for each thing worth asking here. A press writes its words into the box and sends
// nothing. Words of the person's own are never replaced: the example goes under them.
import type { RefObject } from 'react';
import { PixelSign, type PixelSignName } from '../../PixelSign';
import { useStrings } from '../../strings';
import { withStarter } from './before.pure';
import strings from './strings.en.json';
import s from './before.module.css';

export interface Starter { id: string; sign: PixelSignName; words: string }

export interface StartersProps {
  items: readonly Starter[];
  /** What stands in the box. */
  draft: string;
  onWords: (words: string) => void;
  /** Takes the keyboard after a press. */
  box: RefObject<HTMLElement | null>;
  /** The example that was put there last, kept by the page: the next one takes its place. */
  taken: RefObject<string>;
  isDisabled?: boolean;
}

export function Starters({ items, draft, onWords, box, taken, isDisabled = false }: StartersProps) {
  const t = useStrings(strings);
  const take = (words: string) => {
    onWords(withStarter(draft, taken.current, words));
    taken.current = words;
    box.current?.focus();
  };
  return (
    <section className={s.starters} aria-label={t('starters')}>
      <h2>{t('starters')}</h2>
      <ul>
        {items.map((x) => (
          <li key={x.id}><button type="button" className={s.starter} disabled={isDisabled} onClick={() => take(x.words)}><PixelSign name={x.sign} size={24} /><span>{x.words}</span></button></li>
        ))}
      </ul>
    </section>
  );
}
