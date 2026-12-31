import { Box, Text } from '@term/prim';
import type * as Web from './AreaFind';

export type { AreaFindAskProps, AreaFindNotesProps, AreaFindProps, AreaFindsProps, FindRow, FindText } from './AreaFind';

const rowText = (r: Web.FindRow) => [r.title.map((x) => x.text).join(''), r.place].join(' ');

export const AreaFind: typeof Web.AreaFind = ({ label, value, children }) => <Box dir="column"><Text>{value || label}</Text>{children}</Box>;
export const AreaFindAsk: typeof Web.AreaFindAsk = ({ title, question }) => <Text>{[title, question].join(': ')}</Text>;
export const AreaFinds: typeof Web.AreaFinds = ({ said, rows }) => (
  <Box dir="column"><Text>{said}</Text>{rows.map((r) => <Text key={r.id}>{rowText(r)}</Text>)}</Box>
);
export const AreaFindNotes: typeof Web.AreaFindNotes = ({ notes }) => <Box dir="column">{notes.map((n) => <Text key={n.id}>{n.text}</Text>)}</Box>;
