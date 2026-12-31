// The launcher's "Opened recently on {computer}" section: the newest RECENT_MAX rows of the
// launcher's own list (useApps rows: this computer only), each with its state and its main action (RowPrimary, through
// useApps' act). Hidden when there is none. "See all" goes to Programs > Apps, where every row has its whole menu.
// In the picker (`pick`, Programs' drawer) a row draws no action: a press or Enter opens its place, and so does the
// drawer's primary for the row picked with Space; any other next step (Check again, Try again…) is in its row menu.
import { AnatomySection, CardGrid, DataTable, Link, PickCard, StatusPill, createColumnHelper, matchesSearch, openOutside, useGo, usePageLink, useStrings } from '@kit';
import { maskAddress } from '@core';
import type { LauncherCards } from './AppLauncher';
import { LINK_ACTIONS, actionKey, cellActionOf, hrefFor } from './RowPrimary';
import { useCallback, useMemo } from 'react';
import { links } from '../links';
import type { OpenApp } from '../logic';
import strings from '../strings.en.json';
import s from '../parts/parts.module.css';
import { ACTION_KEY, TONE, launchOf, opensWord, shortState } from '../parts/words';
import { AppMark, LaunchEnd, LaunchList, cardMark } from './LaunchList';
import l from './launch.module.css';
import { RowPrimary } from './RowPrimary';
import { type LaunchPick, type PickHost, recentKey, useDrawn } from './pick';
import type { Apps } from './useApps';

/** The rows the section shows at most. */
export const RECENT_MAX = 5;

const col = createColumnHelper<OpenApp>();

export function RecentSection({ a, computer, cards, q = '', pick, onRun, but }: { a: Apps; computer: string; cards?: LauncherCards | undefined; q?: string; pick?: PickHost; onRun?: (p: LaunchPick) => void; /** Rows that stand elsewhere in the same place already, by key. */ but?: ReadonlySet<string> | undefined }) {
  const { rows } = a;
  const t = useStrings(strings);
  const go = useGo();
  const programs = usePageLink('programs');
  const picker = pick !== undefined;
  const recent = useMemo(() => [...rows].sort((x, y) => y.startedAt - x.startedAt).slice(0, RECENT_MAX), [rows]);
  // The picker's rows are the RECENT_MAX drawn: one pushed out by a newer launch is no longer pickable (pick.ts).
  useDrawn(pick, 'recent', useMemo(() => (picker ? recent.map((r) => recentKey(r.key)) : []), [picker, recent]));
  const actions = useCallback((r: OpenApp) => {
    const act = cellActionOf(r, launchOf(r, rows), a.seeOpen);
    return [
      ...(act && !LINK_ACTIONS.has(act) ? [{
        id: act,
        label: t(ACTION_KEY[act] as 'act.open'),
        onAction: () => a.latest.current.act(r, act),
      }] : []),
      { id: 'details', label: t('act.details'), icon: 'info' as const, onAction: () => go(links.app(r.key)) },
    ];
  }, [a.latest, a.seeOpen, go, rows, t]);
  const columns = useMemo(
    () => [
      col.display({
        id: 'lead',
        header: t('col.name'),
        meta: { list: 'lead', table: false },
        cell: ({ row }) => <AppMark name={row.original.name} id={row.original.catalogId} agent={row.original.agent} />,
      }),
      col.accessor((r) => r.name, {
        id: 'name',
        header: t('col.name'),
        meta: { pinned: true, list: 'primary' },
      }),
      col.accessor((r) => r.opensIn, { id: 'opens', header: t('col.opens'), meta: { list: 'meta' }, cell: (c) => opensWord(t, c.row.original.opensIn) }),
      col.accessor((r) => r.state, {
        id: 'state',
        header: t('col.state'),
        meta: { width: '160px', list: 'status' },
        cell: (c) => {
          const v = launchOf(c.row.original, rows);
          // Only a state that asks for something carries a dot.
          const asks = v.tone === 'bad' || v.tone === 'warn';
          const state = (
            <StatusPill tone={asks ? TONE[v.tone] : 'neutral'} dot={asks} plain>
              {shortState(t, v.key)}
            </StatusPill>
          );
          return picker ? <LaunchEnd name={c.row.original.name} items={actions(c.row.original)}>{state}</LaunchEnd> : state;
        },
      }),
      ...(picker ? [] : [col.display({
        id: 'action',
        header: t('col.action'),
        meta: { width: '140px', align: 'end', list: 'meta' },
        cell: (c) => <RowPrimary a={a} r={c.row.original} />,
      })]),
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps -- actions go through a.latest
    [t, rows, a.snap.patches, picker, actions],
  );
  if (cards) {
    const items = [...rows].sort((x, y) => y.startedAt - x.startedAt).filter((r) => !but?.has(r.key) && matchesSearch([r.name], q)).slice(0, cards.show === 'recent' ? 12 : RECENT_MAX);
    if (items.length === 0) return null;
    const title = t('launch.recent', { computer });
    const press = (k: string) => {
      const r = items.find((x) => x.key === k);
      if (!r) return;
      const act = cellActionOf(r, launchOf(r, rows), a.seeOpen);
      if (!act) return;
      const href = LINK_ACTIONS.has(act) ? hrefFor(r, act) : undefined;
      if (href) openOutside(href, { shownAs: maskAddress(href) });
      else a.latest.current.act(r, act);
    };
    return (
      <AnatomySection id="launch-recent" title={t('cards.count', { title, count: items.length })}>
        <CardGrid
          className={cards.grid}
          label={title}
          items={items}
          keyOf={(r) => r.key}
          textOf={(r) => r.name}
          onPick={press}
          renderCard={(r) => {
            const v = launchOf(r, rows);
            const act = cellActionOf(r, v, a.seeOpen);
            const mark = cardMark(cards, r.name, r.catalogId, r.agent);
            const state = shortState(t, v.key);
            if (cards.card) return cards.card({ title: r.name, mark, words: act ? t('cards.recent.next', { opens: state, action: t(actionKey(a, act)) }) : state });
            return (
              <PickCard
                title={r.name}
                mark={mark}
                end={<StatusPill tone={TONE[v.tone]} dot><bdi className={s.appState}>{state}</bdi></StatusPill>}
                note={act ? t('cards.recent.next', { opens: opensWord(t, r.opensIn), action: t(actionKey(a, act)) }) : opensWord(t, r.opensIn)}
              />
            );
          }}
        />
      </AnatomySection>
    );
  }
  if (recent.length === 0) return null;
  return (
    <div className={l.part}>
      <AnatomySection id="launch-recent" title={t('launch.recent', { computer })} flush state={{ kind: 'ready' }}>
        {pick ? (
          <LaunchList
            label={t('launch.recent', { computer })}
            data={recent}
            columns={columns}
            getRowId={(r) => recentKey(r.key)}
            bare
            fill={false}
            pick={pick}
            choice={(r) => ({ kind: 'recent', key: recentKey(r.key), app: r.key })}
            confirm={(_, p) => onRun?.(p)}
            actions={actions}
          />
        ) : (
          <DataTable label={t('launch.recent', { computer })} data={recent} columns={columns} getRowId={(r) => r.key} bare fill={false} presentation="list" onRowAction={false} />
        )}
        {/* The list's way on: a quiet link where the rows end, never a framed button beside the heading. */}
        {programs && <Link variant="nav" iconEnd="arrow-right" href={links.list}>{t('launch.recent.all')}</Link>}
      </AnatomySection>
    </div>
  );
}
