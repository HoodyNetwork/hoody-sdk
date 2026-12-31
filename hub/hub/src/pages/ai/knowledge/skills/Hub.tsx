// AI → Knowledge → Skills → Skill Hub: search the remote skill hub, read one
// skill before installing it, and install exactly what was read. Results are a DataTable (the search row above it is the
// remote query, so the table adds no second one). The preview replaces the results; the drawer header's Back returns to them.
// The preview reads in the order a person decides: its name (once), what it does, who published it, the warning that it runs
// commands once trusted, then Install beside what installing does and allows, all in the first screen. What to read before
// pressing it follows: the commands, its instructions as the agent read them in the kit MarkdownViewer (images are never
// fetched; it is the body, not the SKILL.md file, so it is never saved under that name) and every file with its size. Where it was read from, its version, the package digest and its header fields (sorted by key: the agent's order is a
// map's, not the file's) are a fold. Web pages are links when they are web addresses (ExtLink), else text. Install sends the
// preview's package digest, so the agent installs that package and no other (it never fetches again). It lands off and not
// trusted, said before and after. Sent once; a lost answer is held until the list shows that folder with this skill's
// record and a new install time, or Stop waiting. A folder already holding a skill is replaced only after a warning.
import { useActionLink } from '../../auto/actionLink';
import { OnComputer } from '../../parts/OnComputer';
import {
  Band, Button, CodeBlock, ConfirmDialog, createColumnHelper, DataTable, DetailBody, Disclosure, Drawer, EmptyState, ErrorState, ExtLink, Facts,
  formatBytes, formatNumber, Link, MarkdownViewer, Outcome, PanelSummary, Row, RowNote, scrubSecrets, SearchField, SettingGroup, SettingRow, Skeleton, Stack, SubSection, useDataView, useStrings, Why,
  type Fact,
} from '@kit';
import { refusal } from '@core';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useListBeforeSend } from './beforeSend';
import { type SkillsAt, useHubPreview, useHubSearch, useInstall, usePress, useSkills } from './data';
import {
  bodyFileName, commitUrl, fromHub, installTimes, newSince, publisherOf, recordedRow, shortCommit, sortedFrontmatter, sourceUrl, takenIn,
  type HubFile, type HubHit, type HubPreview, type HubRef,
} from './logic';
import { hitsOf } from './link';
import strings from './strings.en.json';
import { pageFaq } from '../../faq';
import aiStrings from '../../strings.en.json';

type T = ReturnType<typeof useStrings<typeof strings>>;

export function SkillHub({ at, isOpen, onOpenChange, onOpen }: { at: SkillsAt; isOpen: boolean; onOpenChange: (open: boolean) => void; onOpen: (id: string) => void }) {
  const t = useStrings(strings);
  const [text, setText] = useState('');
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<HubRef | null>(null);
  const found = useHubSearch(at, query);
  return (
    <Drawer sign="book"
      resizeKey="ai-hub"
      overlayId="ai-skill-hub"
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      title={t('hub.title')}
      why={t('hub.subtitle')}
      size="lg"
      {...(picked ? { onBack: () => setPicked(null), backLabel: t('hub.back') } : {})}
    >
      <Stack gap={4}>
        {picked ? (
          <>
            <OnComputer target={at.target} />
            <Preview at={at} ref_={picked} t={t} onOpen={onOpen} />
          </>
        ) : (
          <>
            <Row gap={6}>
              <SearchField size="toolbar" label={t('hub.search')} placeholder={t('hub.searchHint')} value={text} onChange={setText} onSubmit={() => setQuery(text.trim())} />
              <Button size="toolbar" variant="primary" icon="search" isDisabled={text.trim() === ''} onPress={() => setQuery(text.trim())}>{t('hub.searchGo')}</Button>
            </Row>
            {query === '' ? (
              <EmptyState icon="search" title={t('hub.startTitle')} body={t('hub.startBody')} size="sm" />
            ) : found.data?.hits.length === 0 ? (
              <>
                {found.data.old && <Band tone="neutral">{t('hub.old')}</Band>}
                <EmptyState icon="search" title={t('hub.none', { query })} size="compact" />
              </>
            ) : (
              <HubResults at={at} query={query} t={t} onPick={setPicked} />
            )}
          </>
        )}
      </Stack>
    </Drawer>
  );
}

const hitCol = createColumnHelper<HubHit>();
const hitId = (h: HubHit) => `${h.ref.provider}\u0000${h.ref.source}\u0000${h.ref.skillId}`;
const uniq = (xs: string[]) => [...new Set(xs)].sort().map((v) => ({ value: v, label: v }));

