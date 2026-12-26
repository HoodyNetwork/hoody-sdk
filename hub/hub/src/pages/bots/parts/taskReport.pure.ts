// What a task's report says, read from the agent's text (TaskReport.tsx draws it; the web and the terminal share this file).
//
// The agent writes a report's row as one text: `[report] <session id> "<title>" (self, default) completed: <the report>`.
// The beginning is for the machine: the card's head already says that it is a report, the task's title and the computer.
// So it goes, and its word ("completed") becomes a small word in the head. Only that known form is taken off. Any other
// beginning stays as it was written: no word is lost. A task's `last_report` has no such beginning, only `done: ` or
// `failed: ` (reportOf `short`). The machine's word before the task's claims, `claims:`, goes too (wordsOf).
//
// Everything here is outside text. A key is hidden (scrubSecrets) before anything else, on the text with its line breaks, and
// again where signs were taken out, since taking a sign out can join the two halves of a key.
import { hideSecrets } from '@kit';
import { messageText, plainLine, scrubSecrets } from '../logic';

export type ReportState = 'done' | 'failed' | 'stopped';

/** The agent's words for how a task ended. A word that is not here is not guessed: it stays in the text. */
const STATES: ReadonlyMap<string, ReportState> = new Map<string, ReportState>([
  ['completed', 'done'], ['complete', 'done'], ['done', 'done'], ['finished', 'done'], ['succeeded', 'done'],
  ['failed', 'failed'], ['error', 'failed'], ['errored', 'failed'], ['timed out', 'failed'], ['timed_out', 'failed'],
  ['stopped', 'stopped'], ['cancelled', 'stopped'], ['canceled', 'stopped'], ['aborted', 'stopped'], ['interrupted', 'stopped'],
]);

/** `[report] <id> "<title>" (<computer>, <model>) <word>:`; the part in brackets and the word may be missing. */
const BEGINNING = /^\s*\[report\][ \t]+\S{1,80}[ \t]+"([^\n]{1,400}?)"(?:[ \t]+\(([^()\n]{0,160})\))?(?:[ \t]+([A-Za-z][A-Za-z_ ]{1,23}))?:(?=\s|$)[ \t]*/;
/** What the brackets hold when they say nothing: the Bot's own computer, the default model. */
const PLAIN_PLACE = /^self,\s*default$/;
/** The short beginning of a task's last report. */
const SHORT = /^\s*(done|completed|failed|stopped|cancelled|canceled):[ \t]*(?=\S)/;

/** The mark of a text that was cut: a word for it in brackets at the very end, or "…" at the end of a text too long to end on
 *  one by chance (the agent cuts the titles and commands of its other rows with "…"). */
const CUT_WORDS = /\s*(?:…|\.{3})?\s*(?:\[\s*(?:…|\.{3})\s*\]|[[(]\s*(?:…|\.{3})?\s*(?:(?:report|text|output|message)\s+)?(?:truncated|cut(?:\s+(?:off|short|here))?)\b[^\])\n]{0,60}[\])])\s*$/i;
const CUT_DOTS = /…\s*$/;
const CUT_DOTS_FROM = 120;

export interface Report {
  /** The report's own words, in markdown, keys hidden. */
  body: string;
  state: ReportState | null;
  /** The task's title as the text names it; null when the beginning is not the known form. */
  title: string | null;
  /** The agent itself cut the text. */
  cut: boolean;
  /** The beginning said more than the card does (another computer or model): the raw text is worth its Advanced details. */
  more: boolean;
}

