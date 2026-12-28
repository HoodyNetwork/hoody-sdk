// The Board page: /board is the realm's active Board; /board/open/<handle>/<program>-<n>
// is one program full-area, /board/open/<handle>/port-<n> and /board/open/<handle>/script/<route> one port or script. A new core generation (realm or account switch) remounts the page, so every frame of
// the old set unloads and nothing of it shows under the new one.
// With the realm's keep-loaded choice on (Boards menu) the shell keeps the page loaded and hidden
// while the person is on another page (useKeepPage): frames keep running and do not reload on return.
import { useCore } from '@core';
import { CanvasPage, useKeepPage, useSearchParam, useStrings, useSubPath } from '@kit';
import { useKeepLoaded } from './data';
import { parseView, withViewPage } from './links';
import { BoardView } from './parts/BoardView';
import { ProgramView } from './parts/ProgramView';
import strings from './strings.en.json';

export default function BoardPage() {
  const { gen } = useCore();
  useKeepPage(useKeepLoaded());
  return <BoardRoute key={gen} />;
}

function BoardRoute() {
  const t = useStrings(strings);
  const parts = useSubPath('/board');
  // A port's view on the whole page its address names; with the switch board_pair off no view has one, and this is the view as parsed.
  const [page] = useSearchParam('page');
  const view = parseView(parts);
  const target = view && withViewPage(view, page);
  // One view per program: options set for one never go on to the next address.
  if (target) return <ProgramView key={JSON.stringify(target)} target={target} />;
  return (
    <CanvasPage title={t('title')}>
      <BoardView />
    </CanvasPage>
  );
}
