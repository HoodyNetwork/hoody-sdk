// Receipt in the terminal: the name at the start and the amount at the end of one line, what is paid today between two
// rules, then the wallet, what comes later and the notes. What is missing carries its mark, so it reads in mono.
import type { ReactElement, ReactNode } from 'react';
import type * as Web from './Receipt';
import { InfoTip } from '../overlays/InfoTip';
import { Box, Text, clipCells } from '@term/prim';

/** What is missing, marked: a warning never stands on its colour alone. */
const MISSING = '! ';
/** One line of plain text: control characters and line breaks never reach the screen. */
const cleanText = (x: string): string => clipCells(x, Infinity);

export type { ReceiptNote, ReceiptProps, ReceiptRow } from './Receipt';

const words = (x: ReactNode, colour: 'ink' | 'muted' | 'warn' | 'ok', bold = false): ReactNode =>
  typeof x === 'string' || typeof x === 'number' ? <Text colour={colour} bold={bold}>{cleanText(String(x))}</Text> : x;

const Name = ({ name, tip, bold = false }: { name: string; tip?: string | undefined; bold?: boolean }): ReactElement =>
  tip ? <InfoTip text={tip} subject={name}>{name}</InfoTip> : <Text colour="ink" bold={bold} shrink={1}>{cleanText(name)}</Text>;

const Row = ({ r }: { r: Web.ReceiptRow }): ReactElement => {
  const short = r.tone === 'short';
  return (
    <Box dir="column" shrink={0}>
      <Box dir="row" gap={2} justify="between">
        <Box dir="row" shrink={1}>{short && <Text colour="warn">{MISSING}</Text>}<Name name={r.name} tip={r.tip} bold={short} /></Box>
        <Box dir="row" shrink={0}>{words(r.value, r.tone === 'short' ? 'warn' : r.tone ?? 'ink', short)}</Box>
      </Box>
      {r.note && <Box dir="row" pad={{ left: 2 }}>{words(r.note, 'muted')}</Box>}
    </Box>
  );
};

/** Terminal Receipt: what a payment is made of, what is paid today, and what comes after. */
export const Receipt: typeof Web.Receipt = ({ parts, total, wallet, terms, children, choice, notes }) => (
  <Box dir="column" shrink={0}>
    {parts.map((r) => <Row key={r.id} r={r} />)}
    <Box dir="row" gap={2} justify="between" border={['top', 'bottom']} borderColour="line">
      <Name name={total.name} tip={total.tip} bold />
      <Text colour="ink" bold>{cleanText(total.amount)}</Text>
    </Box>
    {wallet.map((r) => <Row key={r.id} r={r} />)}
    {(terms.length > 0 || children) && (
      <Box dir="column" shrink={0} border={['top']} borderColour="line">
        {terms.map((r) => <Row key={r.id} r={r} />)}
        {children}
      </Box>
    )}
    {choice}
    {notes.map((n) => (
      <Box key={n.id} dir="row" shrink={0} wrap>
        {n.name && <Name name={n.name} tip={n.tip} />}
        {words(n.text, 'muted')}
      </Box>
    ))}
  </Box>
);
