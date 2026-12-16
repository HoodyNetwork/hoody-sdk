// The desktop's frame in the terminal. On the web the desktop is a live picture in a browser frame (DesktopFrame.tsx);
// a terminal cannot draw a frame, so its place is a hand-off: why the desktop is not here and the web Hub's address for
// the Computers page (kit Handoff). The desktop's own address is the toolbar's "Open in a new tab" (Desktop.tsx). Nothing
// waits for a frame to load, so there is no "Loading…" and no slow note, and no frame holds the keys, so there is no
// Leave desktop button. The toolbar around it (switcher, environment, Reload, Stop, Put on Board) is Desktop.tsx, unchanged.
// The hand-off names the computer whose desktop this is (the Desktop tab may be open on any computer, not only the
// shell's current one): the one in the desktop's own address, as NoteFrame.term.tsx does for a note.
import { computerOfPortUrl } from '@core';
import { Handoff, Row, Select, Stack, useStrings } from '@kit';
import { Box } from '@term/prim';
import type * as Web from './DesktopFrame';
import strings from './desktopTerm.strings.en.json';

export const DesktopFrame: typeof Web.DesktopFrame = ({ url }) => {
  const t = useStrings(strings);
  return (
    <Box dir="column" shrink={0}>
      <Handoff reason={t('term.desktop.reason')} what={t('term.desktop.what')} computer={computerOfPortUrl(url)} />
    </Box>
  );
};

// The Desktop tab's window (DesktopFrame.tsx) is a look: a head, a tool strip, a framed screen. A terminal keeps what it
// had: the same controls in one row (switcher, environment, Reload, Open in a new tab, Put on Board, the ⋯ menu), then
// the notes, then the body. The head's sentence and state word are not drawn: the body says the state in words.
export const DesktopWindow: typeof Web.DesktopWindow = ({ switcher, env, reload, open, board, more, notes, children }) => (
  <Stack gap={3}>
    <Row wrap align="end">
      {switcher}
      {env}
      {reload}
      {open}
      {board}
      {more}
    </Row>
    {notes}
    {children}
  </Stack>
);

export const DesktopStage: typeof Web.DesktopStage = ({ children }) => <>{children}</>;

// A picker of the window: in a terminal always the labelled field.
export const DesktopPick: typeof Web.DesktopPick = ({ label, bare: _bare, ...rest }) => <Select<string> label={label} {...rest} />;
