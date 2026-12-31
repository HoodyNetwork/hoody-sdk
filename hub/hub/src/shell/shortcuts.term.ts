// The global shortcut list in the terminal: generated from what the terminal keymap binds (src/term/shell/keymap.ts),
// which binds the same TABLE the web shows, with the terminal's own chord where a web one cannot work (TERM_CHORDS:
// Agent is Alt+J, Ctrl+J being a line feed). A TABLE row the terminal does not bind is left out; the terminal's own
// keys (q, Ctrl+C, Ctrl+Z, Tab) and its limits follow as a group of their own. Mod is Ctrl.
// A g-jump to a page this load hides is left out (the keymap ignores it too).
import { useMemo } from 'react';
import type * as Web from './shortcuts';
import { useStrings } from '@kit/strings';
import { JUMPS } from './keys.pure';
import { usePagesServed } from './pageLinks';
import { TABLE, type Label } from './shortcuts.pure';
import strings from './strings.en.json';
import { COMPONENT_GROUPS, SHELL_ROWS, TERM_CHORDS, TERMINAL_ROWS } from '../term/shell/keymap';
import { useCommandsPresent, useSearchFieldPresent } from '../term/prim/searchPresence';
import { SIDEBAR_MIN_COLS, useTerminalSize } from '../term/prim';
import termStrings from '../term/shell/strings.en.json';
import agentStrings from '@kit/agent/Conversation.strings.en.json';

export type { ShortcutRow, ShortcutGroup } from './shortcuts';
export { TABLE } from './shortcuts.pure';

/** Provides the shortcut controls available to terminal pages. */
export const useShortcuts: typeof Web.useShortcuts = () => {
  const t = useStrings(strings);
  const tt = useStrings(termStrings);
  const served = usePagesServed();
  const hidden = Object.values(JUMPS).filter((id) => !served(id)).join(' ');
  // `/` is listed while the screen holds a search field, or, without one, a message box whose commands it opens (with neither
  // the key only says there is no search).
  const search = useSearchFieldPresent();
  const commands = useCommandsPresent();
  const ta = useStrings(agentStrings);
  // Below the sidebar's width `[` opens the page list as a menu (TermShell's sidebar action), not the sidebar.
  const compact = useTerminalSize().width < SIDEBAR_MIN_COLS;
  return useMemo(() => {
    const label = (msg: Label): string => (compact && msg === 'keys.sidebar' ? tt('keys.sidebarCompact') : msg === 'keys.search' && !search ? ta('agent.slash') : t(msg));
    const gone = new Set(hidden.split(' ').filter(Boolean));
    const bound = new Set(SHELL_ROWS.filter((r) => !gone.has(r.jump ?? '')).map((r) => r.msg));
    const shared = TABLE.map((g) => ({
      id: g.id,
      title: t(g.title),
      rows: g.rows
        .filter((r) => (COMPONENT_GROUPS.includes(g.id) || bound.has(r.msg)) && (r.msg !== 'keys.search' || search || commands))
        .map((r) => ({ keys: (TERM_CHORDS[r.msg] ?? r.keys).map((k) => k.replace('Mod', 'Ctrl').replace(' ', '+')), label: label(r.msg) })),
    })).filter((g) => g.rows.length > 0);
    const own = { id: 'terminal', title: tt('keys.group.terminal'), rows: TERMINAL_ROWS.map((r) => ({ keys: r.keys.map((k) => k.replace(' ', '+')), label: tt(r.msg) })) };
    return [...shared, own];
  }, [t, tt, ta, hidden, search, commands, compact]);
};
