// One piece of code as a dark screen with real colours: commands, options, words in quotes, values and comments each
// have their own. Only for the page's own fixed examples, so a short pattern is enough; Copy gives the text unchanged.
import { CopyButton } from '@kit';
import { Fragment } from 'react';
import s from './desk.module.css';

const PIECES = /(#[^\n]*|\/\/[^\n]*)|('[^']*'|"[^"]*")|(\$[A-Z_]+|process\.env\.[A-Z_]+)|(https?:\/\/[^\s'"\\]+)|(\s-{1,2}[a-zA-Z][\w-]*)|\b(import|from|const|new|await|console)\b|(^(?:npm|npx|hoody|curl)(?= )|\bPOST\b)|(\.[a-zA-Z]+(?=\())/gm;
const KINDS = ['com', 'str', 'value', 'link', 'option', 'word', 'command', 'call'] as const;

function coloured(code: string) {
  const out: { kind?: (typeof KINDS)[number]; text: string; at: number }[] = [];
  let end = 0;
  for (const m of code.matchAll(PIECES)) {
    if (m.index > end) out.push({ text: code.slice(end, m.index), at: end });
    const kind = KINDS[m.slice(1).findIndex((x) => x !== undefined)];
    out.push({ text: m[0], at: m.index, ...(kind && { kind }) });
    end = m.index + m[0].length;
  }
  if (end < code.length) out.push({ text: code.slice(end), at: end });
  return out;
}

/** `head`: the language in a bar of its own with the copy button (the large one); without it, a small box with one line. */
export function CodeScreen({ label, code, head }: { label: string; code: string; head?: string }) {
  const copy = <CopyButton text={code} label={label} className={s.copy} />;
  return (
    <figure className={s.screen} data-big={head ? true : undefined} aria-label={label}>
      {head && <figcaption><span>{head}</span>{copy}</figcaption>}
      <pre translate="no" tabIndex={0}>{coloured(code).map(({ kind, text, at }) => (kind ? (
        <span key={at} data-c={kind}>{kind === 'link' ? text.split(/(?<=[^/:]\/)/).map((part, i) => <Fragment key={i}>{i > 0 && <wbr />}{part}</Fragment>) : text}</span>
      ) : text))}</pre>
      {!head && copy}
    </figure>
  );
}
