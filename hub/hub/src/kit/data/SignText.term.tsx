import type * as Web from './SignText';
import { Box, Text, useInText } from '../../term/prim';
import { PixelSign } from '../PixelSign';
import { Icon } from '../icons';
import { ICON_GLYPHS } from '../icons.glyphs';
import { Inline, isPlain } from '../layouts/termParts';
import { plainText } from '../overlays/InfoTip';
import { ComputerMark } from './ComputerMark';
import { Monogram } from './Display';

export type { RowSign, SignTextProps } from './SignText';

function drawing(sign: Web.RowSign) {
  if ('icon' in sign) {
    if (!sign.label && ICON_GLYPHS[sign.icon].kind !== 'glyph') return null;
    return <Icon name={sign.icon} tone={sign.tone} label={sign.label} />;
  }
  if ('pixel' in sign) return <PixelSign name={sign.pixel} />;
  if ('computer' in sign) return <ComputerMark color={sign.computer} />;
  if ('colour' in sign) return <ComputerMark color={sign.colour} plain />;
  return <Monogram {...('bot' in sign ? { name: sign.bot } : sign.monogram)} />;
}

export const SignText: typeof Web.SignText = ({ sign, children, tone, cut, weight }) => {
  const inline = useInText();
  const ink = { colour: tone === 'note' ? 'muted' as const : undefined, bold: weight === undefined ? undefined : weight === 'strong' };
  const mark = sign && drawing(sign);
  if (inline) return <Text {...ink}>{mark}{mark && ' '}{plainText(children)}</Text>;
  const words = isPlain(children) || cut
    ? <Text {...ink} truncate={cut} shrink={1}>{plainText(children)}</Text>
    : <Box shrink={1} minWidth={0}><Inline colour={ink.colour ?? 'ink'}>{children}</Inline></Box>;
  return mark ? <Box dir="row" align="start" shrink={1} minWidth={0} gap={1}>{mark}{words}</Box> : <>{words}</>;
};
