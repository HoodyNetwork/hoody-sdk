// The state of an address, as the Hub's one small sign and its word: green is online, the yellow lamp needs you, red
// failed, three dots are on their way, a grey dash is not connected. The same signs stand before the counts over the list.
import type { Tone } from '@kit';
import { Lamp } from '../../../kit/chat/Lamp';
import s from './Board.module.css';

const LAMP: Partial<Record<Tone, 'working' | 'needs' | 'failed'>> = { ok: 'working', warn: 'needs', danger: 'failed' };

export function Say({ tone, word }: { tone: Tone; word?: string }) {
  const lamp = LAMP[tone];
  return (
    <span className={s.word}>
      {lamp ? <Lamp state={lamp} /> : <i className={s.sign} data-soon={tone === 'info' ? '' : undefined} aria-hidden="true" />}
      {word}
    </span>
  );
}
