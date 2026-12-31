// AI's places in the terminal: one row of links as high as its words, and a second one where they do not fit. The web's row scrolls
// sideways; here a scroller takes the height of the whole page and pushes the page itself off the screen.
import { Box, Text } from '@term/prim';
import { SectionMenuItem } from '../../../kit/layouts/SectionMenu';
import type * as Web from './Dock';

export const Dock: typeof Web.Dock = ({ label, items, end }) => (
  <Box dir="row" wrap gapX={2} padX={1} shrink={0} border={['bottom']} borderColour="line">
    <Box dir="row" wrap gapX={2} grow={1} shrink={1} minWidth={0} sem={{ role: 'list', name: label }}>
      {items.map((d) => (
        <Box key={d.id} dir="row" shrink={0} sem={{ role: 'listitem' }}>
          <SectionMenuItem href={d.href} current={d.current} {...(d.current ? { 'aria-current': 'page' as const } : {})}>{d.label}</SectionMenuItem>
          {d.mark && <Text colour="warn"> !</Text>}
        </Box>
      ))}
    </Box>
    {end}
  </Box>
);
