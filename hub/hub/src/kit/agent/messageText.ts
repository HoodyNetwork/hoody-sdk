// Only a line of its own at the end closes a reply. An example inside the answer stays in it.
export function replyBody(text: string): { text: string; code?: string } {
  const end = text.trimEnd();
  const start = end.lastIndexOf('\n') + 1;
  const mark = /^\[response (?:failed|interrupted): ([^\]\r\n]+)\]$/.exec(end.slice(start).trimStart());
  return mark ? { text: end.slice(0, start).trimEnd(), code: mark[1] } : { text };
}

/** The reasons in a closing line that are no failure: somebody stopped the answer, or it made room for what was said next. Any other reason
 *  (a restart, nobody connected) counts as one, so that Try again is offered. */
const ENDED: Record<string, 'cancelled' | 'interrupted'> = {
  'cancelled by the user': 'cancelled', 'the work was stopped': 'cancelled', 'a new message arrived': 'interrupted', 'the user started speaking': 'interrupted',
};
export const endedBy = (code: string): 'cancelled' | 'interrupted' | undefined => (Object.hasOwn(ENDED, code) ? ENDED[code] : undefined);

export type Sender = 'you' | 'viaBot' | 'bot' | 'chat' | 'system';
const WHO: Record<string, Sender> = {
  'the user': 'you', 'the user, via your Bot': 'viaBot', 'your Bot': 'bot', 'another session': 'chat', 'the system': 'system',
};

const HEADER = /^\[Message from (the user(?:, via your Bot)?|your Bot|another session|the system)( while you were working)?, sent (\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z)( — it may change or replace what you are doing)?\]\n/;

function header(text: string) {
  const m = HEADER.exec(text);
  if (!m || !!m[2] !== !!m[4]) return null;
  const time = m[3]!, at = Date.parse(time);
  // Date.parse also accepts midnight as 24:00 and rolls impossible dates into the next month.
  if (!Number.isFinite(at) || new Date(at).toISOString().slice(0, 19) !== time.slice(0, 19)) return null;
  return { sender: WHO[m[1]!]!, at, length: m[0].length };
}

/** Only a delivery can contain a batch. A blank line inside its body splits it only at another complete header. */
export function deliveries(text: string) {
  let first = header(text);
  if (!first) return [];
  const parts: { sender: Sender; text: string; at: number }[] = [];
  let start = first.length;
  for (const match of text.matchAll(/\n\n(?=\[Message from )/g)) {
    const next = header(text.slice(match.index + 2));
    if (!next || match.index <= start) continue;
    parts.push({ sender: first.sender, at: first.at, text: text.slice(start, match.index) });
    start = match.index + 2 + next.length;
    first = next;
  }
  parts.push({ sender: first.sender, at: first.at, text: text.slice(start) });
  return parts;
}
