import { Fragment } from 'react';

/** An address as plain text that a narrow row breaks after a "/" or a "." (a break opportunity after each), never in
 *  the middle of a word; the text itself is unchanged. `email`: an email address, which breaks before its "@" only, as
 *  the inboxes of the rail do. */
export function Breakable({ text, email }: { text: string; email?: boolean }) {
  const parts = text.split(email ? /(?=@)/ : /(?<=[/.])/);
  return <>{parts.map((part, i) => <Fragment key={i}>{i > 0 && <wbr />}{part}</Fragment>)}</>;
}
