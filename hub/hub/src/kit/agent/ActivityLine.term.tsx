// ActivityLine (terminal): one row above the input that keeps its place whatever it says (an empty row when nothing is in
// flight, so the transcript above never moves by a row). A still mark (the busy "…", a clock "◷" for a wait, "!" for a
// warning; nothing animates, so an idle terminal is not redrawn), the words, "·" and the muted facts cut to the row, then, at
// the row's far end, the host's controls, which are never cut (drawn whenever given, words or not). The words are the host's,
// as on the web.
import type * as Web from './ActivityLine';
import { Box, Text } from '@term/prim';

export type { ActivityLineProps, ActivityTone } from './ActivityLine';

const MARK = { busy: '…', wait: '◷', warn: '!' } as const;

/** Terminal ActivityLine — the pinned in-flight line of a conversation. */
export const ActivityLine: typeof Web.ActivityLine = ({ words, tone = 'busy', meta, end }) => {
  const on = words !== null && words !== '';
  // The facts as one muted run, " · " between them (a terminal has no bidi isolation to give each its own).
  const facts = (meta === null || meta === undefined ? [] : typeof meta === 'string' ? [meta] : meta).filter((f) => f !== '').join(' · ');
  return (
    <Box dir="row" gap={1} shrink={0} width="100%" height={1}>
      {on && <Text colour={tone === 'busy' ? 'muted' : 'warn'} bold={tone !== 'busy'} shrink={0} sem={{ hidden: true }}>{MARK[tone]}</Text>}
      {/* Takes the row, so the host's control keeps one place at its far end whatever is said, as on the web. */}
      <Box grow={1} shrink={1} dir="row" gap={1}>
        {/* The status region holds the words only (as on the web): a changing count after them is not read out. */}
        <Box shrink={0} dir="row" sem={{ role: 'status' }}>
          {on && <Text shrink={0} truncate>{words}</Text>}
        </Box>
        {/* "·" before the facts: the muted colour alone does not part them from the words on a terminal without colour. */}
        {on && facts ? <Text colour="muted" shrink={0} sem={{ hidden: true }}>·</Text> : null}
        {on && facts ? <Text colour="muted" shrink={1} truncate>{facts}</Text> : null}
      </Box>
      {end ? <Box dir="row" gap={1} shrink={0}>{end}</Box> : null}
    </Box>
  );
};
