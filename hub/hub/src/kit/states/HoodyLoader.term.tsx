// The Hoody busy mark in the terminal: a still "…", as Spinner draws it (the web's still frame; a glyph that animates
// would keep an idle app drawing), then the page's words of what it waits for. With a label and no words it is a status
// named by the label; with neither it is decorative (hidden from the semantics), as on the web.
import type * as Web from './HoodyLoader';
import { Box, Text } from '../../term/prim';
export type { HoodyLoaderProps } from './HoodyLoader';

/** The mark and its three parts, the web module's values (the terminal draws neither; LoadScreen's web view reads them,
 *  and a sibling exports every runtime name of its module): the same re-export of kit/hubMark.pure.ts. */
export { HUB_MARK_PATH as HOODY_MARK, HUB_MARK_PARTS as HOODY_PARTS } from '../hubMark.pure';

/** Terminal HoodyLoader — show the Hub activity mark during a wait. */
export const HoodyLoader: typeof Web.HoodyLoader = ({ size, label, text }) => {
  const hasText = text !== undefined && text !== null && text !== false && text !== '';
  const bold = size === 'lg';
  if (!hasText) {
    return label
      ? <Text colour="muted" bold={bold} sem={{ role: 'status', name: label }}>…</Text>
      : <Text colour="muted" bold={bold} sem={{ hidden: true }}>…</Text>;
  }
  return (
    <Box dir="row" gap={1} shrink={1} sem={{ role: 'status' }}>
      <Text colour="muted" bold={bold} shrink={0}>…</Text>
      {typeof text === 'string' || typeof text === 'number' ? <Text colour="muted" shrink={1}>{String(text)}</Text> : text}
    </Box>
  );
};
