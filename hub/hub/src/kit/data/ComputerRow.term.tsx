// A computer's row in the terminal, under the web's rules: its colour, its name, where it runs when that is given, and
// its state in words at the line's end.
//   - ComputerLetter is one cell in the computer's colour (ComputerMark). The name starts right after it, so its first
//     letter is not drawn twice; a computer without a colour gets that letter in the accent, so names stay in line.
//   - The country is its two letters, never the emoji flag (CountryFlag.term).
//   - In a line too short for everything the place is cut first, then the name; the state always stays whole.
//   - In a list the places start in one column and the states in another, whatever the names and words beside them.
import type * as Web from './ComputerRow';
import { computerColor } from '@core';
import { useComputerLight } from '../../shell/context';
import { Box, Text } from '../../term/prim';
import { StatusCell, statusCells } from '../../term/prim/StatusCell';
import { cellWidth } from '../../term/prim/TableCells';
import { CountryFlag } from '../controls/CountryFlag';
import { Link } from '../controls/Link';
import { ComputerMark } from './ComputerMark';
import { COMPUTER_STATE_TONE, TEXT_MIN, useComputerStateWord, useComputerStateWords } from './ComputerRow.pure';
import { Monogram, StatusPill } from './Display';

export { useComputerStateWord, useComputerStateWords } from './ComputerRow.pure';
export type { ComputerLetterProps, ComputerRowItem, ComputerRowProps, ComputerRowsProps, ComputerStatePillProps } from './ComputerRow';

/** Terminal ComputerLetter — one cell in the computer's colour before its name. */
export const ComputerLetter: typeof Web.ComputerLetter = ({ name, color }) =>
  computerColor({ color: color ?? undefined }) ? <ComputerMark color={color} /> : <Monogram name={name} />;

/** Terminal ComputerStatePill — a computer's state as its mark and its one word. */
export const ComputerStatePill: typeof Web.ComputerStatePill = ({ state, id, columnLabels, fullWidth }) => {
  const light = useComputerLight()(state, id);
  const word = useComputerStateWord()(light);
  // As wide as the list's widest word, so the marks stand in one column where the pill ends a row.
  return columnLabels?.length ? <StatusCell tone={COMPUTER_STATE_TONE[light]} dot word={word} width={stateCells(columnLabels)} /> :
    <StatusPill tone={COMPUTER_STATE_TONE[light]} dot fullWidth={fullWidth}>{word}</StatusPill>;
};

/** The cells a state takes with the longest of these words. */
const stateCells = (words: readonly string[]) => Math.max(0, ...words.map(statusCells));

/** The widest place and state of a list, in cells. */
interface Columns { place: number; state: number }

const flagCells = (c: Web.ComputerRowProps['computer']) => (c.flag ? 3 : 0);

/** One computer on one line. `columns`: those of the list it stands in; the place then stands before the state, at the
 *  widest place's start, and not right after the name. */
function Line({ computer: c, actions, columns, id }: Web.ComputerRowProps & { columns?: Columns; id?: string }) {
  return (
    <Box dir="row" gap={1} shrink={0}>
      <Box shrink={0}><ComputerLetter name={c.name} color={c.color} /></Box>
      {c.href ? <Link variant="plain" href={c.href}>{c.name}</Link> : <Text truncate>{c.name}</Text>}
      {columns ? <Box grow={1} shrink={0} /> : null}
      {c.place ? (
        <Box dir="row" gap={1} shrink={1000} minWidth={flagCells(c) + TEXT_MIN} {...(columns ? { width: columns.place } : {})}>
          {c.flag ? <Box shrink={0}><CountryFlag code={c.flag} /></Box> : null}
          <Text truncate colour="muted">{c.place}</Text>
        </Box>
      ) : null}
      <Box dir="row" grow={columns ? 0 : 1} justify={columns ? 'start' : 'end'} shrink={0} gap={2} minWidth={columns?.state}>
        <ComputerStatePill state={c.state} id={id} />
        {actions}
      </Box>
    </Box>
  );
}

/** Terminal ComputerRow — one computer on one line. */
export const ComputerRow: typeof Web.ComputerRow = (props) => <Line {...props} />;

/** Terminal ComputerRows — a short list of computers, one to a line. */
export const ComputerRows: typeof Web.ComputerRows = ({ label, computers, among }) => {
  const words = useComputerStateWords(among ?? computers.map((c) => c.state));
  const columns: Columns = {
    place: Math.max(0, ...computers.map((c) => (c.place ? flagCells(c) + cellWidth(c.place) : 0))),
    state: stateCells(words),
  };
  return (
    <Box dir="column" shrink={0} sem={{ role: 'list', ...(label ? { name: label } : {}) }}>
      {computers.map(({ id, ...c }) => (
        <Box key={id} dir="column" shrink={0} sem={{ role: 'listitem' }}><Line id={id} computer={c} columns={columns} /></Box>
      ))}
    </Box>
  );
};
