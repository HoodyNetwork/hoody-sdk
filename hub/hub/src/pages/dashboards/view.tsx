// The Dashboards page: the list of the person's dashboards, and one of them on a page of its own. A dashboard for a wall
// (`screen`) hides the Hub's menu; the Hub's own button and Escape bring it back.
import { useDashboard, useDashboards, type Dashboard, type DashboardRow } from '@core';
import { DashboardPage, DetailPage, followPageLink, matchScreen, OwnLook, TileBoard, useChromeHidden, useGo, usePageLink, useStrings, useSubPath, useWindowTitleDetail, Widget, WidgetList, WidgetRow } from '@kit';
import { useMemo, useState } from 'react';
import { links as accountLinks } from '../account/links';
import { TileQuestions, useTileHost } from './host';
import { links } from './links';
import { SCREENS } from './screens';
import strings from './strings.en.json';

/** One dashboard: its name and its tiles. */
function One({ dashboard, connect }: { dashboard: Dashboard; connect: ReturnType<typeof useDashboards>['connect'] }) {
  const t = useStrings(strings);
  useWindowTitleDetail(dashboard.name);
  const [menu, setMenu] = useState(false);
  useChromeHidden(dashboard.place === 'screen' && !menu, () => setMenu(true));
  const tiles = useMemo(() => dashboard.tiles.map((x) => x.tile), [dashboard.tiles]);
  const host = useTileHost({
    tiles,
    own: dashboard.own,
    connections: dashboard.connections,
    everConnected: dashboard.everConnected,
    connect: (own, to) => connect(dashboard.id, own, to),
  });
  // The document's reason tells the person why it was made so, before they keep it (its card says it): no part of the page.
  const header = { title: <bdi>{dashboard.name}</bdi> };
  if (tiles.length === 0) {
    return (
      <OwnLook look={dashboard.look}>
        <DetailPage header={header} state={{ kind: 'notHere', icon: 'hoody-overview', title: t('blank.title'), body: t('blank.body') }}>{null}</DetailPage>
      </OwnLook>
    );
  }
  return (
    <OwnLook look={dashboard.look}>
      <TileBoard
        header={header}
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

/** One of the list, its document read by drawing it. */
function Opened({ id, connect }: { id: string; connect: ReturnType<typeof useDashboards>['connect'] }) {
  const t = useStrings(strings);
  const dashboard = useDashboard(id);
  return dashboard ? <One dashboard={dashboard} connect={connect} /> : <DetailPage header={{ title: t('title') }} state={{ kind: 'loading' }}>{null}</DetailPage>;
}

function List({ list }: { list: readonly DashboardRow[] }) {
  const t = useStrings(strings);
  const go = useGo();
  const account = usePageLink('account');
  // Dashboards are made where themes are: Settings, Theme, "Make with AI", which opens at once.
  const ask = account ? () => (account.kind === 'hub' ? go(accountLinks.makeTheme) : followPageLink(account, go)) : undefined;
  const primary = ask ? { label: t('list.new'), icon: 'plus' as const, onPress: ask } : undefined;
  const header = { title: t('title'), subtitle: t('subtitle'), primary };
  if (list.length === 0) return <DetailPage header={header} state={{ kind: 'notHere', icon: 'hoody-overview', title: t('empty.title'), body: t('empty.body') }}>{null}</DetailPage>;
  return (
    <DashboardPage header={header}>
      <Widget size="l" title={t('list.label')} fit>
        <WidgetList label={t('list.label')}>
          {list.map((d) => (
            <WidgetRow key={d.id} label={d.name} own href={d.active ? '/' : links.item(d.id)} icon="hoody-overview" meta={d.trouble && d.trouble !== 'unloaded' ? t(`trouble.${d.trouble}`) : d.place !== 'home' || d.active ? t(`place.${d.place}`) : undefined} />
          ))}
        </WidgetList>
      </Widget>
    </DashboardPage>
  );
}

export default function DashboardsPage() {
  const t = useStrings(strings);
  const screen = matchScreen(useSubPath('/dashboards'), SCREENS);
  const { list, failed, connect, again } = useDashboards();
  // An address below a dashboard names none either.
  const one = list?.find((d) => d.id === screen?.params.id);
  // The store says only that the read failed; the way on is to try again.
  const trouble = one?.trouble;
  const header = { title: t('title') };
  if (list === null ? failed : trouble === 'unloaded') return <DetailPage header={header} state={{ kind: 'failed', error: undefined, onRetry: again }}>{null}</DetailPage>;
  if (list === null) return <DetailPage header={header} state={{ kind: 'loading' }}>{null}</DetailPage>;
  if (screen?.id === 'list') return <List list={list} />;
  const back = { id: 'back', label: t('gone.back'), href: links.list };
  if (!one) return <DetailPage header={header} state={{ kind: 'notHere', icon: 'hoody-overview', title: t('gone.title'), body: t('gone.body'), action: back }}>{null}</DetailPage>;
  if (trouble && trouble !== 'unloaded') return <DetailPage header={header} state={{ kind: 'notHere', icon: 'hoody-overview', title: one.name, body: t(`trouble.${trouble}`), action: back }}>{null}</DetailPage>;
  return <Opened key={one.id} id={one.id} connect={connect} />;
}
