// Setup first. The reference stays mounted in state across view changes, and the detail always reads
// the full catalog so a bookmark opens even when the current filter hides its row.
import { hostEnv, proxyDomain, save, useAgentScopeFacts, useCurrentComputer, type Target } from '@core';
import {
  AgentHint,
  BackButton,
  Button,
  CodeBlock,
  createColumnHelper,
  currentPlatformHosts,
  DataTable,
  DetailPage,
  Facts,
  fitWidth,
  LinkButton,
  ListDetailPage,
  Row,
  RowNote,
  SegmentedControl,
  Stack,
  Tag,
  useContainerNarrow,
  useDataView,
  usePageLink,
  useSearch,
  useSearchParam,
  useSelection,
  useStrings,
  useWindow,
  type Fact,
  type TableGroup,
} from '@kit';
import { Area } from '@kit/look';
import { useEffect, useMemo, useState } from 'react';
import type { Catalog, CatalogOp } from './catalog';
import { links as keysLinks } from '../keys/links';
import { Overview } from './Overview';
import { useCatalog } from './data';
import { OP_LIST_FILE, OP_LIST_MAX_BYTES, opListText } from './export';
import { jsKind, langsFor, PLACEHOLDER, snippet, type Lang, type Place } from './logic';
import { groupKey, methodTone, serviceGroupId, serviceWord, summaryOf } from './words';
import strings from './strings.en.json';

type View = 'endpoints' | 'overview';
const DOCS_ORIGIN = 'https://docs.hoody.com';
const col = createColumnHelper<CatalogOp>();
/** What the endpoint search reads, made once: the data view keeps its search and filters stable (DataTableView.ts). */
const searchOp = (o: CatalogOp) => [o.path, o.summary, o.id];
/** A Tag's sides beyond its words: --hx-tag-pad (7 px) and a --bw (1 px) edge, each side. */
const TAG_SIDES = 2 * 7 + 2 * 1;
const REFERENCE_PARAMS = ['op', 'q', 'service', 'sort', 'lang', 'page', 'list', 'sel'];

/** The nested groups' lead in the first cell: two levels (service, then resource) of the kit's 24 px group indent. */
const NESTED_LEAD = 2 * 24;

