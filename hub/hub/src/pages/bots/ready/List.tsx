// The ready-made Bots in the terminal (the browser has Choose.tsx): a search in the person's own words, the kinds, and one
// card per Bot that opens its page. The groups are the browser's (runs.ts).
import { AnatomySection, Button, DataTable, Icon, Link, Row, RowNote, Stack, TablePage, Tag, createColumnHelper, useDataView, useGo, useStrings } from '@kit';
import { useMemo, useState } from 'react';
import { links } from '../links';
import { onShelf } from '../parts/newbot2/offered';
import pageStrings from '../strings.en.json';
import { ServerFirst, useNoServer } from './AddReady';
import type { ReadyBot } from './catalogue';
import ownStrings from './Pages.strings.en.json';
import strings from './Ready.strings.en.json';
import { answerRuns, groupsOf, isParted, kindOptions, runIds } from './runs';
import { lineOf } from './said';
import { botIcon, quietLine } from './words';

const col = createColumnHelper<ReadyBot>();
/** How long typing pauses before the list follows. Nothing is sent: only long enough that the cards do not flicker. */
const PAUSE_MS = 120;

export function ReadyList() {
  const t = useStrings(strings);
  const own = useStrings(ownStrings);
  const page = useStrings(pageStrings);
  const go = useGo();
  const all = onShelf();
  // What the view asks for. It is known only after the view has run, so a change draws once more with the new rows.
  const [asked, setAsked] = useState<{ q: string; kind: string } | null>(null);
  const q = asked?.q ?? '';
  const kind = asked?.kind ?? '';
  const runs = useMemo(() => answerRuns(t, own, all, q, kind), [all, kind, own, q, t]);
  const rows = useMemo(() => runs.flatMap((run) => run.bots), [runs]);
  const parted = isParted(runs);
  const groups = useMemo(() => groupsOf(runs), [runs]);
  const runOf = useMemo(() => {
    const ids = runIds(runs);
    return (b: ReadyBot) => ids.get(b.id);
  }, [runs]);
  const columns = useMemo(
    () => [
      col.accessor((b) => botIcon(b), { id: 'mark', header: t('col.mark'), enableSorting: false, meta: { list: 'lead', table: false }, cell: (c) => <Icon name={c.getValue()} /> }),
      col.accessor('title', { header: t('col.name'), enableSorting: false, meta: { pinned: true, list: 'primary', listWraps: true }, cell: (c) => <Link href={links.readyBot(c.row.original.publisher, c.row.original.slug)} variant="nav">{c.getValue()}</Link> }),
      col.accessor((b) => (b.measured === null ? t('untested') : ''), { id: 'state', header: t('col.state'), enableSorting: false, meta: { list: 'status' }, cell: (c) => (c.getValue() === '' ? null : <Tag>{c.getValue()}</Tag>) }),
      col.accessor('line', { header: t('col.line'), enableSorting: false, meta: { list: 'meta', listWraps: true }, cell: (c) => lineOf(c.row.original) }),
      // When it uses AI, which is what it costs.
      col.accessor((b) => quietLine(t, own, b), { id: 'quiet', header: t('col.quiet'), enableSorting: false, meta: { list: 'meta' } }),
    ],
    [t, own],
  );
  const filters = useMemo(() => [{ id: 'kind', label: t('kind'), anyLabel: t('all'), value: (b: ReadyBot) => b.kind, options: kindOptions(t, all) }], [all, t]);
  const view = useDataView<ReadyBot>({
    rows: asked === null ? undefined : rows,
    columns,
    getRowId: (b) => b.id,
    filters,
    server: { total: rows.length, isLoading: asked === null, debounce: PAUSE_MS },
  });
  const wantQ = view.query.q;
  const wantKind = view.query.filters.kind ?? '';
  if (asked === null || asked.q !== wantQ || asked.kind !== wantKind) setAsked({ q: wantQ, kind: wantKind });

  const noServer = useNoServer();
  const newBot = () => go(links.newBot());
  const breadcrumbs = [{ label: page('title'), href: links.list }, { label: t('title') }];
  if (all.length === 0)
    return (
      <TablePage header={{ title: t('title'), breadcrumbs }}>
        <AnatomySection
          id="ready-bots"
          title={t('title')}
          headless
          state={{ kind: 'notHere', icon: 'bot', title: t('nothing.title'), body: t('nothing.body'), action: { id: 'empty', label: t('startEmpty'), onPress: newBot } }}
        />
      </TablePage>
    );
  const none = runs[0]?.id === 'none';
  return (
    // Every Bot shown is Hoody's own (catalogue.ts isShown), so who made them is said once, here.
    <TablePage header={{ title: t('title'), subtitle: noServer ? page('list.noComputer.title') : own('subtitle', { name: all[0]?.author.name ?? '' }), breadcrumbs }}>
      <Stack gap={4}>
        <DataTable
          label={t('title')}
          columns={columns}
          view={view}
          search={t('search')}
          noMatch={t('noHit.title')}
          presentation="cards"
          groupBy={parted ? runOf : undefined}
          groups={parted ? groups : undefined}
          groupHeader="stacked"
          fill={false}
          noViewMenu
          countLabel={(count) => t('count', { count })}
          onRowAction={(b) => go(links.readyBot(b.publisher, b.slug))}
        />
        {/* The end of the list, and the way on for whoever found nothing. The kit's no-match state offers only Clear filters. */}
        <Row justify="center" gap={3} wrap>
          {!none && !noServer && <RowNote>{own('end')}</RowNote>}
          {noServer ? <ServerFirst /> : <Button variant={none ? 'primary' : 'secondary'} onPress={newBot}>{t('startEmpty')}</Button>}
        </Row>
      </Stack>
    </TablePage>
  );
}
