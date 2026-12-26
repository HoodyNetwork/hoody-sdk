// One message of a ticket's thread in a terminal. The body is read whole, as on the web (an id is masked even when a
// line break splits it), and every line of it is one wrapping run of text: an address is a link span inside its
// sentence, never a box beside it, so a sentence with a link in it reads in order and never splits into side-by-side
// columns. Who wrote it is bold, followed by " · " and the time; a reply
// from support carries a rule down its left side, so "You" and "Hoody support" never look the same in any colour
// mode. Your own messages start at the pane's edge, under the ticket's title. Each message is followed by one blank row.
import type * as Web from './Message';
import { autolink, formatDateTime, useStrings } from '@kit';
import { Children, Fragment, isValidElement, type ReactNode } from 'react';
import { Box, Text } from '@term/prim';
import strings from '../strings.en.json';

/** The body read whole, as the web reads it (an id is cut short; one that a line break splits is still one id, and
 *  masks the body whole), then cut at its line breaks: each line is the strings and links that fall on it. */
/** An empty line keeps its row. */
const BLANK = ' ';

function linesOf(body: string): ReactNode[][] {
  const read = autolink(body, { cutIds: true });
  const lines: ReactNode[][] = [[]];
  const words = (w: string) =>
    w.split('\n').forEach((part, i) => {
      if (i > 0) lines.push([]);
      if (part !== '') lines[lines.length - 1]!.push(part);
    });
  if (typeof read === 'string') {
    words(read);
    return lines;
  }
  for (const piece of Children.toArray(read)) {
    const inner = isValidElement(piece) && piece.type === Fragment ? (piece.props as { children?: ReactNode }).children : piece;
    if (typeof inner === 'string') words(inner);
    else lines[lines.length - 1]!.push(piece);
  }
  return lines;
}

export const MessageItem: typeof Web.MessageItem = ({ m, itemRef }) => {
  const t = useStrings(strings);
  const staff = m.from === 'support';
  const when = ` · ${formatDateTime(m.createdAt)}`;
  const body = (
    <Box dir="column" shrink={0}>
      <Text>
        <Text bold>{t(staff ? 'from.support' : 'from.you')}</Text>
        <Text colour="muted">{when}</Text>
      </Text>
      {linesOf(m.body).map((line, i) => (
        // One wrapping run of text per line: a link is a span inside its sentence.
        <Text key={i}>{line.length > 0 ? line : BLANK}</Text>
      ))}
    </Box>
  );
  return (
    <li ref={itemRef}>
      <Box dir="column" shrink={0} pad={{ bottom: 1 }}>
        {staff ? (
          <Box dir="column" shrink={0} border={['left']} borderColour="lineStrong" pad={{ left: 1 }}>
            {body}
          </Box>
        ) : (
          body
        )}
      </Box>
    </li>
  );
};
