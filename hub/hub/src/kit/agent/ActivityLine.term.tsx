// ActivityLine (terminal): one row at the end of the conversation that keeps its place whatever it says (an empty row when nothing
// is in flight, so nothing moves by a row). Its sign: at work one small block that goes round its cell, a corner a second, with
// the running time beside it; still, a clock "◷" for a wait and "!" for a warning (a terminal where nothing works is not
// redrawn). Then the words, what belongs to them, "·" and the muted facts cut to the row, then, at the row's far end, the host's
// controls, which are never cut (drawn whenever given, words or not). The words are the host's, as on the web.
import type * as Web from './ActivityLine';
import { usePaneSize } from '@term/kit';
import { Box, Text } from '@term/prim';
import { useNow } from '../useNow';
import { useElapsedWords } from './elapsed';

export type { ActivityLineProps, ActivityTone } from './ActivityLine';

const MARK = { busy: '…', wait: '◷', warn: '!' } as const;
/** The block's corners in the order it walks them, as the pixels go round a picture on the web (kit LiveMark). */
const WALK = ['▘', '▝', '▗', '▖'] as const;

/** Under this many columns the facts give way to what belongs to the words, as on the web's narrow line. */
const NARROW = 60;
/** The words keep room for "Working…" however narrow the row. */
const WORDS_MIN = 9;

/** Terminal ActivityLine — the in-flight line of a conversation. */
export const ActivityLine: typeof Web.ActivityLine = ({ words, tone = 'busy', since, left, meta, more, end }) => {
  const on = words !== null && words !== '';
  const { cols } = usePaneSize();
  const runs = on && tone === 'busy' && since !== null && since !== undefined;
  const now = useNow(runs);
  const time = useElapsedWords();
  const ran = runs ? now - since : Number.NaN;
  const known = Number.isFinite(ran) && ran >= -60_000;
  const sign = known ? WALK[Math.max(0, Math.floor(ran / 1000)) % WALK.length] : MARK[tone];
  // The facts as one muted run, " · " between them (a terminal has no bidi isolation to give each its own).
  const facts = meta === null || meta === undefined || (more && cols < NARROW) ? '' : (typeof meta === 'string' ? [meta] : meta).filter((f) => f !== '').join(' · ');
  return (
    <Box dir="row" gap={1} shrink={0} width="100%" height={1}>
      {on && <Text colour={tone === 'busy' ? 'muted' : 'warn'} bold={tone !== 'busy'} shrink={0} sem={{ hidden: true }}>{sign}</Text>}
      {/* Takes the row, so the host's control keeps one place at its far end whatever is said, as on the web. */}
      <Box grow={1} shrink={1} dir="row" gap={1}>
        {/* The status region holds the words only (as on the web): a clock or a changing count after them is not read out. */}
        <Box shrink={1} minWidth={on ? Math.min(WORDS_MIN, words.length) : 0} dir="row" sem={{ role: 'status' }}>
          {on && <Text shrink={1} truncate>{words}</Text>}
        </Box>
        {/* One row high: a label with no room for all its words loses the last ones, never the line its place. */}
        {more ? <Box shrink={1} dir="row" gap={1} height={1} drops>{more}</Box> : null}
        {/* "·" before the facts: the muted colour alone does not part them from the words on a terminal without colour. */}
        {on && facts ? <Text colour="muted" shrink={0} sem={{ hidden: true }}>·</Text> : null}
        {on && facts ? <Text colour="muted" shrink={0} truncate>{facts}</Text> : null}
        {known ? <Text colour="muted" shrink={0} sem={{ hidden: true }}>·</Text> : null}
        {known ? <Text colour="muted" shrink={0}>{time(ran)}</Text> : null}
        {on && left && cols >= NARROW ? <Text colour="muted" shrink={0} sem={{ hidden: true }}>·</Text> : null}
        {on && left && cols >= NARROW ? <Box dir="row" shrink={0}>{left}</Box> : null}
      </Box>
      {end ? <Box dir="row" gap={1} shrink={0}>{end}</Box> : null}
    </Box>
  );
};
