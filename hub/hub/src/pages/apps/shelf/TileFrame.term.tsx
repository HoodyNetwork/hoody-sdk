// The shelf in the terminal: a row an app. The names, what each is, and the buttons stand in columns, so the button of every
// row is at the same place; on the web they are tiles around the logos, which a terminal does not draw.
import { Box, Text, useBoxSize } from '@term/prim';
import { createContext, useContext } from 'react';
import type * as Web from './TileFrame';

export type { TileFrameProps } from './TileFrame';

/** The name's column, and what the buttons and the menu need beside the words. */
const NAME = 24;
const ENDS = 24;
/** The words' column: wide enough for "Agent, not installed", never so wide that the buttons leave their row's name. */
const WHAT_MOST = 32;
const WHAT_LEAST = 14;

const What = createContext(WHAT_MOST);

export const TileList: typeof Web.TileList = ({ label, children }) => {
  const [size, onSize] = useBoxSize();
  const what = size ? Math.max(WHAT_LEAST, Math.min(WHAT_MOST, size.width - NAME - ENDS)) : WHAT_MOST;
  return (
    <What.Provider value={what}>
      <Box dir="column" shrink={0} onSize={onSize} sem={{ role: 'list', ...(label ? { name: label } : {}) }}>{children}</Box>
    </What.Provider>
  );
};

export const TileFrame: typeof Web.TileFrame = ({ first, off, name, what, go, menu }) => {
  const width = useContext(What);
  return (
    <Box dir="row" shrink={0} sem={{ role: 'listitem', name }}>
      <Box width={NAME} shrink={0} pad={{ right: 1 }}><Text truncate bold={first} colour={off ? 'muted' : 'ink'}>{name}</Text></Box>
      <Box dir="row" width={width} shrink={0} pad={{ right: 1 }}>{typeof what === 'string' ? <Text truncate colour="muted">{what}</Text> : what}</Box>
      <Box dir="row" gap={1} shrink={0}>{go}{menu}</Box>
    </Box>
  );
};
