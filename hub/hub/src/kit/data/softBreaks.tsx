// softBreaks: a long host name, email address, URL or path drawn so a line breaks only at its natural points, after
// '.', '-', '/' or '@' ("cedar.ssh.cloud.|example", never "cedar.ssh.cloud.exam|ple"). Each break point is a <wbr>:
// it adds no character, so a selection or a copy holds the exact string. Only a token (no space) of at least
// MIN_TOKEN characters with a letter in it gets them: a token of digits and separators only ("4.5") never breaks inside.
// A segment still longer than the line breaks where its box's own overflow-wrap lets it (the last resort).
import type { ReactNode } from 'react';

/** Shorter tokens fit any line a fact is drawn on. */
const MIN_TOKEN = 12;
const AFTER = /([./@-])/;

function token(word: string, key: () => number): ReactNode[] {
  if (word.length < MIN_TOKEN || !/\p{L}/u.test(word) || !AFTER.test(word)) return [word];
  const parts = word.split(AFTER).filter((p) => p !== '');
  const out: ReactNode[] = [];
  parts.forEach((p, i) => {
    out.push(p);
    // After a separator, never at the token's end (nothing to break before).
    if (i < parts.length - 1 && p.length === 1 && AFTER.test(p)) out.push(<wbr key={key()} />);
  });
  return out;
}

/** The text with a <wbr> after each '.', '-', '/' and '@' inside its long tokens; the text itself when it has none. */
export function softBreaks(text: string): ReactNode {
  let k = 0;
  const key = () => k++;
  const out = text.split(/(\s+)/).flatMap((w) => (w === '' ? [] : /^\s+$/.test(w) ? [w] : token(w, key)));
  return out.every((p) => typeof p === 'string') ? text : out;
}