const unquoted = (title: string): string => plainLine(title.replace(/\\(["\\])/g, '$1'), Infinity);

/** Whether two titles name the same task: equal, or one of them cut. */
function sameTitle(a: string, b: string): boolean {
  if (a === b) return true;
  const [short, long] = a.length < b.length ? [a, b] : [b, a];
  const start = short.replace(/\s*(?:…|\.{3})$/, '');
  return start !== short && start.length > 0 && long.startsWith(start);
}

/** The report in a row's text. `title`: the title in the card's head, if it has one; a report that names another one keeps
 *  that name, as its first line. `short`: a task's last report, whose beginning is only a word (`done: `). */
export function reportOf(text: string, o: { title?: string | null; short?: boolean } = {}): Report {
  const clean = messageText(text);
  const m = BEGINNING.exec(clean);
  if (!m) {
    const short = o.short ? SHORT.exec(clean) : null;
    return { ...wordsOf((short ? clean.slice(short[0].length) : clean).trim()), state: short ? STATES.get(short[1] ?? '') ?? null : null, title: null, more: false };
  }
  const title = unquoted(m[1] ?? '');
  const word = (m[3] ?? '').trim();
  const state = STATES.get(word.toLowerCase()) ?? null;
  const head = o.title ? plainLine(scrubSecrets(o.title), Infinity) : null;
  const before = `${head !== null && !sameTitle(title, head) ? `"${title}"\n\n` : ''}${word && !state ? `${word}: ` : ''}`;
  return { ...wordsOf(clean.slice(m[0].length).trim(), before), state, title: title || null, more: m[2] !== undefined && !PLAIN_PLACE.test(m[2].trim()) };
}

/** The text without the agent's mark that it was cut: the page says that in words, so the text only ends on the dots. */
function uncut(text: string): { text: string; cut: boolean } {
  const mark = CUT_WORDS.exec(text);
  const whole = mark ? `${text.slice(0, mark.index)}…` : text;
  return { text: whole, cut: mark !== null || (whole.length >= CUT_DOTS_FROM && CUT_DOTS.test(whole)) };
}

/** The agent ends a report with what the task claims to have done: an empty line, `claims:` alone on its line, then one line for
 *  each claim. The word is the machine's, so it goes and its lines are a plain list. Only that form: the same word in a sentence,
 *  right under another line or in a code block is the report's own, and so is one with nothing after it. */
const CLAIMS = /^claims:[ \t]*$/;
const FENCE = /^ {0,3}(`{3,}|~{3,})(.*)$/;
const MARKED = /^(?:[-*+]|\d{1,9}[.)])\s+\S/;
/** A first claim that says a correction replaced the report: it is read before the report, not under its fold. */
const corrected = (line: string): boolean => /\b(?:supersed|replac)\w*/i.test(line) && /\bcorrect(?:ion|ed)\b/i.test(line) && /\b(?:report|by|this)\b/i.test(line);

function wordsOf(text: string, before = ''): { body: string; cut: boolean } {
  const lines = text.split('\n');
  let open = ''; // the sign of the code block a line stands in
  let at = -1; // the last `claims:` outside a code block
  let within = -1; // and in the one still open: the agent cut the report in the middle of it
  lines.forEach((line, i) => {
    const [, sign = '', tag = ''] = FENCE.exec(line) ?? [];
    if (sign && (!open || (sign[0] === open[0] && sign.length >= open.length && tag.trim() === ''))) {
      open = open ? '' : sign;
      within = -1;
    } else if (CLAIMS.test(line) && (lines[i - 1] ?? '').trim() === '' && lines.slice(i + 1).some((l) => l.trim() !== '')) {
      if (open) within = i;
      else at = i;
    }
  });
  if (open && within >= 0) at = within;
  else open = '';
  if (at < 0) {
    const only = uncut(text);
    return { body: before + only.text, cut: only.cut };
  }
  const report = uncut(lines.slice(0, at).join('\n').trimEnd());
  const claims = uncut(lines.slice(at + 1).join('\n').trim());
  const after = claims.text.split('\n');
  const end = after.findIndex((l) => l.trim() === '');
  const items = (end < 0 ? after : after.slice(0, end)).map((l) => (MARKED.test(l.trim()) ? l.trim() : `- ${l.trim()}`));
  const first = corrected(items[0] ?? '') ? (items.shift() ?? '').replace(/^(?:[-*+]|\d{1,9}[.)])\s+/, '') : '';
  const own = before + report.text + (open ? `\n${open}` : '');
  return { body: [first, own, items.join('\n'), end < 0 ? '' : after.slice(end).join('\n').trim()].filter((part) => part.trim() !== '').join('\n\n'), cut: report.cut || claims.cut };
}

/** What stands under Advanced for a report: the agent's own text (`raw`, else the row's), only when it says more than the card. */
export function rawOf(r: Report, text: string, raw: string | null): string | null {
  if (r.more) return raw ?? text;
  return raw !== null && reportOf(raw, { title: r.title }).body !== r.body ? raw : null;
}

/** What Copy writes:the report as markdown, whole, with every key hidden that the page hides. */
export const copyOf = (r: Report): string => hideSecrets(r.body);

/** How many lines a folded report shows, and about how many characters one line holds (a guess until it is laid out). */
export const FOLD_LINES = 5;
const LINE_CHARS = 72;
/** Whether a report is longer than the fold by more than one line: a fold never hides a single line. */
export function looksLong(body: string): boolean {
  let lines = 0;
  for (const line of body.split('\n')) {
    if (line.trim() !== '') lines += Math.ceil(line.trim().length / LINE_CHARS);
    if (lines > FOLD_LINES + 1) return true;
  }
  return false;
}

// ── one line ────────────────────────────────────────────────────────────────────────

const RULE = /^(?:[-*_]\s*){3,}$/;
const TABLE_RULE = /^\|?\s*:?-{2,}:?\s*(?:\|\s*:?-{2,}:?\s*)*\|?$/;

/** The signs inside a line. Only what markdown itself reads as a sign: a `**` in a path (`src/**` + `/x.ts`), a lone `*` and the
 *  underscores of a name stay. */
function unsignLine(line: string): string {
  return line
    .replace(/!?\[([^\][\n]{1,300})\]\(https?:\/\/[^\s)]{1,2000}\)/g, '$1')
    .replace(/(`{1,3})([^`\n]+)\1(?!`)/g, (_all, _ticks, code: string) => code.trim())
    .replace(/(?<![\w/\\*.])(\*{2,3})(?=[^\s*/])([^\n]*?[^\s*/])\1(?![\w/*])/g, '$2')
    .replace(/(?<![\w/\\*.])__(?=[^\s_])([^\n]*?[^\s_])__(?![\w/.(])/g, '$1')
    .replace(/(?<![\w/\\*.])\*(?=[^\s*/.])([^*\n]*?[^\s*/])\*(?![\w/*.])/g, '$1')
    .replace(/~~(?=\S)([^\n]*?\S)~~/g, '$1')
    // A pair the agent cut in two: the sign that opens it, with nothing to close it.
    .replace(/(?<![\w/\\*.])\*\*(?=[^\s*/.])/g, '');
}

/** Markdown as plain words for a place of one line: its signs gone, list items and table cells parted by " · ". */
export function unsigned(text: string): string {
  let out = '';
  let after = false; // the last words were an item, a row or a heading
  let fence = false;
  let gap = false;
  const add = (words: string, item: boolean) => {
    if (words === '') return;
    const part = out !== '' && (item || (after && gap)) && !/[:·]$/.test(out) ? ' · ' : out === '' ? '' : ' ';
    out += part + words;
    after = item;
    gap = false;
  };
  for (const raw of text.split('\n')) {
    let line = raw.trim();
    if (/^(?:`{3,}|~{3,})[^`]*$/.test(line)) { fence = !fence; continue; }
    if (line === '') { gap = true; continue; }
    if (fence) { add(line, false); continue; }
    if (RULE.test(line) || (line.includes('|') && TABLE_RULE.test(line))) continue;
    line = line.replace(/^(?:>\s*)+/, '');
    const heading = /^#{1,6}\s+/.test(line);
    const item = /^[-*+]\s+/.test(line);
    const table = line.length > 2 && line.startsWith('|') && line.endsWith('|');
    if (heading) line = line.replace(/^#{1,6}\s+/, '').replace(/\s+#+$/, '');
    if (item) line = line.replace(/^[-*+]\s+(?:\[[ xX]\]\s+)?/, '');
    if (table) line = line.slice(1, -1).split('|').map((c) => c.trim()).filter(Boolean).join(' · ');
    add(unsignLine(line), heading || item || table);
    if (heading) gap = true;
  }
  return out;
}

const signless = (scrubbed: string): string => scrubSecrets(unsigned(scrubbed));

/** A task's report on one line (a list's second line, a tooltip): no machine's beginning, no markdown signs. The agent's short
 *  words at the start of a last report (`done: `, `failed: `) stay, as a list has no other place for them; a full beginning that
 *  says the task did not end well leaves the same short word. */
export function reportLine(text: string, max: number): string {
  const r = reportOf(text);
  const words = signless(r.body);
  return plainLine(r.state && r.state !== 'done' ? `${r.state}: ${words}` : words, max);
}

const ID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const FIRST_ID = new RegExp(`^(\\s*\\[[a-z_]+\\]\\s+)${ID}\\s+(?=")`, 'i');
const ON_ID = new RegExp(`^(\\s*\\[[a-z_]+\\]\\s+[^"\\n]{0,80}?)\\s+on\\s+${ID}(?=\\s+")`, 'i');
const LONE_ID = new RegExp(`^(\\s*\\[[a-z_]+\\])\\s+${ID}(?=\\s+on\\b)`, 'i');
const ANY_ID = new RegExp(`(?<![\\w-])(?:${ID}|[0-9a-f]{24})(?![\\w-])`, 'gi');

const TITLED_ID = new RegExp(`(?<![\\w-])${ID}\\s+(?=")`, 'gi');
/** The agent's mark at the start of a row ("[stop] ", "[not sent] "): written for the Bot, which reads the same text. */
const MARK = /^\s*\[[a-z_]+(?: [a-z_]+)?\]\s+(?=\S)/i;

/** The words of any other row about a task or a chat app (it ended, it was stopped, an error), on one line, with neither the
 *  agent's mark (the row's head says its kind), markdown signs nor long numbers. A number right before a quoted title names what
 *  the title names, so it goes; one elsewhere in a sentence is shown short. `short`: something was shortened, so the raw text
 *  says more. A `[gate]` row quotes the command that was decided: it stays as it is, mark and signs. */
export function rowWords(text: string): { words: string; short: boolean } {
  const scrubbed = scrubSecrets(text);
  const named = scrubbed.replace(ON_ID, '$1').replace(FIRST_ID, '$1').replace(LONE_ID, '$1');
  const words = /^\s*\[gate\]/.test(named) ? named : signless(named.replace(MARK, '').replace(TITLED_ID, ''));
  const shown = words.replace(ANY_ID, (id) => `${id.slice(0, 4)}…${id.slice(-4)}`);
  return { words: plainLine(shown, Infinity), short: shown !== words };
}
