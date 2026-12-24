// Keeps served.ts's store in step with the shell: the pages this load serves (AppShell's list) and, per page, the
// commands its searchHide reader leaves out now. Mounted by the designer panel only while it is open. The readers are
// the ones Jump to mounts (shell/search/hide.tsx), boxed the same way: while one loads, fails or answers null its page
// hides nothing (served.ts: unknown counts as served). They use the pages' own queries, as Jump to does.
import { useCallback, useLayoutEffect, useState } from 'react';
import type { SearchHide } from '@kit/page';
import { useServedPages } from '../../../shell/pageLinks';
import { SearchHideProbes } from '../../../shell/search/hide';
import { resetServedInput, setServedInput, type ServedInput } from './served';

/** The input for `pages` (null: not known) and the readers' answers so far. Pure, for tests. */
export function inputOf(pages: readonly { id: string }[] | null, hides: Readonly<Record<string, SearchHide | null>>): ServedInput {
  const hiddenCommands: Record<string, readonly string[] | null> = {};
  for (const [page, h] of Object.entries(hides)) hiddenCommands[page] = h?.commands ? [...h.commands] : null;
  return { pages: pages ? pages.map((p) => p.id) : null, hiddenCommands };
}

/** Renders nothing; writes the served input on every change. */
export function ServedSync() {
  const pages = useServedPages();
  const [hides, setHides] = useState<Readonly<Record<string, SearchHide | null>>>({});
  const onHide = useCallback((page: string, hide: SearchHide | null) => {
    setHides((h) => (JSON.stringify(h[page] ?? null) === JSON.stringify(hide) ? h : { ...h, [page]: hide }));
  }, []);
  useLayoutEffect(() => {
    setServedInput(inputOf(pages, hides));
  }, [pages, hides]);
  // Closed panel: back to unknown, so one account's served set never outlives the panel it was read for.
  useLayoutEffect(() => () => resetServedInput(), []);
  return pages ? <SearchHideProbes pages={pages} onHide={onHide} /> : null;
}
