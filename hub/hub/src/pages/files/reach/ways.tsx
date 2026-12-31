// The ways to the files of the folders a computer has open, for what lists them: its storages (StorageTab, here with its ways)
// and the folders other computers share with it. A way is offered only for a folder the computer says is open, at a path its
// files program has; anything else gets one sentence, and no button.
import { computerStanding } from '@core';
import { useStrings } from '@kit';
import { useMemo, type ComponentProps } from 'react';
import { refreshFolders, useServed } from '../data';
import { StorageTab as PlainTab } from '../storage';
import { placed, useBackends, useMounts } from '../storage/data';
import type { FolderWay, StorageWays } from '../storage/ways';
import { useStorageMore } from './more';
import { useBrowse,useOutsideUrl, useWhyWords } from './reach';
import { mountWhy, pathWhy } from './reach.pure';
import strings from './strings.en.json';

type Computer = ComponentProps<typeof PlainTab>['computer'];

/** The ways to folders of `c`, by their paths; the files program is asked for each once, by its path alone. `again`: for those
 *  that got no good answer, once more. */
export function useFolderWays(c: Computer | undefined, paths: readonly string[]): { readonly to: (path: string | null) => FolderWay; readonly again: () => void } {
  const browse = useBrowse();
  const outside = useOutsideUrl();
  const say = useWhyWords();
  const ask = useMemo(() => [...new Set(paths)].filter((p) => pathWhy(p, undefined) === 'wait'), [paths]);
  const { of, again } = useServed(c, ask);
  const to = (path: string | null): FolderWay => {
    const why = pathWhy(path, path === null ? undefined : of.get(path));
    if (why !== null || !c || path === null) return { url: '', why: why === null || why === 'wait' ? null : say(why), ...(why === 'failed' ? { again } : {}) };
    return { browse: () => browse(c, path), url: outside(c, path), why: null };
  };
  return { to, again };
}

function useStorageWays(c: Computer): StorageWays {
  const t = useStrings(strings);
  const say = useWhyWords();
  // The tab's own reads as it left them: these two send none.
  const mounts = useMounts(c, false);
  const backends = useBackends(c, false);
  const fresh = !!mounts.data?.listed && !mounts.isError;
  const items = mounts.data?.items;
  const kinds = useMemo(() => new Map((backends.data?.items ?? []).map((b) => [b.id, b.type])), [backends.data]);
  const live = computerStanding(c) === 'running' && placed(c);
  // Those of a list that couldn't be read again stay among them: good answers are kept for when it can, and not asked for anew.
  const open = useMemo(() => (live ? (items ?? []).filter((m) => mountWhy(m.status, kinds.get(m.backend) ?? null, true) === null).map((m) => m.path) : []), [live, items, kinds]);
  const ways = useFolderWays(c, open);
  return {
    of: (m) => {
      const why = mountWhy(m.status, kinds.get(m.backend) ?? null, fresh);
      return why === null ? ways.to(m.path) : { url: '', why: say(why) };
    },
    closed: () => refreshFolders(c.id),
    again: ways.again,
    words: {
      browse: t('browse'), browseName: (name) => t('browse.name', { name }), outside: t('outside'), copyPath: t('copyPath'), copyPathOf: (path) => t('copyPath.of', { path }),
      unlisted: t('why.unlisted'), opened: (name) => t('opened.done', { name }), opening: (name) => t('opened.wait', { name }),
    },
  };
}

/** The Storage tab whose open folders lead to their files, for Files and for a computer's own page. */
export function StorageTab(props: ComponentProps<typeof PlainTab>) {
  const more = useStorageMore(props.computer, props.canWrite);
  return <PlainTab {...props} ways={useStorageWays(props.computer)} {...(more ? { more } : {})} />;
}
