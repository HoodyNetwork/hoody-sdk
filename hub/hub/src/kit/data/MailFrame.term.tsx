// MailFrame in the terminal: no frame and no link made. The email's plain text part, wrapped, then a line hand-off
// that opens the same Hub route on the web, where the formatted view is drawn (none for a text-only email, `plain`). `mint` and `title` only matter to a
// frame (MailFrame.scenario.ts).
import type * as Web from './MailFrame';
import { Box, Text } from '@term/prim';
import { Handoff } from '../states/Handoff';
import { useStrings } from '../strings';
import strings from './MailFrame.strings.en.json';

export type { MailFrameProps, MailFramePhase } from './MailFrame';
export { fitHeight } from './MailFrame.pure';

/** Terminal MailFrame — lay out the folder, message list and reading panes. */
export const MailFrame: typeof Web.MailFrame = ({ text, plain }) => {
  const t = useStrings(strings);
  const body = text?.trim() ? text : null;
  return (
    <Box dir="column" gap={1}>
      {body !== null ? <Text>{body}</Text> : <Text colour="muted">{t('noText')}</Text>}
      {plain ? null : <Handoff size="line" reason={t('termReason')} what={t('termWhat')} />}
    </Box>
  );
};
