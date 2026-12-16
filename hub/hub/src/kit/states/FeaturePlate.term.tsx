// Feature summaries keep each label beside its reading and wrap as one column in narrow terminals.
import { Box, Text, TONE_MARK } from '../../term/prim';
import { Icon } from '../icons';
import { useHeadingLevel } from '../layouts/anatomy/Heading';
import { say } from '../layouts/termParts';
import type * as Web from './FeaturePlate';

export type { FeaturePlateProps, PlateStat } from './FeaturePlate';

/** A hero announces the same heading level as the web. Inline emphasis stays in a single text run. */
export const PlateSentence: typeof Web.PlateSentence = ({ children, hero }) => {
  const level = Math.min(6, useHeadingLevel() + 1);
  return <Text bold sem={hero ? { role: 'heading', level, name: children } : undefined}>{children}</Text>;
};

/** Draw the named summary without relying on colour to convey a state. */
export const FeaturePlate: typeof Web.FeaturePlate = ({ label, title, tools, identity, items, children, chips, chipsLabel, footer }) => (
  <Box dir="column" shrink={0} padX={1} border borderColour="lineStrong" sem={{ role: 'group', name: label }}>
    {title && <Text bold>{title}</Text>}
    {say(tools)}
    {say(identity)}
    {items?.map(({ id, label: name, dot, value, detail }) => (
      <Box key={id ?? name} dir="row" wrap gap={1}>
        <Text colour="muted">{dot && TONE_MARK[dot]}{name}</Text>
        {say(value, { bold: true })}
        {say(detail)}
      </Box>
    ))}
    {say(children)}
    {chips && chips.length > 0 && (
      <Box dir="row" wrap gap={1}>
        {chipsLabel && <Text colour="muted">{chipsLabel}</Text>}
        {chips.map(({ icon, label: name }) => (
          <Box dir="row" key={name} gap={1}>{icon && <Icon name={icon} size="sm" />}<Text>{name}</Text></Box>
        ))}
      </Box>
    )}
    {say(footer)}
  </Box>
);
