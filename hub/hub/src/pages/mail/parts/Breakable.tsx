import { Fragment } from 'react';

/** An address as plain text that a narrow row breaks after a "/" or a "." (a break opportunity after each), never in
 *  the middle of a word; the text itself is unchanged. */
export function Breakable({ text }: { text: string }) {
  const parts = text.split(/(?<=[/.])/);
  return <>{parts.map((part, i) => <Fragment key={i}>{i > 0 && <wbr />}{part}</Fragment>)}</>;
}
