// The ready-made Bots in the browser: at the start one list, a row per Bot, in bands by what a Bot is for; at the end one panel that shows the Bot
// chosen there at work (Chosen.tsx). The first row is chosen from the start, so the panel is never empty, and the choice
// stands in the address. On a page too narrow for both, a row opens the Bot's own page.
// The search ranks and forgives a wrong letter (search.ts), which the kit's own search does not, so the view runs as if a
// server answered it: it keeps the words, the kind and Back, and this screen gives it the rows (runs.ts).
import { AnatomySection, DataTable, Drawing, Icon, ListDetailPage, STACK_MAX_PX, Tag, createColumnHelper, useContainerNarrow, useDataView, useGo, useSelection, useStrings } from '@kit';
import { useEffect, useMemo, useRef, useState } from 'react';
import { links } from '../links';
import { BotMark } from '../parts/BotMark';
import pageStrings from '../strings.en.json';
import { shownBots, type ReadyBot } from './catalogue';
import s from './Choose.module.css';
import { Chosen, ChosenFooter } from './Chosen';
import ownStrings from './Pages.strings.en.json';
import strings from './Ready.strings.en.json';
import { answerRuns, groupsOf, isByKind, isParted, kindOptions, runIds } from './runs';
import { lineOf } from './said';
import { needsOthers } from './words';
import { workerArt } from './workers';

/** The last row: a Bot without anything ready in it. */
const EMPTY = { id: 'empty' } as const;
type Entry = ReadyBot | typeof EMPTY;
const isBot = (entry: Entry): entry is ReadyBot => entry !== EMPTY;

const col = createColumnHelper<Entry>();
/** How long typing pauses before the list follows. Nothing is sent: only long enough that the rows do not flicker. */
const PAUSE_MS = 120;
/** What both panes need, with the page's own padding beside them and the wider gap between them. */
const BOTH_PANES_PX = STACK_MAX_PX + 64;
/** Under these widths of the page the panel gives way, so that the list's sentences keep to about two lines. */
const MID_PX = 1300;
const SMALL_PX = 1100;

