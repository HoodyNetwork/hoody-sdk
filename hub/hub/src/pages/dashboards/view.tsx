// The Dashboards page: the list of the person's dashboards, and one of them on a page of its own. A dashboard for a wall
// (`screen`) hides the Hub's menu; the Hub's own button and Escape bring it back.
import { useDashboard, useDashboards, type Dashboard } from '@core';
import { Button, DetailPage, ErrorState, matchScreen, OwnLook, useSearchParam, TileBoard, useChromeHidden, useGo, useStrings, useSubPath, useWindowTitleDetail } from '@kit';
import { Area, EmptyScene, LookPage, PageLead } from '@kit/look';
import { useMemo, useState } from 'react';
import { TileQuestions, useTileHost } from './host';
import { links } from './links';
import { List } from './List';
import { SCREENS } from './screens';
import strings from './strings.en.json';

/** One dashboard: its name and its tiles. */
function One({ dashboard, connect }: { dashboard: Dashboard; connect: ReturnType<typeof useDashboards>['connect'] }) {
  const t = useStrings(strings);
  useWindowTitleDetail(dashboard.name);
  const [menu, setMenu] = useState(false);
  useChromeHidden(dashboard.place === 'screen' && !menu, () => setMenu(true));
  const tiles = useMemo(() => dashboard.tiles.map((x) => x.tile), [dashboard.tiles]);
  const windowRoute = useSearchParam('win');
  const host = useTileHost({
    windowRoute,
    tiles,
    own: dashboard.own,
    connections: dashboard.connections,
    everConnected: dashboard.everConnected,
    connect: (own, to) => connect(dashboard.id, own, to),
  });
  if (tiles.length === 0) return <OwnLook look={dashboard.look}><Nothing name={dashboard.name} title={t('blank.title')} body={t('blank.body')} /></OwnLook>;
  // The document's reason tells the person why it was made so, before they keep it (its card says it): no part of the page.
  return (
    <OwnLook look={dashboard.look}>
      <TileBoard
        header={{ title: <bdi>{dashboard.name}</bdi> }}
        tiles={host.folded.size > 0 ? dashboard.tiles.filter((x) => !host.folded.has(x.tile.id)) : dashboard.tiles}
        columns={dashboard.columns}
        density={dashboard.density}
        wall={dashboard.place === 'screen'}
        lead={host.line}
        draw={host.draw}
      />
      <TileQuestions questions={host.questions} />
    </OwnLook>
  );
}

/** One that has nothing to show, and the way to the others. */
function Nothing({ name, title, body }: { name: string; title: string; body: string }) {
  const t = useStrings(strings);
  const go = useGo();
  return (
    <LookPage>
      <PageLead title={name} sign="pulse" />
      <Area title={t('gone.area')} flush><EmptyScene scene="board" title={title} why={body} action={<Button onPress={() => go(links.list)}>{t('gone.back')}</Button>} /></Area>
    </LookPage>
  );
}

/** One of the list, its document read by drawing it. */
function Opened({ id, connect }: { id: string; connect: ReturnType<typeof useDashboards>['connect'] }) {
  const t = useStrings(strings);
  const dashboard = useDashboard(id);
  return dashboard ? <One dashboard={dashboard} connect={connect} /> : <DetailPage header={{ title: t('title') }} state={{ kind: 'loading' }}>{null}</DetailPage>;
}

export default function DashboardsPage() {
  const t = useStrings(strings);
  const screen = matchScreen(useSubPath('/dashboards'), SCREENS);
  const { list, failed, connect, again } = useDashboards();
  if (screen?.id === 'list') return <List list={list} failed={failed} again={again} />;
  // An address below a dashboard names none either.
  const one = list?.find((d) => d.id === screen?.params.id);
  // The store says only that the read failed; the way on is to try again.
  const trouble = one?.trouble;
  if (list === null ? failed : trouble === 'unloaded') {
    return (
      <LookPage>
        <PageLead title={one?.name ?? t('title')} sign="pulse" />
        <ErrorState title={t('list.failed')} error={undefined} onRetry={again} />
      </LookPage>
    );
  }
  if (list === null) return <DetailPage header={{ title: t('title') }} state={{ kind: 'loading' }}>{null}</DetailPage>;
  if (!one) return <Nothing name={t('title')} title={t('gone.title')} body={t('gone.body')} />;
  if (trouble && trouble !== 'unloaded') return <Nothing name={one.name} title={t('gone.cannot')} body={t(`trouble.${trouble}`)} />;
  return <Opened key={one.id} id={one.id} connect={connect} />;
}