/** What a search found; that it found nothing is said by the panel around it. `from`: only the skills of that source (FromLink.tsx). */
export function HubResults({ at, query, from, t, onPick }: { at: SkillsAt; query: string; from?: string; t: T; onPick: (r: HubRef) => void }) {
  const found = useHubSearch(at, query);
  const all = found.data?.hits;
  const hits = useMemo(() => (from === undefined ? all : all && hitsOf(all, from)), [all, from]);
  const columns = useMemo(
    () => [
      hitCol.accessor('name', { header: t('hub.col.skill'), meta: { pinned: true, list: 'primary' }, }),
      hitCol.accessor('source', {
        header: t('hub.col.source'),
        meta: { tip: t('hub.col.sourceTip'), list: 'meta', priority: 2 },
        cell: (c) => {
          const url = sourceUrl(c.getValue());
          // Link opens a web page in a new tab without opener; a source with no page stays text.
          return url ? <Link href={url} variant="plain">{c.getValue()}</Link> : c.getValue();
        },
      }),
      hitCol.accessor('installs', {
        header: t('hub.col.installs'),
        meta: { align: 'end', width: '140px', tip: t('hub.col.installsTip'), list: 'status', priority: 1 },
        cell: (c) => t('hub.installs', { count: c.getValue(), n: formatNumber(c.getValue()) }),
      }),
      hitCol.accessor((h) => h.ref.provider, { id: 'hub', header: t('hub.col.hub'), meta: { defaultHidden: true, priority: 3, list: false } }),
    ],
    [t],
  );
  const view = useDataView<HubHit>({
    rows: hits,
    columns,
    getRowId: hitId,
    // The words went to the hub through the field above; the table adds no second search.
    search: false,
    filters: [
      { id: 'hub', label: t('hub.filter.hub'), value: (h) => h.ref.provider, options: uniq((hits ?? []).map((h) => h.ref.provider)) },
      { id: 'publisher', label: t('hub.filter.publisher'), value: (h) => publisherOf(h.source), options: uniq((hits ?? []).map((h) => publisherOf(h.source))) },
    ],
    param: 'hub',
    isLoading: found.isPending,
    error: found.error,
    context: query,
  });
  // The filters and page are the results' own: a new search starts unfiltered on page 1, so a Publisher or Hub picked for
  // the last results never hides every new hit (the URL keeps them, the query does not).
  const { clearAll, isFiltered, page } = view;
  const clearedFor = useRef<string | null>(null);
  useEffect(() => {
    if (clearedFor.current === query) return;
    clearedFor.current = query;
    if (isFiltered || page > 1) clearAll();
  }, [query, clearAll, isFiltered, page]);
  return (
    <>
      {found.data?.old && <Band tone="neutral">{t('hub.old')}</Band>}
      <DataTable
        label={t('hub.label')}
        view={view}
        columns={columns}
        search={false}
        storageKey="ai-skill-hub"
        onRowAction={(h) => onPick(h.ref)}
        onRetry={() => void found.refetch()}
        onRefresh={() => void found.refetch()}
        countLabel={(n) => t('hub.count', { count: n })}      />
    </>
  );
}

const fileCol = createColumnHelper<HubFile>();

function Preview({ at, ref_, t, onOpen }: { at: SkillsAt; ref_: HubRef; t: T; onOpen: (id: string) => void }) {
  const pv = useHubPreview(at, ref_);
  if (pv.isPending) return <DetailBody><Skeleton variant="rows" rows={6} /></DetailBody>;
  if (pv.error) return <DetailBody><ErrorState error={pv.error} onRetry={() => void pv.refetch()} size="compact" /></DetailBody>;
  if (!pv.data) return <DetailBody><EmptyState icon="warn" title={t('hub.badPreview')} size="compact" /></DetailBody>;
  return <HubReading p={pv.data} t={t}><Install at={at} p={pv.data} t={t} onOpen={onOpen} /></HubReading>;
}

