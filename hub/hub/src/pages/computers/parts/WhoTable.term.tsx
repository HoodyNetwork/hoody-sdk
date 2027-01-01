// Who can open what in the terminal: the same words as the browser's table, as a list. What somebody can open stands under
// them, the answer is the page's plate, and a marked line has its way under it.
import { Disclosure, ItemList, Verdict } from '@kit';
import { Box, Text } from '@term/prim';
import { useState } from 'react';
import type * as Web from './WhoTable';
export type { MarkedLine, WhoRow, WhoTableProps, WhoThing } from './WhoTable';

export const TABLE_FIRST: typeof Web.TABLE_FIRST = false;

const texts =(of: readonly Web.WhoThing[]): string => of.map((x) => x.text).join(', ');

export const WhoTable: typeof Web.WhoTable = ({ label, words, rows }) => (
  <ItemList
    label={label}
    items={rows.map((r) => {
      const can = `${words.can} ${r.can.is === 'some' ? texts(r.can.things) : r.can.text}`;
      const more = [...(r.not.length ? [`${words.not} ${texts(r.not)}`] : []), ...(r.line ? [r.line] : []), ...(r.also ? [r.also] : []), ...(r.tip ? [r.tip] : [])].join('. ');
      return { id: r.id, title: r.who, meta: more ? ([can, more] as const) : ([can] as const) };
    })}
  />
);

export const Answer: typeof Web.Answer = ({ label, unsure, next, notes = [], children }) => {
  const more = [unsure, next, ...notes].filter(Boolean).join(' ');
  return <Verdict tone="state" label={label} next={more || undefined}>{children}</Verdict>;
};

export const MarkedLines: typeof Web.MarkedLines = ({ title, label, lines, open, children }) => {
  const [pressed, setPressed] = useState<boolean | null>(null);
  return lines.length === 0 ? null : (
    <Disclosure title={title} isExpanded={pressed ?? open} onExpandedChange={setPressed}>
      <Box dir="column" gap={1} shrink={0} sem={{ role: 'group', name: label }}>
        {lines.map((x) => (
          <Box key={x.id} dir="column" shrink={0}>
            <Text>{x.title}</Text>
            <Text colour="muted">{x.line}</Text>
            {x.action ? <Box dir="row">{x.action}</Box> : null}
          </Box>
        ))}
        {children}
      </Box>
    </Disclosure>
  );
};

export const Ways: typeof Web.Ways = ({ on, first, children }) => (
  <Box dir="column" shrink={0}>{on ? first : null}{children}</Box>
);
