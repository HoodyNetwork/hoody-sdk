// Public hrefs of the scripts page: the only file other pages may import from this folder.
import { EXEC_DEFAULT, portAddress, type Target } from '@core';
import { aliasesFor, excluded, execOf, friendlyName, fromHandoff, inFolder, isScript, routeWords } from './logic';
import { describeFile } from './routePattern';

/** A new, empty temporary terminal (terminal-0, `ephemeral`, like Computers' Open terminal): no `cmd`, nothing typed in. */
export function terminalUrl(base: string): string {
  if (!base) return '';
  try {
    const u = new URL(base);
    u.search = '';
    u.searchParams.set('ephemeral', 'true');
    return u.toString();
  } catch {
    return '';
  }
}

export function scriptTerminal(target: Target | null, computer: string): string {
  return target && target.container?.id === computer
    ? terminalUrl(portAddress(target.project, target.container, 0, 'terminal'))
    : '';
}

// The addresses themselves are in the kit's light file: this one also names scripts in words, which needs all of the page's logic.
export { scriptLinks as links } from '@kit/path/pages.pure';

// The script path and the Schedules hand-off code, one implementation for every page that links here.
export { itemId, normRel, toHandoff, fromHandoff } from './logic';

/** A dynamic or catch-all script (`users/[id].ts`) in the words the Scripts page lists it by ("Users by id"), from its root-relative path;
 *  null for a static address (its file name says it), a file exec does not serve, or a path outside a folder. */
export function routeName(rootRel: string): string | null {
  const info = describeFile(inFolder(rootRel));
  return info ? routeWords(info) : null;
}

/** A hand-off script path (folder 1, scope-relative, as Logs and Schedules carry it) in the Scripts page's words: a dynamic or
 *  catch-all one by routeName, anything else as given. */
export function handoffName(script: string): string {
  const rootRel = fromHandoff(script);
  return (rootRel !== null ? routeName(rootRel) : null) ?? script;
}

/** The one path a script of folder 1 answers on (`default/1/api/hello.ts` → `/api/hello`), from its root-relative path; null for a
 *  dynamic script (it has no one path), a file exec does not serve, or another folder. */
export function staticPath(rootRel: string): string | null {
  if (execOf(rootRel) !== EXEC_DEFAULT || !isScript(rootRel) || excluded(rootRel)) return null;
  const info = describeFile(inFolder(rootRel));
  return info?.kind === 'static' ? info.pattern : null;
}

/** How Exec picks among the scripts a path matches: a plain address first, then a parameter, then a catch-all. */
const ROUTE_ORDER = ['static', 'param', 'catchAll', 'optionalCatchAll'] as const;

/**
 * The script a public link opens (an exec alias: its folder and its path), from that folder's script list (the list read's
 * rows, root-relative paths, labels from their magic comments), in the Scripts page's words: its path and the name the
 * page lists it by. The same match as the script's own Public link list (aliasesFor); when several scripts match the
 * path, the one Exec routes to (a plain address before a parameter before a catch-all), and none when that is a tie.
 * null for a link whose caller picks the path, or when no listed script answers the path (deleted or moved).
 */
export function scriptOfLink(
  rows: readonly { path?: string; magicComments?: { label?: string } }[],
  link: { index: number; target: string; anyPath?: boolean },
): { rootRel: string; name: string } | null {
  if (link.anyPath) return null;
  const alias = { id: 'link', url: '', program: 'exec', index: link.index, target_path: link.target, allow_path_override: false, enabled: true };
  const hits = rows.filter((r) => {
    const p = r.path ?? '';
    return isScript(p) && !excluded(p) && inFolder(p) !== null && aliasesFor([alias], p).length > 0;
  });
  for (const kind of ROUTE_ORDER) {
    const at = hits.filter((r) => describeFile(inFolder(r.path ?? ''))?.kind === kind);
    if (at.length === 1) return { rootRel: at[0]!.path!, name: friendlyName(at[0]) };
    if (at.length > 1) return null;
  }
  return null;
}