/** The API page: switches between the Connect setup guide and the searchable endpoint reference. */
export default function ApiView() {
  const t = useStrings(strings);
  const read = useCatalog();
  const { catalog } = read;
  const search = useSearch();
  const [viewParam, setView] = useSearchParam('view');
  const linked = !viewParam && REFERENCE_PARAMS.some((name) => !!search[name]);
  const view: View = viewParam === 'endpoints' || linked ? 'endpoints' : 'overview';
  // Give old links an explicit list destination before their last parameter disappears
  // (closing a detail, clearing a filter, or useDataView adopting the one-shot search).
  useEffect(() => {
    if (linked) setView('endpoints', { replace: true });
  }, [linked, setView]);
  const [selected, select] = useSelection('op');
  const views = {
    label: t('views.label'),
    items: [
      { id: 'overview' as const, label: t('view.overview') },
      { id: 'endpoints' as const, label: t('view.endpoints') },
    ],
    value: view,
    onChange: (v: View) => setView(v),
  };
  const [saved, setSaved] = useState<'refused' | undefined>();
  // The API is the account's: its prompts name the selected realm, never one computer.
  const agentFacts = useAgentScopeFacts(null);
  const [agentOpen, setAgentOpen] = useWindow('api-agent');
  const header = {
    title: t('nav'),
    subtitle: t('subtitle'),
    // "Use with your agent" is the control every page places; then the catalog this page holds, public index fields
    // only (export.ts); never the spec file. Saving a file to the device is a web page's (core save): a terminal saves
    // none, so it has no such button.
    actions: (
      <>
        <AgentHint page="api" facts={agentFacts} {...(agentOpen && hostEnv().browserPage === true ? { isOpen: true, onOpenChange: setAgentOpen } : {})} />
        {view === 'endpoints' && catalog && hostEnv().browserPage === true && (
          <Button
            size="sm" icon="download" chip={false}
            onPress={() => setSaved('refused' in save(OP_LIST_FILE, [opListText(catalog)], { maxBytes: OP_LIST_MAX_BYTES }) ? 'refused' : undefined)}
          >
            {saved === 'refused' ? t('export.refused') : t('export.label')}
          </Button>
        )}
      </>
    ),
  };

  // The longest verb the catalog holds, as the method cell draws it, with the nested lead: the method column's floor, so
  // the table never keeps the column narrower than its verb (the planner grows a 'fit' column only from spare room, and
  // decides table-or-list on floors): too narrow for it, the page shows the list instead.
  const methodFloor = useMemo(() => fitWidth((catalog?.ops ?? []).map((o) => o.method), { mono: true, extra: TAG_SIDES }) + NESTED_LEAD, [catalog]);
  const columns = useMemo(
    () => [
      // The method column fits the longest verb in the rows shown (the kit's 'fit' rule, which also adds the nested
      // groups' lead): a fixed width cut the WebDAV and kit verbs (CHECKAUTH, PROPPATCH). Measured in the 12 px mono cell
      // font, a little wider than the Tag's 11 px, plus the Tag's sides (--hx-tag-pad 7 px and a 1 px edge each). Its
      // floor (methodFloor) holds the catalog's longest verb whatever the room.
      col.accessor('method', {
        header: t('col.method'),
        meta: { size: 'fit', mono: true, fitText: (o: CatalogOp) => o.method, fitPad: TAG_SIDES, minWidth: methodFloor, list: 'status' },
        cell: (c) => <Tag tone={methodTone(c.getValue())}>{c.getValue()}</Tag>,
      }),
      col.accessor('path', { header: t('col.path'), meta: { pinned: true, mono: true, list: 'primary' } }),
      col.accessor((o) => summaryOf(t, o), { id: 'summary', header: t('col.summary'), enableSorting: false, meta: { priority: 1, list: 'meta' } }),
    ],
    [t, methodFloor],
  );
  const services = useMemo(() => [...new Set((catalog?.ops ?? []).map((o) => o.service))], [catalog]);
  // Stable, as the data view asks: a new filter list each render ran its whole match, facets and groups again.
  const filters = useMemo(
    () => [{ id: 'service', label: t('filter.service'), value: (o: CatalogOp) => o.service, options: services.map((s) => ({ value: s, label: serviceWord(t, s) })) }],
    [t, services],
  );
  const list = useDataView<CatalogOp>({
    rows: catalog?.ops as CatalogOp[] | undefined,
    columns,
    getRowId: (o) => o.id,
    search: searchOp,
    filters,
    isLoading: catalog === undefined && !read.failed,
    error: read.failed,
  });
  // Each service is a category over its resources (tags), in catalog order. With no search or
  // filter every service starts closed, showing how many resources and endpoints it holds; a search or the service filter
  // opens every group with a match (the table's own rule). The page holds what is open, so it survives the Overview
  // switch; a deep link (?op=) opens its endpoint's service.
  const op = view === 'endpoints' && selected && catalog ? catalog.ops.find((o) => o.id === selected) : undefined;
  const narrow = useContainerNarrow(760);
  const wide = !narrow && !selected;
  const groups = useMemo(() => {
    const kids = new Map<string, { service: string; tag: string | null; n: number }>();
    for (const o of catalog?.ops ?? []) if (!kids.has(groupKey(o))) kids.set(groupKey(o), { service: o.service, tag: o.tag, n: 0 });
    for (const o of list.rows) {
      const k = kids.get(groupKey(o));
      if (k) k.n++;
    }
    const out: TableGroup[] = [];
    const seen = new Set<string>();
    for (const [id, k] of kids) {
      if (!seen.has(k.service)) {
        seen.add(k.service);
        const mine = [...kids.values()].filter((c) => c.service === k.service && c.n > 0);
        const endpoints = mine.reduce((sum, c) => sum + c.n, 0);
        const preview = mine.slice(0, 3).map((resource) => resource.tag ?? t('tag.none'));
        out.push({
          id: serviceGroupId(k.service),
          label: serviceWord(t, k.service),
          countLabel: wide ? t('list.count', { count: endpoints }) : t('group.counts', { resources: t('count.resources', { count: mine.length }), endpoints: t('list.count', { count: endpoints }) }),
          extraEnd: wide,
          extra: wide ? <Row gap={1}>{preview.map((name) => <Tag key={name}>{name}</Tag>)}</Row> : undefined,
          text: wide ? undefined : preview.join(' · '),
        });
      }
      out.push({ id, label: k.tag ?? t('tag.none'), parent: serviceGroupId(k.service), countLabel: t('list.count', { count: k.n }) });
    }
    return out;
  }, [catalog, list.rows, t, wide]);
  const [open, setOpen] = useState<{ services: ReadonlySet<string>; closedKids: ReadonlySet<string> }>({ services: new Set(), closedKids: new Set() });
  // A deep link or a press on another endpoint opens its service (once: closing it again is the person's choice).
  const [openedFor, setOpenedFor] = useState<string | undefined>(undefined);
  if (op && openedFor !== op.id) {
    setOpenedFor(op.id);
    const id = serviceGroupId(op.service);
    if (!open.services.has(id) || open.closedKids.has(groupKey(op))) {
      const closedKids = new Set(open.closedKids);
      closedKids.delete(groupKey(op));
      setOpen({ services: new Set([...open.services, id]), closedKids });
    }
  }
  const collapsedGroups = useMemo(
    () => [...groups.filter((g) => !g.parent && !open.services.has(g.id)).map((g) => g.id), ...open.closedKids],
    [groups, open],
  );
  const onCollapsedGroupsChange = (ids: string[]) => {
    const closed = new Set(ids);
    setOpen({
      services: new Set(groups.filter((g) => !g.parent && !closed.has(g.id)).map((g) => g.id)),
      closedKids: new Set(groups.filter((g) => g.parent && closed.has(g.id)).map((g) => g.id)),
    });
  };

  if (view === 'overview') {
    return (
      <Overview
        catalog={catalog}
        failed={read.failed}
        retry={read.retry}
        resume={!!selected || list.isFiltered}
        facts={agentFacts}
        browse={() => setView('endpoints')}
      />
    );
  }

  const servicesOnly = !list.isFiltered && !open.services.size;
  return (
    <ListDetailPage
      mode="fill"
      storageKey="api"
      header={header}
      views={views}
      // On a phone, the endpoint has its own back button and the tabs stay with the list.
      viewsBelongToList
      closeDetail
      selectionParam="op"
      onClose={() => select(undefined)}
      list={
        <DataTable
          label={t('list.label')}
          presentation={servicesOnly ? 'list' : 'auto'}
          railLayout={{ standalone: servicesOnly }}
          view={list}
          columns={columns}
          search={t('list.search')}
          groupBy={groupKey}
          groups={groups}
          groupHeader="inline"
          stickyGroups
          collapsedGroups={collapsedGroups}
          onCollapsedGroupsChange={onCollapsedGroupsChange}
          activeId={op?.id}
          onRowAction={(o) => select(o.id)}
          onRetry={read.retry}
          onRefresh={read.retry}
          noViewMenu
          countLabel={(n) => t('list.count', { count: n })}
          noMatch={t('list.noMatch')}
        />
      }
      // Keep a bookmarked detail mounted while its catalog loads. Otherwise the kit
      // treats ?list=0 as stale and shows the list even after the endpoint resolves.
      detail={!selected ? null : !catalog ? (
        <DetailPage
          header={{ title: t('reference') }}
          state={read.failed ? { kind: 'failed', error: read.failed, onRetry: read.retry } : { kind: 'loading' }}
        />
      ) : op ? (
        <Endpoint key={op.id} catalog={catalog} op={op} />
      ) : (
        <DetailPage header={{
          title: t('detail.gone'),
          subtitle: t('detail.goneBody'),
          actions: <BackButton onPress={() => select(undefined)}>{t('detail.backList')}</BackButton>,
        }} />
      )}
    />
  );
}

