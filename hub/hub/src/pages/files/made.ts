// A finished copy or move, said where its folder is not on screen: the dialog has closed and the folder shown looks as it did before.
import { capture } from '@core';
import { showToast, useStrings } from '@kit';
import { useCallback, useMemo } from 'react';
import type { FilesComputer } from './data';
import { middleName } from './kind';
import { displayName } from './logic';
import strings from './places/frame.strings.en.json';
import { useBrowse } from './reach/reach';
import type { TransferKind } from './Transfer.pure';

/** Longer than a plain line: it has a button to reach. */
const MADE_MS = 10_000;

// The dialog and both panes can see the same proof, so each send is said once in this tab. An op is one press and never comes
// back once settled: a reload or another tab has its own reads and its own proof.
const said = new Set<string>();
function firstNotice(op: string): boolean {
  if (said.has(op)) return false;
  said.add(op);
  if (said.size > 256) said.delete(said.values().next().value!);
  return true;
}

/** An item with the `op` of its send is said once, whoever sees it first. */
type MadeItem = string | { name: string; op: string };

export type SayMade = (how: TransferKind, items: readonly MadeItem[], dest: string) => void;

/** `onScreen`: the folders of this computer that are drawn now; nothing is said of them. It reads the page's address. */
export function useSayMade(c: FilesComputer, onScreen: readonly string[]): SayMade {
  const t = useStrings(strings);
  const browse = useBrowse();
  // The realm this computer was shown in: a copy that ends after a switch away from it is not said in the next one.
  // eslint-disable-next-line react-hooks/exhaustive-deps -- taken once for each computer
  const from = useMemo(() => capture(), [c.id]);
  return useCallback((how, items, dest) => {
    const names = items.flatMap((item) => typeof item === 'string' ? [item] : firstNotice(item.op) ? [item.name] : []);
    const only = names[0];
    if (only === undefined || onScreen.includes(dest)) return;
    const folder = displayName(dest);
    showToast({
      title: names.length === 1
        ? t(how === 'copy' ? 'made.copied' : 'made.moved', { name: middleName(displayName(only)), folder })
        : t(how === 'copy' ? 'made.copiedMany' : 'made.movedMany', { count: names.length, folder }),
      tone: 'ok',
      action: { from, label: t('made.open'), onAction: () => browse(c, dest, names.length === 1 ? only : undefined) },
    }, MADE_MS);
  }, [t, browse, c, onScreen, from]);
}
