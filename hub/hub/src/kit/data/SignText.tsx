import type { ReactNode } from 'react';
import { BotMark } from '../BotMark';
import { PixelSign, type PixelSignName } from '../PixelSign';
import { cx } from '../controls/Button';
import { Icon, type IconName, type IconTone } from '../icons';
import { plainText } from '../overlays/InfoTip';
import { ComputerMark, type ComputerMarkProps } from './ComputerMark';
import { Monogram } from './Display';
import s from './Display.module.css';

export type RowSign =
  | { icon: IconName; tone?: IconTone; label?: string }
  | { pixel: PixelSignName }
  | { monogram: { name: string; tintKey?: string } }
  | { computer: ComputerMarkProps['color'] }
  /** What has a colour and is no computer: a project, a realm, the colour itself. */
  | { colour: ComputerMarkProps['color'] }
  | { bot: string };

export interface SignTextProps {
  sign: RowSign | undefined;
  children: ReactNode;
  tone?: 'plain' | 'note';
  cut?: boolean;
  weight?: 'regular' | 'strong';
}

function drawing(sign: RowSign) {
  if ('icon' in sign) return <Icon name={sign.icon} tone={sign.tone} label={sign.label} />;
  if ('pixel' in sign) return <PixelSign name={sign.pixel} size={16} />;
  if ('monogram' in sign) return <Monogram {...sign.monogram} />;
  if ('computer' in sign) return <ComputerMark color={sign.computer} />;
  if ('colour' in sign) return <ComputerMark color={sign.colour} plain />;
  return <BotMark name={sign.bot} />;
}

/** A sign on the first line, with subsequent lines starting under the words. */
export function SignText({ sign, children, tone, cut, weight }: SignTextProps) {
  if (!sign && !cut && !weight && tone !== 'note') return <>{children}</>;
  return (
    <span
      className={cx(s.signText, tone === 'note' && s.rowNote, weight === 'strong' && s.signStrong, weight === 'regular' && s.signRegular)}
      title={cut ? plainText(children) : undefined}
    >
      {sign && <span className={s.signBox}>{drawing(sign)}</span>}
      <span className={cx(s.signWords, cut && s.signCut)}>{children}</span>
    </span>
  );
}
