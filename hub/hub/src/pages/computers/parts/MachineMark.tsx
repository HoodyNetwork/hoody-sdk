import { computerColor, type RealmColor } from '@core';
import { ComputerMark, Monogram } from '@kit';
import s from './MachineMark.module.css';

/** A pale family tint for the letter. Keep the precise swatch on its corner, including greys and custom colours. */
function family(hex: string | null): RealmColor | undefined {
  if (!hex) return undefined;
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  const high = Math.max(r, g, b);
  const span = high - Math.min(r, g, b);
  if (span < 16) return undefined;
  const hue = ((high === r ? (g - b) / span : high === g ? (b - r) / span + 2 : (r - g) / span + 4) + 6) % 6;
  if (hue < 0.3 || hue >= 5.7) return 'red';
  if (hue < 1.25) return 'orange';
  if (hue < 2.65) return 'green';
  if (hue < 3.25) return 'teal';
  if (hue < 4.2) return 'blue';
  return hue < 4.95 ? 'purple' : 'pink';
}

export function MachineMark({ item, large }: { item: { name: string; color?: string }; large?: boolean }) {
  return (
    <span className={s.mark} aria-hidden="true">
      <Monogram name={item.name} size={large ? 'lg' : 'md'} tint={family(computerColor(item))} />
      <span className={s.corner}><ComputerMark color={item.color} size={large ? 'md' : 'sm'} /></span>
    </span>
  );
}