const placeOf = (t: Target | null): Place | null =>
  t && t.container.server_name ? { project: t.project.id, computer: t.container.id, server: t.container.server_name } : null;

/** One endpoint: authorisation, how to call it (one language at a time), and its facts and docs page. A program
 *  operation's examples name placeholders, or the computer the Hub has chosen (masked on screen, whole in Copy). */
function Endpoint({ catalog, op }: { catalog: Catalog; op: CatalogOp }) {
  const t = useStrings(strings);
  const keys = usePageLink('keys');
  const domain = proxyDomain();
  const current = placeOf(useCurrentComputer());
  const program = op.service !== 'api';
  const [mine, setMine] = useState<'placeholder' | 'current'>('placeholder');
  const place = program && mine === 'current' && current ? current : PLACEHOLDER;
  const langs = useMemo(() => langsFor(catalog, op, domain), [catalog, op, domain]);
  const [langParam, setLang] = useSearchParam('lang');
  const lang = langs.find((l) => l === langParam) ?? langs[0];
  const s = lang ? snippet(catalog, op, lang, place, domain, currentPlatformHosts()) : null;
  const langName = (l: Lang) => (l === 'js' && jsKind(op) === 'fetch' ? t('lang.fetch') : t(`lang.${l}`));

  const example = lang ? t('snip.code', { lang: langName(lang) }) : undefined;
  const authText =
    op.auth === 'account' ? t('auth.account') : op.auth === 'public' ? t('auth.public') : op.auth === 'notes' ? t('auth.notes') : t('auth.kit');
  const authValue = op.auth === 'account' && op.authUndeclared
    ? (
      <Stack gap={1}>
        <span>{authText}</span>
        <RowNote>{t('auth.undeclared')}</RowNote>
      </Stack>
    )
    : authText;
  const facts: Fact[] = [
    { label: t('auth.title'), value: authValue, wide: true },
    ...(!s ? [{ label: t('snip.label'), value: t('snip.none'), wide: true }] : []),
    { label: t('fact.id'), value: op.id, mono: true, copy: op.id },
    { label: t('fact.service'), value: serviceWord(t, op.service) },
    ...(op.also ? [{ label: t('fact.also'), value: op.also.join(', ') }] : []),
    ...(op.originalPath ? [{ label: t('fact.served'), value: op.originalPath, mono: true }] : []),
    op.docs ? { label: t('fact.docs'), url: DOCS_ORIGIN + op.docs } : { label: t('fact.docs'), value: t('docs.none') },
  ];

  return (
    <DetailPage
      titleWraps
      header={{
        title: op.path,
        leading: <Tag tone={methodTone(op.method)}>{op.method}</Tag>,
        subtitle: summaryOf(t, op),
        meta: op.deprecated ? <Tag>{t('detail.deprecated')}</Tag> : undefined,
      }}
    >
      <Stack gap={4}>
        {lang && s && (
          <Area
            id="call"
            sign="terminal"
            title={t('snip.label')}
            note={lang === 'url' ? t('snip.urlNote') : undefined}
            action={program && current && (
              <SegmentedControl
                label={t('computer.label')}
                items={[
                  { id: 'placeholder', label: t('computer.placeholder') },
                  { id: 'current', label: t('computer.mine') },
                ]}
                value={mine}
                onChange={setMine}
              />
            )}
          >
            <Stack gap={3}>
              <SegmentedControl fullWidth label={t('snip.lang')} items={langs.map((l) => ({ id: l, label: langName(l) }))} value={lang} onChange={(l) => setLang(l === langs[0] ? undefined : l, { replace: true })} />
              <CodeBlock
                label={example}
                header={example}
                lang={lang === 'url' ? 'plain' : lang === 'python' ? 'python' : lang === 'js' ? 'js' : 'shell'} // reason: the URL is a link to open or share
                code={s.code}
                fullText={s.copy}
                wrap
              />
            </Stack>
          </Area>
        )}
        <Area
          id="facts"
          sign="book"
          title={t('facts.title')}
          action={op.auth === 'account' && keys && <LinkButton href={keysLinks.create} icon="key" chip={false}>{t('key.create')}</LinkButton>}
        >
          <Facts layout="spec" columns={1} items={facts} label={t('facts.title')} />
        </Area>
      </Stack>
    </DetailPage>
  );
}
