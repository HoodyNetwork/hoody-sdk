// linkCheck.ts: who can open the links of a Bot's reply. The agent finds that out itself, puts it under the reply's words
// (an opening in the talk's language, then one line for each answer, its addresses before it), and sends the very
// same lines a second time by themselves, in the row's `link_line`:
//
//   Checked by Hoody for this message:
//   - https://<host>/ , https://<host>/ : Anyone who has this link can open it.
//
// Only that field says that Hoody checked something. The words are the Bot's: a model, or a web page it read, can spell the same lines to
// the letter, in a code block that is never closed, too. So nothing is ever read from the words; with no field (an agent from before it)
// the lines stay where they are, as words of the reply. With one, exactly those lines leave the words, and the page says them in one
// quiet line (parts/LinkCheck).

export interface LinkAnswer {
  /** The hosts the sentence is about. */
  hosts: readonly string[];
  /** The agent's sentence, in the language of the talk. */
  says: string;
}

const ANSWER = /^- (https:\/\/[^\s/]+\/(?: , https:\/\/[^\s/]+\/)*) : (\S.*)$/;

/** A reply's own words, and who can open its links. `line`: the row's own `link_line`; without it, or where it has another form than the
 *  agent's or does not stand in the text as a paragraph of its own, everything stays in the words and there are no answers. */
export function linkCheckOf(text: string, line: string): { words: string; answers: readonly LinkAnswer[] } {
  const none = { words: text, answers: [] };
  if (line === '') return none;
  const answers: LinkAnswer[] = [];
  for (const l of line.split('\n').slice(1)) {
    const m = ANSWER.exec(l);
    if (!m) return none;
    answers.push({ hosts: m[1]!.split(' , ').map((u) => u.slice('https://'.length, -1)), says: m[2]! });
  }
  if (answers.length === 0) return none;
  // The agent's lines come after the Bot's words: the last place is theirs.
  const at = text.lastIndexOf(`\n\n${line}`), end = at + 2 + line.length;
  if (at < 0 || (end < text.length && text[end] !== '\n')) return none;
  return { words: text.slice(0, at) + text.slice(end), answers };
}

/** Whether the words name a web address the answers are not about: then each sentence says which links it means. */
export function namesOthers(words: string, answers: readonly LinkAnswer[]): boolean {
  const known = new Set(answers.flatMap((a) => a.hosts.map((h) => h.toLowerCase())));
  return [...words.matchAll(/https?:\/\/([^\s/?#)\]>"'`*]+)/gi)].some((m) => !known.has(m[1]!.toLowerCase().replace(/[.,;:!]+$/, '')));
}
