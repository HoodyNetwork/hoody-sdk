// The Explain text as a person reads it first: every line that is sent, without the marks that fence the log lines off for the
// model. The text as it is sent, marks and all, stands one press away in the drawer. Only a line of the frame itself can be a
// mark: each copied line starts with "| " (explain.ts build), so a mark inside a log line stays as written.
const MARKS: ReadonlySet<string> = new Set(['<<<LOG DATA', 'LOG DATA>>>']);

export const shownText = (sent: string): string =>
  sent.split('\n').filter((line) => !MARKS.has(line)).map((line) => (line.startsWith('| ') ? line.slice(2) : line)).join('\n');
