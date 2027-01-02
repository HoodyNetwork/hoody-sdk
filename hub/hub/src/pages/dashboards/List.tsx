// All dashboards: a card each with a small picture of its tiles and where it is shown, then good first ones, each a sentence to
// say to the agent. Renaming, downloading and deleting stand in Settings, Theme, where dashboards are made.
import { useDashboard, type DashboardRow } from '@core';
import { CopyButton, Button, ErrorState, followPageLink, Link, Skeleton, useGo, usePageLink, useStrings } from '@kit';
import { Area, EmptyScene, LookPage, PageLead } from '@kit/look';
import { links as accountLinks } from '../account/links';
import s from './List.module.css';
import { links } from './links';
import { Picture, type Kind, type Shape } from './Picture';
import strings from './strings.en.json';

const SPAN: Readonly<Record<string, number>> = { xs: 1, s: 1, m: 2, l: 3, xl: 3, full: 4 };
const kindOf = (tile: object): Kind =>
  'chart' in tile ? 'chart' : 'number' in tile ? 'number' : 'state' in tile ? 'state' : 'meter' in tile ? 'meter' : 'actions' in tile ? 'buttons' : 'rows';

function Card({ row }: { row: DashboardRow }) {
  const t = useStrings(strings);
  const d = useDashboard(row.trouble ? undefined : row.id);
  const trouble = row.trouble && row.trouble !== 'unloaded' ? t(`trouble.${row.trouble}`) : undefined;
  return (
    <li>
      <Area
        title={row.name}
        action={trouble ? undefined : <Link variant="nav" href={row.active ? '/' : links.item(row.id)} aria-label={t('list.openNamed', { name: row.name })}>{t('list.open')}</Link>}
        foot={<span className={trouble ? s.trouble : undefined}>{trouble ?? (row.place === 'home' && !row.active ? t('place.homeKept') : t(`place.${row.place}`))}</span>}
      >
        <Picture large shapes={d?.tiles.map((x) => ({ kind: kindOf(x.tile), span: SPAN[x.size] ?? 1, title: x.tile.title })) ?? []} {...(d?.columns ? { columns: d.columns } : {})} />
      </Area>
    </li>
  );
}

/** Good first ones, by what they are for. */
const FIRST: readonly { id: 'app' | 'computers' | 'wall'; shapes: readonly Shape[] }[] = [
  { id: 'app', shapes: [{ kind: 'number', span: 1 }, { kind: 'number', span: 1 }, { kind: 'number', span: 1 }, { kind: 'state', span: 1 }, { kind: 'chart', span: 4 }, { kind: 'rows', span: 2 }, { kind: 'rows', span: 2 }] },
  { id: 'computers', shapes: [{ kind: 'meter', span: 1 }, { kind: 'meter', span: 1 }, { kind: 'meter', span: 1 }, { kind: 'state', span: 1 }, { kind: 'meter', span: 1 }, { kind: 'meter', span: 1 }, { kind: 'meter', span: 1 }, { kind: 'state', span: 1 }, { kind: 'rows', span: 4 }] },
  { id: 'wall', shapes: [{ kind: 'state', span: 2 }, { kind: 'number', span: 2 }, { kind: 'number', span: 2 }, { kind: 'chart', span: 2 }] },
];

/** `list` null: not read; `failed`: the read did not get through. */
export function List({ list, failed, again }: { list: readonly DashboardRow[] | null; failed: boolean; again: () => void }) {
  const t = useStrings(strings);
  const go = useGo();
  const account = usePageLink('account');
  // Dashboards are made where themes are: Settings, Theme, "Make with AI", which opens at once.
  const ask = account ? () => (account.kind === 'hub' ? go(accountLinks.makeTheme) : followPageLink(account, go)) : undefined;
  const themes = account ? () => (account.kind === 'hub' ? go(accountLinks.theme) : followPageLink(account, go)) : undefined;
  const make = ask ? <Button variant="primary" icon="plus" onPress={ask}>{t('list.new')}</Button> : undefined;
  const empty = list?.length === 0;
  return (
    <LookPage>
      <PageLead title={t('title')} why={t('subtitle')} sign="pulse" {...(make && themes && !empty && list ? { action: make, more: <Button chip={false} onPress={themes}>{t('list.manage')}</Button> } : {})} />
      {list === null ? (failed ? <ErrorState title={t('list.failed')} error={undefined} onRetry={again} /> : <Skeleton variant="cards" />) : empty ? (
        <Area title={t('list.label')} flush><EmptyScene scene="board" title={t('empty.title')} why={t('empty.body')} {...(make ? { action: make } : {})} /></Area>
      ) : <ul className={s.cards} aria-label={t('list.label')}>{list.map((d) => <Card key={d.id} row={d} />)}</ul>}
      {list !== null && (
        <Area title={t(empty ? 'first.title' : 'first.more')} note={t('first.why')}>
          <ul className={s.first} aria-label={t('first.title')}>
            {FIRST.map((x) => (
              <li key={x.id}>
                {empty && <Picture shapes={x.shapes} />}
                <h3 className={s.name}>{t(`first.${x.id}`)}</h3>
                <p className={s.wish}>{t(`first.${x.id}Wish`)}</p>
                <CopyButton variant="secondary" text={t(`first.${x.id}Wish`)} label={t('first.copy')} className={s.copy} />
              </li>
            ))}
          </ul>
        </Area>
      )}
    </LookPage>
  );
}
