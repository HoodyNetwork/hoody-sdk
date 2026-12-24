// The rows of every message list in the terminal, by the web's rules: a dot and bold words mean unread, a read row is
// quiet, "Mark all read (25)" stands at the top. The dot is the table's own mark (messageRowMark), in the cell after the
// cursor bar, so the cursor never hides it and a list and a one-line table draw it on the same column. A row draws no
// icon: its words say what it is. A title is one line, cut where the room ends, so the row's marks (a level, a tag)
// start the second line instead, which takes the lines it needs.
import { Fragment } from 'react';
import type * as Web from './MessageRows';
import { Box, Text } from '../../term/prim';
import { ClipText } from '../../term/prim/TableClip';
import { Button } from '../controls/Button';
import { useMarkAllName } from './markAllName';

export type { MarkAllOf, MarkAllReadProps,MessageLeadProps, MessageLineFitProps, MessageLineProps, MessageRowBodyProps, MessageTitleProps } from './MessageRows';

/** Terminal MessageLead: nothing; the dot is the table's mark and the row starts with its title. */
export const MessageLead: typeof Web.MessageLead = () => null as never;

/** Terminal MessageTitle: one line, bold while unread and quiet once read. */
export const MessageTitle: typeof Web.MessageTitle = ({ unread, open, children }) => {
  const look = unread ? { bold: true, colour: 'ink' as const } : unread === false && !open ? { colour: 'muted' as const } : { colour: 'ink' as const };
  return typeof children === 'string' ? <ClipText text={children} grow={false} {...look} /> : <Text {...look}>{children}</Text>;
};

/** Terminal MessageLine: the row's marks, then the quiet words; they take the lines they need. */
export const MessageLine: typeof Web.MessageLine = ({ marks, children }) => (
  <Text colour="muted">
    {marks?.map((m, i) => (
      <Fragment key={i}>
        {m}
        {'  '}
      </Fragment>
    ))}
    {children}
  </Text>
);

/** Terminal MessageLineFit: the same words in their order; a terminal line takes the lines it needs. */
export const MessageLineFit: typeof Web.MessageLineFit = ({ gives, keeps, rest, ends }) => (
  <Text colour="muted">
    {gives ? `${gives} ` : ''}
    {keeps}
    {rest ? ` ${rest}` : ''}
    {ends ? ` ${ends}` : ''}
  </Text>
);

/** Terminal MessageWhen: the time as the page gives it. */
export const MessageWhen: typeof Web.MessageWhen = ({ children }) => <>{children}</>;

/** Terminal MessageRowBody: the title with the time at its end, the second line under it. */
export const MessageRowBody: typeof Web.MessageRowBody = ({ unread, open, title, marks, line, lineParts, when }) => (
  <Box dir="column" grow={1} shrink={1} raw={{ minWidth: 0 }}>
    <Box dir="row" gap={1}>
      {unread !== undefined && <Text shrink={0}>{unread ? '•' : ' '}</Text>}
      <Box dir="row" grow={1} shrink={1} raw={{ minWidth: 0 }}>
        <MessageTitle unread={unread} open={open}>
          {title}
        </MessageTitle>
      </Box>
      {when !== undefined && (
        <Box dir="row" shrink={0}>
          {when}
        </Box>
      )}
    </Box>
    {((line !== undefined && line !== null) || (lineParts?.length ?? 0) > 0) && (
      <Box pad={{ left: unread === undefined ? 0 : 2 }}>
        <MessageLine marks={marks}>
          {line ??
            lineParts?.map((part, i) => (
              <Fragment key={i}>
                {i > 0 && ' · '}
                {part}
              </Fragment>
            ))}
        </MessageLine>
      </Box>
    )}
  </Box>
);

/** Terminal messageRowMark: the dot in the table's mark column. */
export const messageRowMark: typeof Web.messageRowMark = (unread) => (unread ? 'ink' : false);

/** Terminal MarkAllRead. */
export const MarkAllRead: typeof Web.MarkAllRead = ({ count, label, busy, isDisabled, disabledReason, onPress }) => {
  const name = useMarkAllName(count, label);
  if (count <= 0) return null;
  return (
    <Button literal shrink size="sm" busy={busy} isDisabled={isDisabled} disabledReason={disabledReason} onPress={onPress}>
      {name}
    </Button>
  );
};
