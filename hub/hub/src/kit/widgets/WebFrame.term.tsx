// WebFrame in the terminal: no web page can be drawn in a terminal, so one line says so (the external mark is a text
// glyph, so it reads without colour). The card around it keeps the way to open the page.
import type * as Web from './WebFrame';
import { Box, Text } from '@term/prim';
import { iconText, PX_GLYPHS } from '../icons.glyphs';
import { useStrings } from '../strings';
import strings from './WebFrame.strings.en.json';

export type { WebFrameProps } from './WebFrame';

/** Terminal WebFrame: say that the page opens in a browser. */
export const WebFrame: typeof Web.WebFrame = ({ url, name }) => {
  const t = useStrings(strings);
  return (
    <Box dir="row" shrink={0} sem={{ role: 'region', name: t('frame', { name }), value: url }}>
      <Text colour="muted">{iconText(PX_GLYPHS.external)} {t('terminal')}</Text>
    </Box>
  );
};
