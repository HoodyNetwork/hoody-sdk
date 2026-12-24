// The kinds of notice in the terminal: each sentence is read to its end (its last words are the news, and nothing else on
// the page says them), so it wraps, and where the notice goes follows it on the same line, or whole on the next.
import { StatusPill, useStrings } from '@kit';
import { Box, Text, cellWidth, useBoxSize } from '@term/prim';
import strings from '../strings.en.json';
import type * as Web from './KindLines';

export type { KindLine } from './KindLines';

/** The status's mark and its blank, before the word ("· Hub"). */
const MARK = 2;

/** The sentence in lines of at most `width` cells, broken at its spaces. */
function linesOf(text: string, width: number): string[] {
  const lines: string[] = [];
  for (const word of text.split(' ')) {
    const last = lines.length - 1;
    if (last >= 0 && cellWidth(lines[last]!) + 1 + cellWidth(word) <= width) lines[last] += ` ${word}`;
    else lines.push(word);
  }
  return lines;
}

export const KindLines: typeof Web.KindLines = ({ label, rows }) => {
  const t = useStrings(strings);
  const [size, onSize] = useBoxSize();
  return (
    <Box dir="column" shrink={0} onSize={onSize} sem={{ role: 'list', name: label }}>
      {rows.map((r) => {
        const goes = t(r.email ? 'h.goes.hubEmail' : 'h.goes.hub');
        const lines = size === null ? [r.label] : linesOf(r.label, size.width);
        const fits = size === null || cellWidth(lines.at(-1) ?? '') + 1 + MARK + cellWidth(goes) <= size.width;
        return (
          <Box key={r.id} dir="column" shrink={0} sem={{ role: 'listitem', name: r.label }}>
            <Text>{lines.join('\n')}{fits ? ' ' : '\n'}<StatusPill tone={r.email ? 'ok' : 'neutral'}>{goes}</StatusPill></Text>
          </Box>
        );
      })}
    </Box>
  );
};
