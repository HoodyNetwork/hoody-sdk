// IntroPanel in the terminal: the line with Hide at its end, then the actions, then the callout (its line and its one
// action). The web draws the callout over the map only while no computer card takes that place; the terminal draws
// neither the map nor the card, so its callout shows with a computer too (setup, waiting and ready). The eyebrow
// repeats the header's own entry that opens the panel, and the map with its card is a picture, so neither has a cell
// form.
import type * as Web from './IntroPanel';
import { forwardRef } from 'react';
import { Box, Text } from '../../term/prim';
import { Lead } from '../layouts/Lead';
import { Widget } from '../layouts/Layouts';

export type { IntroPanelComputer, IntroPanelProps } from './IntroPanel';

/** The line's measure (the web panel's text column). */
const LEAD_COLS = 46;

/** Terminal IntroPanel — introduce a feature with supporting information and actions. */
export const IntroPanel: typeof Web.IntroPanel = forwardRef<HTMLElement, Web.IntroPanelProps>(function IntroPanel({ labelId, lead, actions, hide, calloutLine, calloutAction }, _ref) {
  return (
    <Widget size="l">
      <Box dir="column" gap={1} shrink={0}>
        <Box dir="row" justify="between" gap={2} shrink={0}>
          <Box dir="column" shrink={1} maxWidth={LEAD_COLS}>
            <Lead id={labelId}>{lead}</Lead>
          </Box>
          {hide}
        </Box>
        <Box dir="row" wrap gap={2} gapY={1} shrink={0}>
          {actions}
        </Box>
        {/* The callout (the web's `data-intro-callout` group): its line wraps at the lead's measure, its action under it
            (an outside address is a terminal hyperlink to the whole address, Button.term LinkButton). */}
        {calloutLine && calloutAction && (
          <Box dir="column" gap={1} shrink={0} maxWidth={LEAD_COLS}>
            <Text colour="muted">{calloutLine}</Text>
            <Box dir="row" shrink={0}>
              {calloutAction}
            </Box>
          </Box>
        )}
      </Box>
    </Widget>
  );
});
