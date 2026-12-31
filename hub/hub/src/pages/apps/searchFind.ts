// The apps Jump to offers by name (manifest searchFind; the shell loads this, never the page): "Open an app: Firefox".
// What there is to find is the running computer's own: the apps ready to install, the programs its system search finds,
// and the coding agents the launcher lists. Matched by name only. An app of the shelf leads to its own view in Apps,
// another program to the launcher with its name typed; an address alone never starts a program.
import { fixtureComputer, fixtureModeActive, useCurrentComputer } from '@core';
import { foldText, useShellData, useStrings, type SearchFound } from '@kit';
import { useEffect, useMemo, useState } from 'react';
import { appIcon } from './categories';
import { useCatalog, useSystemFind } from './data';
import { FIND_MIN, findView } from './logic';
import { openable } from './launch/pick';
import { links } from './links.pure';
import { appHref, shelfOf } from './shelf/things';
import strings from './strings.en.json';

/** The most apps offered for one text: the launcher has the whole list. */
export const FOUND_MAX = 5;
/** How long typing pauses before the computer's programs are searched. */
const PAUSE_MS = 250;

/** Another name people know an app of the shelf by, said beside its own when it was looked for (the search keeps only rows
 *  whose words hold the typed ones). Names of programs, in every language the same. */
const ALSO: Readonly<Record<string, string>> = { vscodium: 'VS Code' };

/** The words that name an app: the typed text without the words of "Open an app" itself ("open firefox"). */
export function namePart(q: string, action: string): string {
  const said = action.toLowerCase().split(/\s+/);
  const typed = q.trim().split(/\s+/);
  const last = typed.length - 1;
  return typed.map((w, i) => (i < last && said.includes(w.toLowerCase()) ? '' : w)).filter(Boolean).join(' ');
}

/** Every typed word starts a word of the name, as Jump to's own matcher reads a label. */
export function nameMatches(name: string, words: string): boolean {
  const parts = (s: string) => foldText(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const own = parts(name);
  const typed = parts(words);
  return typed.length > 0 && typed.every((w) => own.some((x) => x.startsWith(w)));
}

/** The computer shown: its name, and whether it runs. Null: none. */
function useShown(): { name: string; running: boolean } | null {
  const target = useCurrentComputer();
  const { computers } = useShellData();
  if (!target) return null;
  const id = target.container.id;
  const row = computers.find((c) => c.id === id);
  if (row) return { name: row.name, running: row.running ?? true };
  return { name: (fixtureModeActive() ? fixtureComputer(id)?.name : undefined) ?? '', running: true };
}

export default function useAppsFound(q: string): readonly SearchFound[] | null {
  const t = useStrings(strings);
  const words = namePart(q, t('launch.action'));
  const [asked, setAsked] = useState('');
  useEffect(() => {
    const id = setTimeout(() => setAsked(words), PAUSE_MS);
    return () => clearTimeout(id);
  }, [words]);
  const shown = useShown();
  const on = shown?.running === true && words.length >= FIND_MIN;
  // Null: no computer is asked (undefined would be the current one).
  const starters = useCatalog('', on ? undefined : null).data;
  const system = useSystemFind(on ? asked : '', on ? undefined : null);
  const where = shown?.name;
  return useMemo(() => {
    if (!on) return null;
    // An earlier text's programs are not this text's: they wait for their own answer.
    const own = asked === words && system ? system : {};
    const found = [
      ...shelfOf(findView('', starters ?? [], {}).list.filter(openable)).map((x) => ({ name: x.name, icon: x.agent ? x.agent.mark : appIcon(x.item.id, x.name) ?? 'apps' as const, to: appHref.thing(x), also: ALSO[x.key] })),
      ...findView(words, starters ?? [], own).list.filter(openable).map((i) => ({ name: i.name, icon: appIcon(i.id, i.name) ?? 'apps' as const, to: links.find(i.name), also: undefined })),
    ].filter((a) => nameMatches(a.name, words) || (a.also !== undefined && (nameMatches(a.also, words) || nameMatches(a.also.replace(/\s/g, ''), words))));
    const seen = new Set<string>();
    const rows = found.filter((a) => {
      const k = a.name.toLowerCase();
      return seen.has(k) ? false : (seen.add(k), true);
    });
    return rows.slice(0, FOUND_MAX).map((a) => ({
      id: a.name.toLowerCase(),
      label: t('found.open', { name: a.also && !nameMatches(a.name, words) ? `${a.name} (${a.also})` : a.name }),
      to: a.to,
      icon: a.icon,
      ...(where ? { where } : {}),
    }));
  }, [on, words, asked, starters, system, where, t]);
}