/** One hub skill to read before it is installed. `children`: what installing does, after what it is and before what to read. */
export function HubReading({ p, t, children }: { p: HubPreview; t: T; children: ReactNode }) {
  const fileColumns = useMemo(
    () => [
      fileCol.accessor('path', { header: t('hub.col.path'), meta: { pinned: true, mono: true, list: 'primary' } }),
      fileCol.accessor('size', { header: t('hub.col.size'), meta: { align: 'end', width: '120px', list: 'status' }, cell: (c) => formatBytes(c.getValue()) }),
    ],
    [t],
  );
  const published = sourceUrl(p.ref.source);
  const commitLink = commitUrl(p.ref.source, p.commit);
  // What it does, in its author's words (its header's description), scrubbed as the viewer scrubs its own.
  const about = scrubSecrets(p.frontmatter.find(([k]) => k === 'description')?.[1] ?? '');
  const source: Fact[] = [
    ...(about ? [{ label: t('hub.f.about'), value: about, wide: true }] : []),
    { label: t('hub.filter.publisher'), value: publisherOf(p.ref.source) },
    published ? { label: t('hub.f.source'), url: published } : { label: t('hub.f.source'), value: p.ref.source },
    ...(p.stars > 0 ? [{ label: t('hub.f.stars'), value: formatNumber(p.stars) }] : []),
  ];
  // The header fields are the hub's text: scrubbed as the viewer scrubs its own, and sorted (never the file's order).
  const pack: Fact[] = [
    ...(p.origin ? [{ label: t('hub.f.origin'), url: p.origin }] : []),
    ...(p.commit
      ? [{ label: t('hub.f.commit'), mono: true, value: commitLink ? <ExtLink url={commitLink} look="nav">{shortCommit(p.commit)}</ExtLink> : shortCommit(p.commit) }]
      : []),
    { label: t('hub.f.digest'), wide: true, value: p.digest, mono: true, copy: p.digest },
    ...sortedFrontmatter(p.frontmatter).map(([k, v]): Fact => ({ label: scrubSecrets(k), value: scrubSecrets(v) })),
  ];
  return (
    <DetailBody>
      <Stack gap={4}>
        {p.old && <Band tone="neutral">{t('hub.old')}</Band>}
        <PanelSummary
          icon="market"
          label={t('hub.f.name')}
          value={p.name}
          meta={{ label: t('hub.f.size'), value: formatBytes(p.totalBytes) }}
        />
        <Facts items={source} layout="spec" featured={0} columns={1} />
        {p.commands.length > 0 ? (
          <Band
            // noDetails: what the skill would run once trusted, not a rejection.
            tone="warn"
          >
            {t('hub.commands', { count: p.commands.length })}
          </Band>
        ) : (
          <RowNote>{t('hub.noCommands')}</RowNote>
        )}
        {children}
        {p.commands.length > 0 && (
          // Read with the preview, whole: ready once the preview is.
          <SubSection title={t('hub.commandsLabel')} state={{ kind: 'ready' }}>
            <CodeBlock label={t('hub.commandsLabel')} code={p.commands.join('\n')} lang="shell" wrap />
          </SubSection>
        )}
        <MarkdownViewer label={t('hub.body')} source={p.body} fileName={bodyFileName(p.ref.skillId)} />
        {/* The preview's whole file list (it is read with the preview, never in parts): ready once the preview is. */}
        <SubSection title={t('hub.files', { count: p.files.length })} description={t('hub.filesNote')} state={{ kind: 'ready' }}>
          <DataTable
            bare
            fill={false}
            label={t('hub.files', { count: p.files.length })}
            data={p.files}
            columns={fileColumns}
            getRowId={(f) => f.path}
            sortParam={false}
            noViewMenu
            onRowAction={false}
            density="compact"
          />
        </SubSection>
        <Disclosure title={t('hub.package')} description={t('hub.packageLine')}>
          <Facts items={pack} layout="spec" columns={1} featured={0} />
        </Disclosure>
      </Stack>
    </DetailBody>
  );
}

/** The install of the package on screen (none yet: null), for the Skill Hub and for a skill from a link (FromLink.tsx). */
export function useHubInstall(at: SkillsAt, p: HubPreview | null) {
  const rel = p?.ref.skillId ?? '';
  const list = useSkills(at);
  const run = useInstall(at, rel);
  const known = list.data !== undefined;
  const taken = p !== null && takenIn(list.data, rel);
  const held = run.outcome?.kind === 'pending';
  const { reading, readList } = useListBeforeSend(list);
  const busy = run.busy || held || reading || !known;
  // The folder's install times are read fresh at the press, from a whole list (a lost answer is proved only by a time not among
  // them, so a partial list could make an old install look new); anything less sends nothing.
  const [readFailed, setReadFailed] = useState(false);
  const [notTaken, setNotTaken] = useState(false);
  // This folder's last press from this page, kept across leaving the preview (data.ts usePress).
  const [press, setPress] = usePress(at, 'install', rel);
  const send = async (overwrite: boolean) => {
    if (!p) return;
    setReadFailed(false);
    setNotTaken(false);
    const fresh = await readList();
    if (!fresh?.complete) { setReadFailed(true); return; }
    // A Replace confirmed on an older list: the folder must still hold a skill, else nothing is sent (it may now be other files).
    if (overwrite && !takenIn(fresh, p.ref.skillId)) { setNotTaken(true); return; }
    const before = installTimes(fresh, p.ref.skillId);
    setPress({ before, unknown: false, digest: p.digest });
    await run.run({ ...at, digest: p.digest, ref: p.ref, overwrite, before });
  };
  // The installed row: this folder, this hub skill's untampered record (also what "Open it" opens).
  const installed = p ? recordedRow(list.data, rel, fromHub(p.ref)) : undefined;
  // Done: its answer said so, or a lost answer was proved by the list (this record with an install time not there at the press:
  // core then clears the unknown outcome, and the same fact shows it done here, also after leaving and coming back). Either way
  // only for the package sent: a newer package of the skill read since is offered again.
  const sent = !!press && press.digest === p?.digest;
  const proved = sent && !run.outcome && !run.busy && newSince(installed, press.before);
  const done = sent && run.outcome?.kind === 'done' ? (run.outcome.data as { name?: string; id?: string } | undefined) ?? {} : proved ? {} : undefined;
  return { run, taken, held, busy, readFailed, notTaken, installed, done, send };
}

