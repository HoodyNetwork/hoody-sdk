// The mark of a tile in the picker. Its title names it. A program shows its drawn sign, a Bot its own face.
import { BotMark, Icon, PixelSign, type IconName, type PixelSignName } from '@kit';
import s from './board.module.css';

export function TileMark({ icon, name, sign, bot }: { icon?: IconName | undefined; name?: string | undefined; sign?: PixelSignName | undefined; bot?: string | undefined }) {
  if (bot !== undefined) return <span className={s.tileFace} aria-hidden="true"><BotMark name={bot} size="card" /></span>;
  if (sign) return <span className={s.tileFace} aria-hidden="true"><PixelSign name={sign} size={24} /></span>;
  return (
    <span className={s.tileMark} data-glyph={icon} aria-hidden="true">
      {icon ? <Icon name={icon} size="lg" /> : Array.from((name ?? '').trim())[0]?.toUpperCase() ?? ''}
    </span>
  );
}
