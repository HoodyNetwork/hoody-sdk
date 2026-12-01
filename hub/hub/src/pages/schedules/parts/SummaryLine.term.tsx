// The summary line in the terminal: its parts (the counts sentence split back on the " · " the view joined it with, then
// the links) packed into lines of the measured width, with " · " only BETWEEN parts on one line: a line never ends or
// starts on a separator. A part wider than the line gets a line of its own and wraps inside it. The links stay together:
// when they do not all fit after the counts they start a line of their own, never one of them alone on the next line.
// The part that reports failures is drawn in the danger tone.
import { Box, Text, useBoxSize, cellWidth } from '@term/prim';
import type * as Web from './SummaryLine';

const SEP = ' · ';

export const SummaryLine: typeof Web.SummaryLine = ({ lead, after, danger }) => {
  const [size, onSize] = useBoxSize();
  const width = Math.max(1, size?.width ?? 80);
  const units = [
    ...lead.split(SEP).filter(Boolean).map((p, i) => ({ key: `l${i}`, node: p === danger ? <Text colour="danger">{p}</Text> : <Text>{p}</Text>, w: cellWidth(p), link: false })),
    ...after.map((a) => ({ key: a.key, node: typeof a.node === 'string' ? <Text>{a.node}</Text> : a.node, w: cellWidth(a.text), link: true })),
  ];
  // All the links with the separators between them: what one line of links needs.
  const linksWidth = after.reduce((n, a, i) => n + cellWidth(a.text) + (i > 0 ? cellWidth(SEP) : 0), 0);
  const firstLink = after[0]?.key;
  const lines: (typeof units)[] = [];
  let used = 0;
  for (const u of units) {
    const cur = lines[lines.length - 1];
    // The first link starts a new line when the links fit on one line but not on the rest of this one.
    const together = u.key !== firstLink || !u.link || linksWidth > width || used + cellWidth(SEP) + linksWidth <= width;
    if (cur && together && used + cellWidth(SEP) + u.w <= width) {
      cur.push(u);
      used += cellWidth(SEP) + u.w;
    } else {
      lines.push([u]);
      used = u.w;
    }
  }
  return (
    <Box dir="column" width="100%" onSize={onSize}>
      {lines.map((line) => (
        <Box key={line[0]!.key} dir="row">
          {line.map((u, i) => (
            <Box key={u.key} dir="row" shrink={i === 0 && line.length === 1 ? 1 : 0}>
              {i > 0 ? <Text colour="muted">{SEP}</Text> : null}
              {u.node}
            </Box>
          ))}
        </Box>
      ))}
    </Box>
  );
};
