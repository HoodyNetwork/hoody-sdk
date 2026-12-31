// The menu's area "Apps": your Boards, what is open now, and the way to every app. The lists come from the page's own file.
import type { ReactNode } from 'react';
import { PixelSign } from '@kit';
import { lazyPanel } from '@kit/lazyPanel';
import { useStrings } from '@kit/strings';
import { loadsWith } from './areaPreload';
import { RowsWait } from './AreasNew';
import { Group, Quiet, Row, useMenu } from './AreasRow';
import type { MenuApp, MenuBoard } from '../pages/apps/menu';
import words from './areas.strings.en.json';

/** The page with all that was opened. */
const OPENED = '/apps?app=opened';

const load = Object.values(import.meta.glob<{ AppLists: (props: { draw: (boards: readonly MenuBoard[], open: readonly MenuApp[]) => ReactNode }) => ReactNode }>('../pages/apps/menu.tsx'))[0];
const Lists = load && lazyPanel(load, 'AppLists', { fallback: <RowsWait /> });
if (Lists) loadsWith('apps', Lists.preload);

export function AppsArea() {
  const w = useStrings(words);
  const { path, search } = useMenu();
  const all = (onList: boolean) => <Group><Row id="apps" name={w('apps.all')} tip={w('for.apps')} href="/apps" face={<PixelSign name="apps" size={20} />} current={onList} pin /></Group>;
  const here = path === '/apps' && !search.app;
  const onOpened = path === '/apps' && search.app === 'opened';
  if (!Lists) return all(here || onOpened);
  return <Lists draw={(boards, open) => <>
    {/* On the Board the open one of them has the mark. */}
    <Group title={w('apps.boards')} to={{ href: '/board', current: false }}>
      {boards.map((b, i) => <Row key={b.id} id={'board/' + b.id} name={b.name} sub={b.holds} tip={b.holds || undefined} href={b.href} face={<PixelSign name="screen" size={20} />} current={path === '/board' && (search.b ? search.b === b.id : i === 0)} />)}
      <Quiet name={w('apps.newBoard')} href={boards.length ? '/board?new=1' : '/board'} />
    </Group>
    {open.length > 0 && <Group title={w('apps.open')} to={{ href: OPENED, current: onOpened }} runs>{open.map((x) => <Row key={x.key} id={'app/' + x.key} name={x.name} sub={x.where} href={x.href} face={x.logo} state="running" word={w('browserRuns')}
      card={{ kind: 'program', name: x.name, face: x.logo, state: { tone: 'working', label: w('browserRuns') }, extra: x.where ? <span>{x.where}</span> : undefined }} />)}</Group>}
    {all(here || (onOpened && !open.length))}
  </>} />;
}

