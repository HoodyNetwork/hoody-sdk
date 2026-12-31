// Where a short address goes, in words: one implementation for the ports tab, a computer's Programs & addresses and the list
// of Web addresses (they take it from ../links.ts, which loads it only when it shows).
import { aliasAtPort, execIndex, type AliasRow, type Target } from '@core';
import { Link, useStrings } from '@kit';
import type { ReactNode } from 'react';
import { scriptOfLink } from '../../scripts/links';
import { useFolderScripts } from '../data';
import strings from '../strings.en.json';

/** The Hoody programs an alias can open (its program, by the slug in its address), named as the Computers page names them;
 *  any other program shows as one the Hub doesn't know. */
const PROGRAMS = ['agent', 'terminal', 'display', 'files', 'browser', 'code', 'notes', 'workspaces', 'sqlite', 'pipe', 'cron', 'notifications', 'exec', 'curl', 'watch'] as const;
type AliasProgram = (typeof PROGRAMS)[number];
const isKnownProgram = (p: string): p is AliasProgram => (PROGRAMS as readonly string[]).includes(p);

/** A script link's path as people write it: the query dropped, an empty path is the folder's home address. */
const pathOf = (target: string | undefined): string => (target ?? '').split('?')[0] || '/';

export interface GoesToProps {
  a: Pick<AliasRow, 'port' | 'program' | 'target' | 'anyPath'>;
  /** The computer the address belongs to; absent: the current one. Null: not known, so its scripts can't be checked. */
  target?: Target | null;
  /** The Hub path of one of that computer's scripts (its root-relative path), or null when it cannot be selected. */
  scriptHref?: (rootRel: string) => string | null;
  /** The Hub path of that computer's Desktop. */
  desktopHref?: string;
}

/**
 * Exactly what an alias goes to. A port alias: its port. A program alias: the program by name and its instance (the number
 * in its address), Desktop linking to the computer's Desktop tab. A script's public link (program exec): the script it
 * opens, named and linked as the Scripts page lists it, found in its folder's script list (read once per folder, shared
 * by every row of that folder); while that list is out, or when it can't be read, the link's path with what is known; a
 * path no listed script answers is a script that no longer exists. A program the Hub doesn't know is said to be one.
 */
export function GoesTo({ a, target, scriptHref, desktopHref }: GoesToProps): ReactNode {
  const t = useStrings(strings);
  const script = a.program === 'exec';
  const folder = useFolderScripts(a.port, script && !a.anyPath && target !== null, target ?? undefined);
  if (aliasAtPort(a)) return t('pa.aliases.port', { port: a.port });
  if (!a.program || !isKnownProgram(a.program)) return t('pa.to.unknown');
  if (!script) {
    const text = t('pa.to.instance', { name: t(`pa.aliases.program.${a.program}`), n: a.port });
    return a.program === 'display' && desktopHref ? <Link href={desktopHref} variant="nav">{text}</Link> : text;
  }
  if (a.anyPath) return t('pa.to.scriptAny');
  const path = a.port === 1 ? pathOf(a.target) : t('pa.to.inFolder', { path: pathOf(a.target), n: a.port });
  // A folder number no script folder has (0, the API's default for none) is never read: it can't be checked.
  if (folder.failed || target === null || !execIndex(a.port)) return t('pa.to.scriptUnchecked', { path });
  if (!folder.data) return t('pa.to.scriptReading', { path });
  const found = scriptOfLink(folder.data, { index: a.port, target: a.target ?? '' });
  if (!found) return t('pa.to.scriptGone', { path });
  const text = t('pa.to.script', { name: found.name, path });
  const href = scriptHref?.(found.rootRel);
  return href ? <Link href={href} variant="nav">{text}</Link> : text;
}