export function ReadyChoose() {
  const t = useStrings(strings);
  const own = useStrings(ownStrings);
  const page = useStrings(pageStrings);
  const go = useGo();
  const all = shownBots();
  const narrow = useContainerNarrow(BOTH_PANES_PX);
  const mid = useContainerNarrow(MID_PX);
  const small = useContainerNarrow(SMALL_PX);
  const [chosenId, choose] = useSelection('bot');
  // What the view asks for. It is known only after the view has run, so a change draws once more with the new rows.
  const [asked, setAsked] = useState<{ q: string; kind: string } | null>(null);
  const q = asked?.q ?? '';
  const kind = asked?.kind ?? '';
  const runs = useMemo(() => answerRuns(t, own, all, q, kind), [all, kind, own, q, t]);
  const bots = useMemo(() => runs.flatMap((run) => run.bots), [runs]);
  const rows = useMemo<Entry[]>(() => [...bots, EMPTY], [bots]);
  const parted = isParted(runs);
  const byKind = isByKind(runs);
  // The empty Bot is of no kind: it stands under a band of its own.
  const groups = useMemo(() => [...groupsOf(runs), ...(byKind ? [{ id: EMPTY.id, label: own('end'), countLabel: '' }] : [])], [byKind, own, runs]);
  // In a search the empty Bot is the last row of the last run.
  const runOf = useMemo(() => {
    const ids = runIds(runs);
    return (entry: Entry) => ids.get(entry.id) ?? (byKind ? EMPTY.id : runs[runs.length - 1]?.id);
  }, [byKind, runs]);
  const chosen = bots.find((b) => b.id === chosenId) ?? bots[0];

  const columns = useMemo(
    () => [
      col.display({
        id: 'mark',
        header: t('col.mark'),
        meta: { list: 'lead', listWraps: true },
        cell: (c) => {
          const entry = c.row.original;
          const art = isBot(entry) ? workerArt(entry) : undefined;
          return <span className={s.mark}>{art ? <Drawing art={art} grain={1} /> : isBot(entry) ? <BotMark name={entry.title} /> : <Icon name="plus" tone="muted" />}</span>;
        },
      }),
      col.accessor((e) => (isBot(e) ? e.title : t('startEmpty')), { id: 'title', header: t('col.name'), enableSorting: false, meta: { pinned: true, list: 'primary', listWraps: true } }),
      col.accessor((e) => (isBot(e) ? lineOf(e) : own('empty.line')), {
        id: 'line',
        header: t('col.line'),
        enableSorting: false,
        meta: { list: 'meta', listWraps: true },
        cell: (c) => {
          const entry = c.row.original;
          // Without the panel the row itself says what a Bot needs beyond one computer.
          const needs = !narrow || !isBot(entry) ? null : entry.computers > 1 ? t('touch.computers', { count: entry.computers }) : needsOthers(entry) ? own('needsOthers') : null;
          return needs === null ? c.getValue() : <>{c.getValue()}<span className={s.needs}><Tag>{needs}</Tag></span></>;
        },
      }),
    ],
    [narrow, own, t],
  );
  const filters = useMemo(() => [{ id: 'kind', label: t('kind'), anyLabel: t('all'), value: (e: Entry) => (isBot(e) ? e.kind : ''), options: kindOptions(t, all) }], [all, t]);
  const view = useDataView<Entry>({
    rows: asked === null ? undefined : rows,
    columns,
    getRowId: (e) => e.id,
    filters,
    server: { total: rows.length, isLoading: asked === null, debounce: PAUSE_MS },
  });
  const wantQ = view.query.q;
  const wantKind = view.query.filters.kind ?? '';
  if (asked === null || asked.q !== wantQ || asked.kind !== wantKind) setAsked({ q: wantQ, kind: wantKind });
  // Another search shows its own best answer, not the Bot looked at before it.
  const lastAsked = useRef(`${wantKind} ${wantQ}`);
  useEffect(() => {
    const now = `${wantKind} ${wantQ}`;
    if (lastAsked.current === now) return;
    lastAsked.current = now;
    choose(undefined, { replace: true });
  }, [choose, wantKind, wantQ]);

  const newBot = () => go(links.newBot());
  const breadcrumbs = [{ label: page('title'), href: links.list }, { label: t('title') }];
  if (all.length === 0)
    return (
      <ListDetailPage
        header={{ title: t('title'), breadcrumbs }}
        detail={null}
        list={
          <AnatomySection
            id="ready-bots"
            title={t('title')}
            headless
            state={{ kind: 'notHere', icon: 'bot', title: t('nothing.title'), body: t('nothing.body'), action: { id: 'empty', label: t('startEmpty'), onPress: newBot } }}
          />
        }
      />
    );
  const panel = narrow ? undefined : chosen;
  return (
    <ListDetailPage
      mode="side"
      // A width the person sets belongs to the page's size: a panel drawn wide on a big screen squeezes no list on a small one.
      storageKey={`ready-bots${small ? '-small' : mid ? '-mid' : ''}`}
      inspectorWidth={small ? 480 : mid ? 560 : 640}
      detailStays
      // Every Bot shown is Hoody's own (catalogue.ts isShown), so who made them is said once, here.
      header={{ title: t('title'), subtitle: own('subtitle', { name: all[0]?.author.name ?? '' }), breadcrumbs }}
      // Also where no panel fits: a panel that goes is no closed detail, so no row takes the focus for it.
      selected={chosen?.id}
      // The arrow keys show each Bot they pass; the empty Bot has nothing to show.
      onFollow={(id) => { if (id !== EMPTY.id) choose(id, { replace: true }); }}
      list={
        <DataTable
          label={t('title')}
          columns={columns}
          view={view}
          search={t('search')}
          noMatch={t('noHit.title')}
          presentation="list"
          activeId={panel?.id}
          groupBy={parted ? runOf : undefined}
          groups={parted ? groups : undefined}
          groupHeader={byKind ? 'plain' : 'stacked'}
          noViewMenu
          countLabel={() => t('count', { count: bots.length })}
          onRowAction={(e) => {
            if (!isBot(e)) newBot();
            else if (narrow) go(links.readyBot(e.publisher, e.slug));
            else if (e.id !== chosen?.id) choose(e.id);
          }}
        />
      }
      detail={panel ? <Chosen bot={panel} /> : null}
      detailFooter={panel ? <ChosenFooter bot={panel} /> : undefined}
    />
  );
}
