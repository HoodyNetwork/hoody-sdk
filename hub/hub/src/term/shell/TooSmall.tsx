// The "terminal too small" screen. Below MIN_COLS x MIN_ROWS the shell's frame is not squeezed into the window (the
// top bar's controls and the key line went off its edge): this full-screen layer says, centred, how large the terminal
// is and how large it must be. It is a Layer, so it takes every key, paste and click (nothing reaches the page or a
// layer under it), and the page stays mounted under it: what was typed, an open palette or drawer, and the focus are
// there again once the window is large enough. Only `q` (leave, the shell's own rule: not while the Hub is locked) and
// the overlay's global keys (Ctrl-C, Ctrl-Z) act here. A layer opened after it (the quit question `q` may ask) is drawn
// above it, so it can be read and answered. ShellFrame mounts it last: a layer opening in the same commit (the Ask
// sheet a shrink below 120 columns opens) is under it.
import { servedHubUrl } from '@core';
import { useLocked } from '@core/shell';
import { useStrings } from '@kit/strings';
import handoff from '../../kit/states/Handoff.term.strings.en.json';
import { Box, Mark, MARK_SIZE, Text, useTerminalSize } from '../prim';
import { wrapCells } from '../prim/TableCells';
import { Layer } from '../prim/Overlay';
import { hubKey } from './hubKey';
import { webHubShown } from './Sidebar';
import strings from './strings.en.json';

/** The smallest terminal the shell draws its frame in. */
export const MIN_COLS = 80;
export const MIN_ROWS = 24;
/** The rows from which the mark is drawn above the lines (each long line wrapped once, and the row kept free below). */
const MARK_MIN_ROWS = 10;
/** The free columns on each side. */
const PAD = 1;

/** Explains the space required to show the terminal Hub. */
export function TooSmall({ onQuit }: { onQuit: () => void }) {
  const { width, height } = useTerminalSize();
  const locked = useLocked();
  const tt = useStrings(strings);
  const th = useStrings(handoff);
  const web = webHubShown(servedHubUrl());
  const title = tt('small.title');
  const size = tt('small.size', { cols: width, rows: height, minCols: MIN_COLS, minRows: MIN_ROWS });
  const act = tt(locked ? 'small.leaveLocked' : 'small.leave');
  // The way to the web stands whole or not at all: never its first line without the address, or half an address.
  const rowsOf = (...lines: string[]): number => lines.reduce((n, l) => n + wrapCells(l, width - 2 * PAD).length, 0);
  // The address is drawn in the very lines counted here: the terminal's own wrap may break it elsewhere and need one more.
  const address = web ? wrapCells(web.href, width - 2 * PAD) : [];
  const lines = rowsOf(title, size, act);
  const says = web ? lines + rowsOf(th('handoff.openIt')) + address.length : 0;
  const room = Math.max(1, height - 1);
  const webFits = web !== null && says <= room;
  // The mark and its blank row, never in the place of a line or the address.
  const mark = height >= MARK_MIN_ROWS && (webFits ? says : lines) + MARK_SIZE.sm.rows + 1 <= room;
  return (
    <Layer
      open={width < MIN_COLS || height < MIN_ROWS}
      kind="modal"
      level="overLock"
      place={{ at: 'full' }}
      frame="none"
      padX={PAD}
      sem={{ role: 'alertdialog', name: title }}
      onKeyFirst={(raw) => {
        if (raw.eventType === 'release') return true;
        const k = hubKey(raw);
        if (k.key === 'q' && !k.ctrlKey && !k.altKey && !k.metaKey && !locked) onQuit();
        return true;
      }}
    >
      {/* Centred both ways, as the lock screen and the empty states are: top-left text on an empty screen reads as
          stray output. The last row stays free: the keymap's note ("Press Ctrl+C again to leave") is drawn there above
          every layer. The two spacers start at zero rows, so when the lines do not fit they shrink to nothing and the
          title stays on the first row (a centred column that overflows would cut its top line). */}
      <Box dir="column" height={room} align="center">
        <Box grow={1} shrink={1} basis={0} />
        <Box dir="column" shrink={0} align="center">
          {/* The Hoody mark, as on the lock screen: this is the whole Hub on a phone, and nothing else on it says whose it
              is. It gives way first: on a screen too short for it the title is on the first row. */}
          {mark && <Box pad={{ bottom: 1 }}><Mark /></Box>}
          {/* Each line is centred on its own, so a line that wraps on a narrow screen keeps every row centred. */}
          <Text bold align="center">{title}</Text>
          <Text colour="muted" align="center">{size}</Text>
          {/* The line that says what to do takes the size line's colour: never fainter than it. */}
          <Text colour="muted" align="center">{act}</Text>
          {/* A phone's window cannot be made larger: the web Hub's address, whole. Last, and only where all of it fits. */}
          {webFits && <Text colour="muted" align="center">{th('handoff.openIt')}</Text>}
          {webFits && address.map((line, i) => (
            <Text key={i} colour="blueText" underline align="center" href={web.href} {...(i === 0 ? { sem: { role: 'link', name: web.href } } : {})}>{line}</Text>
          ))}
        </Box>
        <Box grow={1} shrink={1} basis={0} />
      </Box>
    </Layer>
  );
}
