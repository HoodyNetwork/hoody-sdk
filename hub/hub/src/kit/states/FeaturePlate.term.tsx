// Feature summaries in the terminal: no frame. The title stands on the kit's titled rule with the tools at its end (an
// open card, as every section below 100 columns), then the readings: labels in one column, values in the next, one row
// each. What is said in sentences, the inclusions and the footer follow them. A frame cost two rows and two columns of
// a short screen, and unaligned labels made each reading a line to read from its start.
import { isValidElement, type ReactNode } from 'react';
import { CardFrame, useInCard } from '@term/kit';
import { cellWidth, padCells } from '@term/prim';
import { Box, Text, TONE_MARK } from '../../term/prim';
import { When } from '../data/When';
import { Icon } from '../icons';
import { useHeadingLevel } from '../layouts/anatomy/Heading';
import { SHORT_ROWS } from '../layouts/termBreaks';
import { isPlain, pieces, say, useTermSize } from '../layouts/termParts';
import type * as Web from './FeaturePlate';

export type { FeaturePlateProps, PlateStat } from './FeaturePlate';

/** The label column's widest (cells), as in a list of Facts; a longer label wraps inside its column. */
const LABEL_MAX = 22;

/** A hero announces the same heading level as the web. Inline emphasis stays in a single text run. */
export const PlateSentence: typeof Web.PlateSentence = ({ children, hero }) => {
  const level = Math.min(6, useHeadingLevel() + 1);
  return <Text bold sem={hero ? { role: 'heading', level, name: children } : undefined}>{children}</Text>;
};

/** What follows a reading. The web puts it on a line of its own; here it shares the reading's line, so words (a text, or
 *  a time in words) stand after " · ": "1 worker" read as one program named worker. A meter or a list of facts shows
 *  itself apart. */
function Detail({ children }: { children: ReactNode }): ReactNode {
  const parts = pieces(children);
  if (parts.length === 0) return null;
  if (isPlain(children)) return <Text colour="muted">{`· ${parts.join('')}`}</Text>;
  if (isValidElement(children) && children.type === When) return <Box dir="row"><Text colour="muted" shrink={0}>{'· '}</Text>{children}</Box>;
  return children;
}

/** The readings, one row each. The label column is as wide as the longest label; every value starts two cells after it.
 *  A mark stands one cell before its label, and once one reading has a mark every label keeps those two cells, so the
 *  labels start together too. A value and its detail wrap inside their own column. */
function Readings({ items }: { items: readonly Web.PlateStat[] }): ReactNode {
  const lead = items.some((i) => i.dot) ? 2 : 0;
  const labelW = Math.min(LABEL_MAX, Math.max(0, ...items.map((i) => cellWidth(i.label))));
  return items.map(({ id, label: name, dot, value, detail }) => (
    <Box key={id ?? name} dir="row" shrink={0}>
      {lead > 0 && <Text colour="muted" width={lead} shrink={0}>{padCells(dot ? TONE_MARK[dot] : '', lead)}</Text>}
      <Box dir="row" width={labelW + 2} shrink={0}>
        <Text colour="muted" width={labelW}>{cellWidth(name) <= labelW ? padCells(name, labelW) : name}</Text>
      </Box>
      <Box dir="row" wrap gap={1} grow={1} basis={0} shrink={1} minWidth={0}>
        {say(value, { bold: true })}
        <Detail>{detail}</Detail>
      </Box>
    </Box>
  ));
}

/** Draw the named summary without relying on colour to convey a state. */
export const FeaturePlate: typeof Web.FeaturePlate = ({ label, title, tools, identity, items = [], children, chips = [], chipsLabel, footer }) => {
  const level = Math.min(6, useHeadingLevel() + 1);
  const tall = useTermSize().height >= SHORT_ROWS;
  const inCard = useInCard();
  // One blank row between the readings and what is said after them, none in a short terminal (SHORT_ROWS).
  const said = pieces(children).length > 0 || chips.length > 0 || pieces(footer).length > 0;
  const body = (
    <>
      {say(identity)}
      <Readings items={items} />
      {tall && items.length > 0 && said ? <Box height={1} shrink={0} /> : null}
      {say(children)}
      {chips.length > 0 && (
        <Box dir="row" wrap gap={1}>
          {chipsLabel && <Text colour="muted">{chipsLabel}</Text>}
          {chips.map(({ icon, label: name }) => (
            <Box dir="row" key={name} gap={1}>{icon && <Icon name={icon} size="sm" />}<Text>{name}</Text></Box>
          ))}
        </Box>
      )}
      {say(footer)}
    </>
  );
  const sem = { role: 'group', name: label } as const;
  // No title and no tools (the tab above already names it): the readings alone, with the blank row an open card keeps
  // under it on a tall screen.
  if (!title && pieces(tools).length === 0) {
    return <Box dir="column" shrink={0} pad={tall && !inCard ? { bottom: 1 } : undefined} sem={sem}>{body}</Box>;
  }
  return (
    <CardFrame density="open" sem={sem} end={tools}
      title={title ? <Text bold colour="ink" truncate sem={{ role: 'heading', level, name: title }}>{title}</Text> : undefined}>
      <Box dir="column" shrink={0} pad={{ left: 2 }}>{body}</Box>
    </CardFrame>
  );
};
