// BrandMark in the terminal: the small Hoody mark (prim Mark, the top bar's), then the words, "Hoody" in bold and the
// muted "Hub", on one line. The mark is decoration, hidden from the semantics tree; with `words` off it stands alone and
// leaves no text. One size: `size` picks pixel sizes on the web (BrandMark.scenario.ts).
import type * as Web from './BrandMark';
import { Box, Text } from '@term/prim';
import { Mark } from '@term/kit';
import { useStrings } from '../strings';
import strings from './BrandMark.strings.en.json';

export type { BrandArt, BrandMarkProps } from './BrandMark';

/** The web module's art constants, the same values (kitDecisions.term.test pins them): the terminal draws its own cells. */
export const BRAND_MARK_PATH: typeof Web.BRAND_MARK_PATH = 'M0 0h64v64H0zM10 10h8v24h-8zM10 42h8v12h-8zM18 34h36v20h-8V42H18z';
export const BRAND_WIDTH: typeof Web.BRAND_WIDTH = { mark: 64, hoody: 229.2, hub: 332.54333333 } as const;
export const HOODY_32_MARK_PATH: typeof Web.HOODY_32_MARK_PATH = 'M0 0h32v32H0zM5 5h4v12H5zM5 21h4v6H5zM23 5h4v12h-4zM9 17h14v4H9zM23 21h4v6h-4z';

/** Terminal BrandMark — draw the Hub mark with optional wordmark text. */
export const BrandMark: typeof Web.BrandMark = ({ hub = true, words = true }) => {
  const t = useStrings(strings);
  return (
    <Box dir="row" gap={1} shrink={0}>
      <Mark />
      {words ? (
        <Text shrink={0}>
          <Text bold>{t('name')}</Text>
          {hub ? <Text colour="muted">{' ' + t('hub')}</Text> : null}
        </Text>
      ) : null}
    </Box>
  );
};
