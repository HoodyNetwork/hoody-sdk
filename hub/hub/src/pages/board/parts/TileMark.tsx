// A program keeps its icon and colour in the picker. Its title names it.
import { Icon, type IconName } from '@kit';
import s from './board.module.css';

export function TileMark({ icon, name }: { icon?: IconName | undefined; name?: string | undefined }) {
  return (
    <span className={s.tileMark} data-glyph={icon} aria-hidden="true">
      {icon ? <Icon name={icon} size="lg" /> : Array.from((name ?? '').trim())[0]?.toUpperCase() ?? ''}
    </span>
  );
}
