// The computer tabs' read rows in the terminal: the same names as TabRows.tsx, drawn as rows of cells. A row is its mark
// and its name with the quiet line under the name, then what acts on it; when both do not fit on one line, what acts
// goes to the line under them (the web's wrapping row), and a lead wider than its room (Access's padlock, drawn as its
// words here) puts the name under it. Nothing is squeezed to a cell a line or drawn past the row.
import { Icon } from '@kit';
import { Box, Text } from '@term/prim';
import { Children, Fragment, isValidElement, type ReactNode } from 'react';
import type * as Web from './TabRows';

/** A quiet line's pieces: text runs as one muted Text each, every element in a box of its own, side by side and
 *  wrapping. A fragment is opened, so "a <Mono/> b" reads as on the web. */
function Quiet({ children }: { children: ReactNode }) {
  const out: ReactNode[] = [];
  let text = '';
  const flush = () => {
    if (text.trim()) out.push(<Text key={`t${out.length}`} colour="muted" shrink={1}>{text.trim()}</Text>);
    text = '';
  };
  const walk = (n: ReactNode) => {
    Children.forEach(n, (c) => {
      if (c === null || c === undefined || typeof c === 'boolean') return;
      if (typeof c === 'string' || typeof c === 'number') { text += String(c); return; }
      if (isValidElement(c) && c.type === Fragment) { walk((c.props as { children?: ReactNode }).children); return; }
      flush();
      out.push(<Box key={`e${out.length}`} dir="row" shrink={1} minWidth={0}>{c}</Box>);
    });
  };
  walk(children);
  flush();
  if (!out.length) return null;
  return <Box dir="row" wrap gapX={2} shrink={0} minWidth={0}>{out}</Box>;
}

/** A row's lead mark: the glyph alone, a plate has no cells here. */
export const Mark: typeof Web.Mark = ({ icon }) => <Text colour="muted" shrink={0}><Icon name={icon} /></Text>;

/** A row that is read, not pressed: the mark, the name, one quiet line under it, and its actions at the end. */
export const Row: typeof Web.Row = ({ icon, name, meta, actions }) => (
  <Box dir="row" wrap gapX={2} justify="between" shrink={0} sem={{ role: 'listitem' }}>
    <Box dir="row" gapX={1} grow={1} shrink={1} minWidth={0}>
      <Mark icon={icon} />
      <Box dir="column" grow={1} shrink={1} minWidth={0}>
        {typeof name === 'string' ? <Text bold>{name}</Text> : <Box dir="row" shrink={0}>{name}</Box>}
        {meta ? <Quiet>{meta}</Quiet> : null}
      </Box>
    </Box>
    {actions}
  </Box>
);

/** Facts as rows: a group named by `label`, one row per fact. */
export const FactRows: typeof Web.FactRows = ({ label, children }) => (
  <Box dir="column" shrink={0} sem={{ role: 'group', name: label }}>{children}</Box>
);

/** Keep one labelled value beside its leading mark and action: the lead, the name over its value, the action at the
 *  end (under them when the line is too short). */
export const FactRow: typeof Web.FactRow = ({ lead, name, end, children }) => (
  <Box dir="row" wrap gapX={2} justify="between" shrink={0}>
    <Box dir="row" wrap gapX={1} grow={1} shrink={1} minWidth={0}>
      <Box dir="row" shrink={0}>{typeof lead === 'string' ? <Text colour="muted">{lead}</Text> : lead}</Box>
      <Box dir="column" grow={1} shrink={1} minWidth={0}>
        <Text bold sem={{ role: 'term' }}>{name}</Text>
        {children !== null && children !== undefined ? <Box dir="column" shrink={0} sem={{ role: 'definition' }}><Quiet>{children}</Quiet></Box> : null}
      </Box>
    </Box>
    {end ? <Box dir="row" shrink={0}>{typeof end === 'string' ? <Text>{end}</Text> : end}</Box> : null}
  </Box>
);

/** A row's frameless actions, named as a group: side by side, wrapping onto the next line rather than past the row. */
export const RowActions: typeof Web.RowActions = ({ label, children }) => (
  <Box dir="row" wrap gapX={1} shrink={1} minWidth={0} sem={{ role: 'group', name: label }}>{children}</Box>
);
