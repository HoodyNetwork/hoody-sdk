// What an agent says a call is for, for its approval: the agent's own words, taken from the call as it was sent. They are a claim, not a
// check: the card says whose words they are, and the call itself stands under them.
import { clean, scrubSecrets, type InputPart } from './code';

type Params = Record<string, unknown> | null | undefined;
const words = (v: unknown): string => (typeof v === 'string' ? clean(scrubSecrets(v), 300).text.replace(/\s+/g, ' ').trim() : '');

/** Hoody's agent and Codex say why in `reason`; Claude Code says it of a command in `description`. */
function whyKey(params: Params): 'reason' | 'description' | null {
  if (!params) return null;
  return (['reason', 'description'] as const).find((k) => (k === 'reason' || typeof params.command === 'string') && words(params[k]) !== '' && words(params[k]) !== 'N/A') ?? null;
}
/** One line for a place that names what waits. */
export function whyOf(params: Params): string {
  const k = whyKey(params);
  return k ? words(params?.[k]) : '';
}

/** A command without the script handed to it, only where the shell runs nothing in that script (its end mark is quoted) and nothing
 *  follows it. Any other command as it is. */
function withoutScript(command: string): string {
  const m = /^([^\n]*?)<<-?[ \t]*(['"])(\w+)\2[ \t]*\n([\s\S]*)$/u.exec(command);
  if (!m) return command;
  const lines = m[4]!.split('\n');
  return lines.findIndex((l) => l.replace(/^\t+/u, '') === m[3]) === lines.length - 1 ? m[1]! : command;
}
/** The program a command starts, only where it is one plain command: of several, naming the first would say too little. Its keys hidden. */
export function programOf(command: string): string {
  const line = withoutScript(scrubSecrets(command).trim()).trim();
  if (/[;&|`$()<>\n]/u.test(line)) return '';
  return /^(?:\w+=\S*\s+)*([\w./+-]{1,40})(?=\s|$)/u.exec(line)?.[1]?.split('/').pop() ?? '';
}

/** The card's parts without the reason, and the reason by itself. A reason with something hidden in it (marked) stays where it is, as
 *  written: it is part of what the person has to read. */
export function liftWhy(parts: readonly InputPart[], params: Params): { why: string; parts: InputPart[] } {
  const k = whyKey(params);
  const at = k ? parts.findIndex((x) => x.k === 'kv' && x.name === k && !x.marked) : -1;
  const rest = parts.filter((_, i) => i !== at);
  // Short words that came with a command are read before it. Longer ones stay under it: they would push the command out of sight.
  const said = typeof params?.command === 'string' ? rest.findIndex((x) => x.k === 'rich' && x.text.length <= 300 && !x.text.includes('\n')) : -1;
  const code = rest.findIndex((x) => x.k === 'code');
  if (code >= 0 && said > code) rest.splice(code, 0, ...rest.splice(said, 1));
  return { why: at < 0 ? '' : whyOf(params), parts: rest };
}
