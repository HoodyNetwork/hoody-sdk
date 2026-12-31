// The tools a rule or a hook can name, as this computer's agent lists them (read only), and a hook's tool names as a list.
// A rule stores its tools as names. A hook stores one text, its matcher: names with "|" between them, or a pattern (a regular
// expression). The agent takes its own names and Claude Code's names for the same tools.
import { useStrings, type Option } from '@kit';
import toolNames from '../../agents/toolNames.strings.en.json';
import { useCatalogue } from '../../agents/toolsData';

/** An answer that is not the whole list: the picker says it could not read the names (never "none here"). */
export const NOT_A_LIST: object = Object.freeze({});

export interface ToolList {
  known: readonly Option<string>[] | undefined;
  loading: boolean;
  error: unknown;
  onRetry: () => void;
}

/** The agent's tool catalogue as a picker's options. A name it does not hold can still be typed. */
export function useToolList(enabled: boolean): ToolList {
  const tn = useStrings(toolNames);
  const catalogue = useCatalogue(enabled);
  return {
    known: catalogue.data ? catalogue.data.map((x) => {
      const key = `name.${x.name}`;
      return { value: x.name, label: x.name, ...(key in toolNames ? { description: tn(key as keyof typeof toolNames) } : {}) };
    }) : undefined,
    loading: catalogue.isPending,
    error: catalogue.error || catalogue.data === null ? (catalogue.error ?? NOT_A_LIST) : undefined,
    onRetry: () => void catalogue.refetch(),
  };
}

/** The events that are not about a tool. */
export const NO_TOOL: ReadonlySet<string> = new Set(['Notification', 'PreCompact', 'SessionEnd', 'SessionStart', 'Stop', 'SubagentStart', 'SubagentStop', 'UserPromptSubmit']);

/** A matcher as the list of its names, or null for one that is more than names with "|" between them (a group, a class, a space, a character
 *  outside plain ASCII): cutting such a one at "|" would show parts that mean nothing alone. Joining the list again gives the
 *  very same text. */
export function namesOf(matcher: string): string[] | null {
  if (matcher === '') return [];
  const parts = matcher.split('|');
  return parts.every((p) => /^[\x21-\x7e]+$/.test(p) && !/[,()[\]{}\\]/.test(p)) ? parts : null;
}

/** The names picked or typed, as the matcher a hook stores. */
export const matcherOf = (names: readonly string[]): string => names.flatMap((n) => n.split('|')).filter((n) => n !== '').join('|');

/** One of the agent's own tool names as words, for a sentence on the page ("write_file" is "Write file"). Any other name as it is: a
 *  server's tool, a pattern. Where a person decides on the exact name (a window, a review) it stands as it is stored. */
export const toolWords = (name: string): string => (/^[a-z]+(_[a-z]+)*$/.test(name) ? name[0]!.toUpperCase() + name.slice(1).replace(/_/g, ' ') : name);

/** Claude Code's names the agent takes for its own tools. */
const CLAUDE_NAMES: ReadonlySet<string> = new Set(['Bash', 'Edit', 'MultiEdit', 'Write', 'Delete', 'Read', 'Glob', 'LS', 'Grep', 'Task', 'TodoWrite', 'TodoRead', 'WebSearch', 'WebFetch']);

/** A name the agent's list does not hold but that still means something to it: Claude Code's name for a tool, or a pattern. */
export const alsoTaken = (name: string): boolean => CLAUDE_NAMES.has(name) || !/^[A-Za-z0-9_]+$/.test(name);
