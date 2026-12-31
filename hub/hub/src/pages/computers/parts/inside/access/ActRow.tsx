// One thing to do as a row of an opened part: its sign, its name, what holds now, and a press. One that can't be pressed now
// says why at the same place, in grey.
import { Icon, PixelSign, type PixelSignName } from '@kit';
import s from './calm.module.css';

export interface ActRowProps {
  sign: PixelSignName;
  name: string;
  /** What holds now, at the row's end. */
  value?: string | undefined;
  /** Why it can't be pressed now; stands in place of `value`. */
  reason?: string | undefined;
  /** The press opens a window (a question, a form); false: it acts at once. */
  opens?: boolean;
  onPress: () => void;
}

export function ActRow({ sign, name, value, reason, opens = true, onPress }: ActRowProps) {
  const off = reason !== undefined;
  return (
    <button type="button" className={s.act} aria-disabled={off || undefined} {...(opens ? { 'aria-haspopup': 'dialog' as const } : {})} onClick={() => { if (!off) onPress(); }}>
      <PixelSign name={sign} size={20} />
      <span className={s.name}>{name}</span>
      <span className={s.note}>{reason ?? value}</span>
      <span className={s.turn} aria-hidden="true">{off ? null : <Icon name="chevron-right" size="sm" />}</span>
    </button>
  );
}
