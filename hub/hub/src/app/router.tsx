// Router assembly: the page router (app/pageRouter.tsx) with the app shell and Ask's dock around the pages. Page unit
// tests build from app/pageRouter.tsx without the shell, so the shell and Ask stay out of their module graph.
// The dock's Put on Board for a marked link (linkBoardAddPath) is passed in here: Ask is in the kit's own module graph
// (through the shell), so it must not import the Board's links.ts (app/kitGraph.test.ts).
import { type ComponentProps, useEffect, useState } from 'react';
import type { PageManifest } from '@kit/page';
import { AppShell } from '@shell/AppShell';
import { chunkLoadFailed } from '@shell/staleChunk';
import { AskPanel } from '../ask';
import { buildPageRouter, type PageRouterOptions, type ShellFrame } from './pageRouter';
import { PageTilesProvider } from './pageTile';

export { createHubHashHistory, parseSearch, stringifySearch, type RouterContext } from './pageRouter';

export interface BuildRouterOptions extends PageRouterOptions {
  /** Draw the app shell around pages (false in page unit tests). */
  shell?: boolean;
}

type BoardAdd = NonNullable<NonNullable<ComponentProps<typeof AskPanel>>['boardAdd']>;

// Load the Board catalogue alongside the open dock. The browser shares the import across opens.
// A missing chunk leaves chat usable and the shell's stale-chunk notice offers Reload.
function Dock() {
  const [boardAdd, setBoardAdd] = useState<BoardAdd>();
  useEffect(() => {
    let live = true;
    void import('../pages/board/links').then(
      ({ linkBoardAddPath }) => { if (live) setBoardAdd(() => linkBoardAddPath); },
      (error: unknown) => { if (live) void chunkLoadFailed(error); },
    );
    return () => { live = false; };
  }, []);
  return <AskPanel boardAdd={boardAdd} />;
}

const shellFrame: ShellFrame = (pages, routed) => (
  <PageTilesProvider pages={pages}>
    <AppShell pages={pages} dock={<Dock />}>
      {routed}
    </AppShell>
  </PageTilesProvider>
);

/** Assemble the page router with the web shell and its optional Ask dock. */
export function buildRouter(pages: readonly PageManifest[], opts: BuildRouterOptions) {
  const { shell = true, ...rest } = opts;
  return buildPageRouter(pages, rest, shell ? shellFrame : undefined);
}
