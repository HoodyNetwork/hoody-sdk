// What an agent's shell command did in Hoody Notes, by its exact ids: `hoody notes <group> <verb> --node-id <id>`, with the computer it
// names (-c, --computer) or none. Read as a shell reads it: quotes, `&&`, `;`, pipes. A part that holds a variable, a substitution or a
// pattern says nothing, nor does anything after a here-document. Words of a page or of a message never come here, only the command that ran.
// The Hub asks Notes for each id before it uses one (ThingMark.tsx), so a command that only looks like one leads nowhere. Pure.

export interface NoteCall {
  /** The computer as the command names it (an id, or a name); absent: the one it ran on. */
  readonly on?: string;
  readonly notebook?: string;
  readonly id: string;
  /** `read`: it looked at the note, or its change is not certain. */
  readonly did: 'read' | 'changed' | 'deleted';
  /** The text it added at the end, line by line. */
  readonly added?: readonly string[];
}

/** At most so many calls of one command, lines of one call and characters of one line are kept. */
const CALLS = 20, LINES = 40, CHARS = 300;
const COMMAND_MAX = 100_000;
const ID = /^[A-Za-z0-9_-]{8,64}$/u;
const BOOK = /^[A-Za-z0-9_-]{1,64}$/u;
const WHERE =/^[A-Za-z0-9._-]{1,80}$/u;

/** One part of a command line. `sure`: with the whole line gone well, this part went well too. */
interface Part { words: string[]; sure: boolean }

function partsOf(line: string): Part[] {
  const out: Part[] = [];
  // `perhaps`: after `||` a part runs only when the one before it failed.
  let words: string[] = [], word: string | null = null, plain = true, skip = false, perhaps = false;
  const endWord = () => { if (word !== null) { if (skip) skip = false; else words.push(word); } word = null; };
  const endPart = (sure: boolean) => { endWord(); if (words.length > 0) out.push({ words: plain ? words : [], sure: sure && !perhaps }); words = []; plain = true; skip = false; };
  for (let i = 0; i < line.length; i += 1) {
    const c = line[i] as string, next = line[i + 1];
    if (c === "'") {
      const to = line.indexOf("'", i + 1);
      if (to < 0) return out;
      word = (word ?? '') + line.slice(i + 1, to);
      i = to;
    } else if (c === '"') {
      word ??= '';
      for (i += 1; line[i] !== '"'; i += 1) {
        if (i >= line.length) return out;
        if (line[i] === '\\' && /["\\$`\n]/u.test(line[i + 1] ?? '')) { i += 1; if (line[i] !== '\n') word += line[i]; }
        else { if (line[i] === '$' || line[i] === '`') plain = false; word += line[i]; }
      }
    } else if (c === '\\') {
      if (next !== undefined && next !== '\n') word = (word ?? '') + next;
      i += 1;
    } else if (c === ' ' || c === '\t') endWord();
    else if (c === '&' && next === '&') { endPart(true); i += 1; }
    else if (c === '|' && next === '|') { endPart(false); out.forEach((x) => { x.sure = false; }); perhaps = true; i += 1; }
    else if (c === ';' || c === '\n' || c === '|' || c === '&') {
      endPart(false);
      if (c === ';' || c === '\n') perhaps = false;
      // What went wrong before a `;` or a pipe does not show in how the line ended.
      out.forEach((x) => { x.sure = false; });
    } else if (c === '<' && next === '<') return out;
    else if (c === '>' || c === '<') {
      if (word !== null && /^\d$/u.test(word)) word = null;
      endWord();
      if (next === '>') i += 1;
      if (line[i + 1] === '&') i += 1;
      skip = true;
    } else if (c === '#' && word === null) { const to = line.indexOf('\n', i); if (to < 0) break; i = to - 1; }
    else {
      if (/[$`(){}*?!]/u.test(c)) plain = false;
      word = (word ?? '') + c;
    }
  }
  endPart(true);
  return out;
}

const CHANGES: ReadonlySet<string> = new Set(['document update', 'document append', 'document set', 'nodes update', 'versions restore', 'records update']);
const DELETES: ReadonlySet<string> = new Set(['nodes delete', 'records delete']);

/** The notes a command worked on, in its order. `whole` false: only its beginning is known, and no change of it is certain. */
export function noteCalls(command: string, whole = true): readonly NoteCall[] {
  if (command.length > COMMAND_MAX || !command.includes('hoody') || !command.includes('--node-id')) return [];
  const out: NoteCall[] = [];
  for (const { words, sure } of partsOf(command)) {
    if (words[0] !== 'hoody') continue;
    const flags = new Map<string, string>(), names: string[] = [];
    for (let i = 1; i < words.length; i += 1) {
      const w = words[i] as string;
      if (!w.startsWith('-')) { names.push(w); continue; }
      const eq = w.startsWith('--') ? w.indexOf('=') : -1;
      if (eq > 0) { flags.set(w.slice(0, eq), w.slice(eq + 1)); continue; }
      const value = words[i + 1];
      if (value !== undefined && !/^--?[a-z]/u.test(value)) { flags.set(w, value); i += 1; }
    }
    const id = flags.get('--node-id'), on = flags.get('-c') ?? flags.get('--computer'), notebook = flags.get('--notebook-id');
    if (names[0] !== 'notes' || !id || !ID.test(id) || (on !== undefined && !WHERE.test(on)) || (notebook !== undefined && !BOOK.test(notebook))) continue;
    const what = `${names[1]} ${names[2]}`;
    const did = !DELETES.has(what) && !(CHANGES.has(what) && sure && whole) ? 'read' : DELETES.has(what) ? 'deleted' : 'changed';
    const text = did === 'changed' && what === 'document append' ? flags.get('--text') : undefined;
    const added = text?.split('\n').filter((x) => x.trim()).slice(0, LINES).map((x) => x.slice(0, CHARS));
    out.push({ ...(on ? { on } : {}), ...(notebook ? { notebook } : {}), id, did, ...(added?.length ? { added } : {}) });
    if (out.length === CALLS) break;
  }
  return out;
}

/** A tool call of the agent: its command as the call holds it. A call that came without its input has only its `summary`, which the agent
 *  shortens: no change of it is certain. Nor is one of a command sent to the background: the call ends before the command does. */
export function notesOf(tool: string, input: unknown, summary = ''): { notes?: readonly NoteCall[] } {
  if (tool !== 'bash') return {};
  const command = input && typeof input === 'object' ? (input as { command?: unknown }).command : undefined;
  const behind = !!input && typeof input === 'object' && (input as { background?: unknown }).background === true;
  const notes = typeof command === 'string' ? noteCalls(command, !behind) : input === undefined || input === null ? noteCalls(summary.replace(/^\$ /u, ''), false) : [];
  return notes.length > 0 ? { notes } : {};
}