/** What became of an install that is not done, in one line. */
export function InstallSays({ i, p, t }: { i: ReturnType<typeof useHubInstall>; p: HubPreview; t: T }) {
  const { run } = i;
  return (
    <>
      {i.readFailed ? (
        <Outcome
          // noDetails: nothing was sent; the list could not be read first.
          outcome={{ kind: 'not_sent' }}
          detail={t('add.readFirst')}
        />
      ) : null}
      {i.notTaken ? (
        <Outcome
          // noDetails: nothing was sent; the folder no longer holds a skill.
          outcome={{ kind: 'not_sent' }}
          detail={t('add.notTaken', { folder: p.ref.skillId })}
        />
      ) : null}
      {i.held ? (
        <Outcome
          // noDetails: an install whose answer never came has no rejection; Check again reads the skills list.
          outcome={run.outcome}
          onCheck={run.check}
          detail={run.elsewhere ? t('hub.heldElsewhere') : t('hub.held', { name: p.name })}
        />
      ) : null}
      {run.outcome && run.outcome.kind !== 'pending' && run.outcome.kind !== 'done' ? <Outcome outcome={run.outcome} error={refusal(run.outcome)} /> : null}
    </>
  );
}

function Install({ at, p, t, onOpen }: { at: SkillsAt; p: HubPreview; t: T; onOpen: (id: string) => void }) {
  const i = useHubInstall(at, p);
  const { run, taken, busy, installed, done, send } = i;
  const [asked, setAsked] = useState<'replace' | 'stop' | null>(null);
  useActionLink('hub-', true, (what) => {
    if (what === 'replace' && taken && !done && !busy) setAsked('replace');
    if (what === 'stop' && i.held && !run.elsewhere) setAsked('stop');
  }, 'confirm');
  const { byId } = pageFaq(useStrings(aiStrings));
  return (
    <Stack gap={2}>
    <SettingGroup label={t('hub.install')}>
      <SettingRow
        label={t('hub.installWhat')}
        help={taken ? t('hub.taken', { folder: p.ref.skillId }) : t('hub.installHelp')}
        actions={
          done ? undefined : taken ? (
            <Button variant="secondary" tone="danger" isDisabled={busy} onPress={() => setAsked('replace')}>{t('hub.replace')}</Button>
          ) : (
            <Button variant="primary" isDisabled={busy} onPress={() => void send(false)}>{t('hub.install')}</Button>
          )
        }
      >
        <InstallSays i={i} p={p} t={t} />
        {i.held && !run.elsewhere && <Button size="sm" variant="ghost" onPress={() => setAsked('stop')}>{t('use.dismiss')}</Button>}
        {done && (
          <>
            <Outcome
              // noDetails: a done install has no rejection.
              outcome={{ kind: 'done' }}
              doneText={t('hub.done', { name: done.name || p.name })}
            />
            {installed && <Button size="sm" variant="secondary" onPress={() => onOpen(installed.id)}>{t('hub.openIt')}</Button>}
          </>
        )}
        <ConfirmDialog sign="book"
          isOpen={asked === 'replace'}
          overlayId="ai-skill-hub-replace"
          onOpenChange={(o) => { if (!o) setAsked(null); }}
          tone="danger"
          title={t('hub.replaceTitle', { folder: p.ref.skillId })}
          body={t('hub.replaceBody', { folder: p.ref.skillId })}
          confirmLabel={t('hub.replace')}
          onConfirm={() => { setAsked(null); void send(true); }}
        />
        <ConfirmDialog sign="book"
          isOpen={asked === 'stop'}
          overlayId="ai-skill-hub-stop"
          onOpenChange={(o) => { if (!o) setAsked(null); }}
          title={t('use.dismissTitle')}
          body={t('use.dismissBody')}
          confirmLabel={t('use.dismiss')}
          onConfirm={() => { setAsked(null); void run.dismiss(); }}
        />
      </SettingRow>
    </SettingGroup>
    <Why question={t('trust.more')} faq={{ item: byId.skillTrust, label: t('trust.moreLink') }}>{t('trust.moreLine')}</Why>
    </Stack>
  );
}
