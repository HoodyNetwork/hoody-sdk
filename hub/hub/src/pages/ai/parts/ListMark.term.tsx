// ListMark.tsx in the terminal: one cell for every row, so all titles start in the same column. A dot in a corner of the
// sign cannot be drawn there: "!" says that the chat needs the person, "●" that it works. The kind of chat has no sign
// (each kind was the same small square); the row's own words say when it is a Bot's.
import { Text } from '@term/prim';
import type * as Web from './ListMark';

export const ListMark: typeof Web.ListMark = ({ state, label }) => {
  if (state === null) return <Text colour="faint">·</Text>;
  return <Text bold={state === 'needs'} colour={state === 'needs' ? 'warn' : 'ok'} sem={{ role: 'img', name: label }}>{state === 'needs' ? '!' : '●'}</Text>;
};
