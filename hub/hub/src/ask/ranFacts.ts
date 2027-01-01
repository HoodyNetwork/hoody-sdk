// What a step carries besides its one-line summary: the purpose its agent gave with it and, of a command, the whole command, what it wrote,
// its exit code and how long it took. Read from the agent's own frames (event.tool_call `arguments` and `reason`, event.tool_result `output`
// and `elapsed_ms`) and from the saved transcript (the call's `input`, the result's `output`): the same facts, so a chat opened again reads
// as it did while it ran. (The saved transcript names no time a step took.) Nothing is worked out from the words of a command.

import { clean, scrubSecrets } from '../kit/agent/code';

/** What is kept of one output: its end, as the end says how it went. */
export const OUT_MAX = 8000;
/** A command longer than this is kept as its summary only (named as shortened). */
const CMD_MAX = 20_000;
/** A reason longer than this is none. It is never shortened here: a key cut in two is no longer known as one. */
const WHY_MAX = 4000;

export interface RanFacts {
  /** The whole command as it was given to the shell. */
  cmd?: string;
  /** The agent's own words for what the step is for. */
  purpose?: string;
  /** A command's result was read: without `out` it wrote nothing. */
  known?: true;
  /** The end of what it wrote. */
  out?: string;
  /** Lines of the output before `out` that are not kept. */
  outCut?: number;
  /** Its exit code, when that is not 0. */
  exit?: number;
  /** How long it ran, by the computer's own clock (ms). */
  ms?: number;
}

const isShell = (name: string): boolean => /bash|shell|exec/i.test(name);
const rec = (v: unknown): Record<string, unknown> => (v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const words = (v: unknown): string => (typeof v === 'string' ? v.trim().replace(/\s+/gu, ' ') : '');

/** Hoody's agent and Codex say why in `reason`; Claude Code says it of a command in `description`. */
export function callFacts(name: string, input: unknown, reason?: unknown): { ran?: RanFacts } {
  const x = rec(input);
  const shell = isShell(name) && typeof x.command === 'string';
  const purpose = [reason, x.reason, shell ? x.description : ''].map((v) => (typeof v === 'string' && v.length <= WHY_MAX ? words(scrubSecrets(v)) : '')).find((v) => v !== '' && v !== 'N/A');
  const ran: RanFacts = {
    ...(shell && (x.command as string).length <= CMD_MAX ? { cmd: x.command as string } : {}),
    ...(purpose ? { purpose } : {}),
  };
  return Object.keys(ran).length ? { ran } : {};
}

/** What a search in the logs looked for: the agent sends no summary of that call, so it is read from the call's own filters. */
export function logsAsked(name: string, input: unknown): string {
  if (name !== 'query_logs') return '';
  const x = rec(input);
  const list = (Array.isArray(x.sources) ? x.sources : [x.sources]).map(words);
  return [words(x.text) && `"${words(x.text)}"`, ...list, words(x.host), words(x.min_level), words(x.event_type), words(x.since)].filter(Boolean).join(', ');
}

/** The agent ends the output of a command that ended with a code other than 0 with this line: with a colon where it runs the command
 *  itself, without one where it runs it on another computer, there with a word on a cut output after it. */
const EXIT = /(?:^|\n)\[exit code:? (-?\d{1,10})\](\n\[output truncated at 64KB per stream\])?$/u;
/** The agent calls every command on a computer that ended with a code other than 0 an error. The number alone does not say that something
 *  went wrong (a search that finds nothing ends with 1), so it is said as a fact. A time limit, a command that could not run and a failure
 *  the agent names itself say so in their own words or code, and stay failures. */
export const endedWithCode = (name: string, r: Record<string, unknown>): number | undefined => {
  const last = isShell(name) && typeof r.output === 'string' && !r.error_code && r.exit_code !== 0 ? EXIT.exec(r.output) : null;
  const code = Number(last?.[1] ?? 0);
  return code !== 0 && (typeof r.exit_code !== 'number' || r.exit_code === code) ? code : undefined;
};
// eslint-disable-next-line no-control-regex -- the escapes of a terminal are what is taken out
const ESCAPES = /\u001b\][^\u0007\u001b\n]*(?:\u0007|\u001b\\)|\u001b\[[0-?]*[ -/]*[@-~]/g;
/** As a terminal would show it in the end: no escapes, and of a line written over itself (a progress bar) the last state. */
const plain = (s: string): string => s.replace(ESCAPES, '').replace(/\r\n/g, '\n').split('\n')
  .map((l) => (l.includes('\r') ? l.split('\r').filter((x) => x !== '').at(-1) ?? '' : l)).join('\n');

/** A command's facts once its result is in, with those of its call. `mask` hides what one line gives away (logic.ts maskSecrets). Keys are
 *  hidden in the output as it was written, before its colours go and before it is cut: either could leave a part of one that is no longer
 *  known as a key. */
export function resultFacts(name: string, r: Record<string, unknown>, was?: RanFacts, mask: (line: string) => string = (l) => l): { ran?: RanFacts } {
  if (!isShell(name)) return {};
  const ms = typeof r.elapsed_ms === 'number' && Number.isSafeInteger(r.elapsed_ms) && r.elapsed_ms >= 0 ? { ms: r.elapsed_ms } : {};
  // The agent names the exit code by itself, 0 included: a command that worked may well have printed such a line. Only where it is not
  // named (an older agent, the saved transcript) the last line says it.
  const named = typeof r.exit_code === 'number' && Number.isSafeInteger(r.exit_code) ? r.exit_code : undefined;
  // An older agent leaves the output of a command out of its result.
  if (typeof r.output !== 'string') return was || ms.ms !== undefined || named ? { ran: { ...was, ...ms, ...(named ? { exit: named } : {}) } } : {};
  const last = EXIT.exec(r.output), tail = last && Number(last[1]) !== 0 && (named === undefined || named === Number(last[1])) ? last : null;
  const exit = named ?? Number(tail?.[1] ?? 0);
  const said = tail ? r.output.slice(0, tail.index) + (tail[2] ?? '') : r.output;
  // Characters that never show go before a line is masked: one inside a name would hide that a secret follows it.
  // Masked from the end up, as far as is kept: the lines before that are only counted (a mask never adds or takes a line break).
  const lines = clean(plain(scrubSecrets(said)), 0, { code: true }).text.split('\n'), ends: string[] = [];
  let left = lines.length, size = -1;
  while (left > 0 && size <= OUT_MAX) {
    const line = mask(lines[--left]!), kept = ends.length ? line : line.replace(/\s+$/u, '');
    if (kept === '' && !ends.length) continue;
    ends.push(kept);
    size += kept.length + 1;
  }
  const end = ends.reverse().join('\n');
  // Cut at a whole line; one line longer than what is kept shows its own end, marked.
  const long = end.length > OUT_MAX;
  const next = long ? end.indexOf('\n', end.length - OUT_MAX - 1) : -1;
  const from = !long ? 0 : next < 0 ? end.length - OUT_MAX : next + 1;
  const before = ends.length ? left + end.slice(0, from).split('\n').length - 1 : 0;
  const out = (long && next < 0 ? '…' : '') + end.slice(from);
  return { ran: {
    ...was, ...ms, known: true,
    ...(out ? { out } : {}),
    ...(before ? { outCut: before } : {}),
    ...(exit !== 0 ? { exit } : {}),
  } };
}
