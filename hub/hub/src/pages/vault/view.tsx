// The vault page (list/detail): one partition at a time, set by the top bar's realm like every other page: a realm
// shows its own entries, "All realms" the Global ones (the vault has no 'all' partition), with a line pointing at
// the top bar. The page has no picker of its own; an old link's ?in= is dropped once, never obeyed (pages never
// switch the realm).
// The list shows names and metadata only; a value is read only from an entry's own Show value (parts/Entry).
//
// Changing the partition closes the open entry and the drawer and moves the page's epoch, so a write that was
// getting ready sends nothing. Held changes of every partition show on top (parts/Holds).
import {
  ActionMenu,
  AgentHint,
  BackButton,
  Band,
  Button,
  DataTable,
  EmptyState,
  IconButton,
  MarkCell,
  type MenuEntry,
  When,
  Faq,
  NoAccessState,
  StatusPill,
  Tag,
  statusPillMetrics,
  createColumnHelper,
  formatBinaryBytes,
  lazyPanel,
  useDataView,
  useDrawerParam,
  usePresentation,
  useSearchParam,
  useStrings,
  useWindow,
} from '@kit';
import { HeadCompact } from '@kit/layouts/headCompact';
import { useContentNarrow, useMedia } from '@kit/media';
import hintStrings from '@kit/widgets/AgentHint.strings.en.json';
import { useHintOffered } from '@kit/widgets/AgentHintParts';
import { Area, EmptyScene, LookPage, PageLead, Term } from '@kit/look';
import { WayBackContext } from '@kit/look/places';
import { hostEnv, realmLabel, useAgentScopeFacts, useRealms } from '@core';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { moveEpoch, problemOf, takeLeftImportReports, useIsAccount, useVaultHolds, useVaultList, useVaultStats, type Change } from './data';
import { GLOBAL, isHoodyKey, keyProblem, forgetSeen, looksEncrypted, noteRead, partitionOf, type Partition, type SeenEncrypted, type VaultRow } from './logic';
import { ClearDialog } from './parts/ClearDialog';
import { pageFaq } from './faq';
import { EntryMark } from './parts/EntryMark';
import { Entry } from './parts/Entry';
import { Holds } from './parts/Holds';
import { changeText, entryName, rateUntil, useCountdown } from './parts/words';
import { UseIt } from './parts/UseIt';
import { Readers } from './parts/Readers';
import { Room } from './parts/Room';
import strings from './strings.en.json';
import css from './view.module.css';

// The create/replace drawer and the import and export dialogs arrive the first time they open: the list and an entry's
// facts never wait for them. Import and export stay mounted once opened (a run cut short reports through them).
const EditDrawer = lazyPanel(() => import('./parts/EditDrawer'), 'EditDrawer');
const ExportDialog = lazyPanel(() => import('./parts/ExportDialog'), 'ExportDialog');
const ImportDialog = lazyPanel(() => import('./parts/ImportDialog'), 'ImportDialog');

const col = createColumnHelper<VaultRow>();
const REPLACE = 'replace:';

/** A partition's name as people see it: "Global", or the realm's nickname (else its short id). */
function useNameOf(): (p: Partition) => string {
  const t = useStrings(strings);
  useRealms(); // re-render when a nickname changes
  return (p) => {
    if (p === GLOBAL) return t('partition.global');
    const n = realmLabel(p);
    return 'text' in n ? n.text : p;
  };
}

function usePageActions() {
  const t = useStrings(strings);
  const facts = useAgentScopeFacts(null);
  const hint = useStrings(hintStrings);
  const [open, setOpen] = useWindow('vault-agent');
  const offered = useHintOffered('vault', facts);
  // The kit's own trigger includes the prompt preview, compact header action and Hide on this page. `oneMenu` (a phone, where
  // the head has one "..."): it is an entry of the menu, never a second "..." behind the first.
  return (items: MenuEntry[] = [], oneMenu = false) => {
    // While the list still loads too: the head measures its buttons once and keeps a wide one folded.
    const agent: MenuEntry[] = oneMenu && offered ? [{ id: 'agent', label: hint('hint.label'), icon: 'agent', opens: true, onAction: () => setOpen(true) }] : [];
    const entries: MenuEntry[] = agent.length && items.length ? [...agent, '-', ...items] : [...agent, ...items];
    return {
      actions: <AgentHint page="vault" facts={facts} {...(open || oneMenu ? { isOpen: open, onOpenChange: setOpen } : {})} />,
      menu: entries.length ? <ActionMenu label={t('action.more')} items={entries} /> : undefined,
    };
  };
}

export default function VaultPage() {
  const t = useStrings(strings);
  const isAccount = useIsAccount();
  const pageActions = usePageActions();
  if (!isAccount) {
    return (
      <LookPage>
        <PageLead title={t('title.page')} why={t('lead.line')} scene="vault" more={pageActions().actions} />
        <NoAccessState title={t('token.title')} body={t('token.body')} signOut />
      </LookPage>
    );
  }
  return <AccountVault />;
}

function AccountVault() {
  const t = useStrings(strings);
  const [narrowRef, narrow] = useContentNarrow(760);
  // Known in the first render: the head decides then whether its buttons fit.
  const phone = useMedia('(width < 768px)');
  const { items } = pageFaq(t);
  const realms = useRealms();
  const pageActions = usePageActions();
  const nameOf = useNameOf();
  const [inParam, setIn] = useSearchParam('in');
  const [windowName, setWindowName] = useSearchParam('win');
  const partition: Partition = partitionOf(realms.selected) ?? GLOBAL;
  const allRealms = partitionOf(realms.selected) === null;
  const partitionName = nameOf(partition);

  const list = useVaultList(partition);
  const stats = useVaultStats(partition);
  const holds = useVaultHolds();
  // ?edit=new is New; ?edit=replace:<name> is Replace (':' is outside the name alphabet, so an entry named
  // `new` is never read as New). Anything else opens nothing.
  const [editing, openEdit, closeEdit] = useDrawerParam('edit');
  const editKey = editing?.startsWith(REPLACE) ? editing.slice(REPLACE.length) : undefined;
  const editRow = editKey === undefined ? undefined : list.data?.find((r) => r.key === editKey);
  // An old link to replace an entry that is gone opens nothing: there is no value to replace. One that goes while its window
  // is open keeps the window, with what was typed.
  const [replacing, setReplacing] = useState<string | undefined>(undefined);
  if (editRow && replacing !== editKey) setReplacing(editKey);
  const editGone = editKey !== undefined && !!list.data && !editRow && replacing !== editKey;
  const editOpen = editing === 'new' || (editKey !== undefined && keyProblem(editKey) === null && !editGone);
  useEffect(() => {
    if (editGone) closeEdit();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the list says the entry is gone
  }, [editGone]);
  // A saved entry to open once its drawer has closed: the close may step back in history, which lands later, so
  // opening it at once would race the close (and the drawer's guard would ask to discard what was just saved).
  const [openAfterClose, setOpenAfterClose] = useState<string | null>(null);
  // Replace opened from an entry's "Encrypt…" row starts with "Encrypt with a password" ticked. Page state only (never in
  // the URL): a reload or a shared link opens the plain Replace form.
  const [encryptFirst, setEncryptFirst] = useState(false);
  useEffect(() => {
    // The drawer closed: the next Replace, however it opens, starts unticked.
    if (editing === undefined) setEncryptFirst(false);
  }, [editing]);
  const [clearing, setClearing] = useWindow('vault-clear');
  const [exportWindow, setExporting] = useWindow('vault-export');
  const exporting = (exportWindow || windowName === 'vault-export-readable') && !editOpen && hostEnv().browserPage === true;
  // Import: the kit Dialog closes itself at a context end (a realm switch), and a run cut short reports below.
  const [importWindow, setImporting] = useWindow('vault-import');
  const importing = importWindow && !editOpen;
  // Mounted from their first open on, as before from the start: a dialog never opened holds nothing to keep.
  const [exportSeen, setExportSeen] = useState(false);
  if (exporting && !exportSeen) setExportSeen(true);
  const [importSeen, setImportSeen] = useState(false);
  if (importing && !importSeen) setImportSeen(true);
  // What each import cut short by a close or a realm switch did (counts and names only). Kept across the switch, one
  // band per run: a late report of an earlier run adds its own, never replaces a newer one.
  const [importReports, setImportReports] = useState<readonly string[]>([]);
  const addImportReport = useCallback((text: string) => setImportReports((r) => [...r, text]), []);
  // One whose dialog was gone when its result came (the person left the page mid-run; ImportDialog keeps it in data.ts):
  // shown on return, or as it comes when the run settles after the person came back.
  useEffect(() => takeLeftImportReports(addImportReport), [addImportReport]);
  // The last export's file name and entry count (a name and a number only, never a value).
  const [exported, setExported] = useState<{ file: string; count: number } | null>(null);
  const [clearResult, setClearResult] = useState<Change | null>(null);
  // A 429 on Clear: Clear waits out the Retry-After (kept here, the dialog closes after a press).
  const [clearUntil, setClearUntil] = useState<number | null>(null);
  const clearLeft = useCountdown(clearUntil);
  // Keys this view has seen as an envelope (the lock hint), each at the version its read answered: names and versions
  // only, for this partition only.
  const [seen, setSeen] = useState<SeenEncrypted>(new Map());
  // A key a fresh list no longer holds is gone (deleted elsewhere): what was seen of it never passes to a key made
  // again under that name.
  useEffect(() => {
    const rows = list.data;
    if (!rows) return;
    const have = new Set(rows.map((r) => r.key));
    setSeen((prev) => forgetSeen(prev, (k) => !have.has(k)));
  }, [list.data]);

  const isBrowser = hostEnv().browserPage === true;
  const [presentation, setPresentation] = usePresentation('vault');
  // On the web the column stands only where it says something: with no encrypted entry it would be empty in every row.
  const anyLocked = !isBrowser || !!list.data?.some((r) => looksEncrypted(r, seen));
  const columns = useMemo(
    () => [
      ...(isBrowser ? [col.display({
        id: 'mark',
        meta: { table: false, list: 'lead', listWraps: true },
        cell: (c) => <EntryMark name={c.row.original.key} />,
      }), col.display({
        id: 'entry',
        meta: { table: false, list: 'primary', listWraps: true },
        cell: (c) => {
          // Whose it is stands in its mark here, and in a column of its own in the table: a tag beside the name cut the name.
          return <MarkCell gutter={false} weight="strong">{entryName(t, c.row.original.key)}</MarkCell>;
        },
      })] : []),
      col.accessor('key', {
        header: t('col.name'),
        meta: { pinned: true, list: isBrowser ? false : 'primary', wraps: isBrowser },
        cell: (c) => {
          const name = c.getValue();
          return <MarkCell weight="strong" mark={<EntryMark name={name} />}>{entryName(t, name)}</MarkCell>;
        },
      }),
      ...(anyLocked ? [col.accessor((r) => (looksEncrypted(r, seen) ? 0 : 1), {
        id: 'lock',
        header: t('col.lock'),
        // Sized to its pill's words (as web and terminal draw them), not a fixed 150 px: the terminal then keeps Kind and Size.
        meta: { size: 'fit', fitText: (r: VaultRow) => (looksEncrypted(r, seen) ? t('lock.yes') : t('lock.no')), fitMetrics: statusPillMetrics(), fitPad: 24, priority: 1, list: 'status' },
        cell: (c) =>
          looksEncrypted(c.row.original, seen) ? (
            // Encrypted is what the entry is, not a state it is in: no sign.
            isBrowser ? <>{t('lock.yes')}</> : <StatusPill tone="ok">{t('lock.yes')}</StatusPill>
          ) : isBrowser ? null : (
            <StatusPill tone="neutral">{t('lock.no')}</StatusPill>
          ),
      })] : []),
      col.accessor((r) => (isHoodyKey(r.key) ? 0 : 1), {
        id: 'kind',
        header: t('col.kind'),
        meta: { size: 'fit', fitText: (r: VaultRow) => (isHoodyKey(r.key) ? t('kind.hoody') : t('kind.own')), priority: isBrowser ? 3 : 2, list: isBrowser && !phone ? false : 'meta' },
        // On a phone the line under the name says it only where the entry is not one's own.
        cell: (c) => (isHoodyKey(c.row.original.key) ? (isBrowser && phone ? t('kind.hoody') : <Tag>{t('kind.hoody')}</Tag>) : isBrowser && phone ? null : t('kind.own')),
      }),
      col.accessor('size_bytes', { header: t('col.size'), cell: (c) => formatBinaryBytes(c.getValue()), meta: { align: 'end', width: '104px', priority: 4, list: isBrowser ? false : 'meta' } }),
      col.accessor('updated_at', {
        header: t('col.updated'),
        cell: (c) => (c.getValue() ? <When at={c.getValue()} /> : null),
        meta: { width: isBrowser ? '148px' : '200px', align: 'end', priority: isBrowser ? 2 : 3, list: 'meta' },
      }),
    ],
    [t, seen, isBrowser, anyLocked, phone],
  );

  const problem = list.error ? problemOf(list.error) : null;
  const view = useDataView<VaultRow>({
    rows: list.data,
    columns,
    getRowId: (r) => r.key,
    search: ['key'],
    filters: [
      // Two questions, two filters: whether an entry is marked encrypted, and whose it is. One filter for both hid
      // every hoody.* entry from "Encrypted" and "Not marked". New ids, so a link holding the old combined value reads
      // no filter instead of an empty list.
      {
        id: 'lock',
        label: t('filter.lock'),
        value: (r) => (looksEncrypted(r, seen) ? 'encrypted' : 'plain'),
        options: [
          { value: 'encrypted', label: t('filter.encrypted') },
          { value: 'plain', label: t('filter.plain') },
        ],
      },
      {
        id: 'whose',
        label: t('filter.whose'),
        value: (r) => (isHoodyKey(r.key) ? 'hoody' : 'own'),
        options: [
          { value: 'own', label: t('kind.own') },
          { value: 'hoody', label: t('filter.hoody') },
        ],
      },
    ],
    sort: 'key',
    pageSize: 50,
    isLoading: list.isPending,
    error: list.error,
    context: partition,
  });

  // The page's old partition parameter: the top bar decides now, so a link carrying it loses it, once.
  useEffect(() => {
    if (inParam !== undefined) setIn(undefined, { replace: true });
  }, [inParam, setIn]);

  useEffect(() => {
    if (openAfterClose === null || editing !== undefined) return;
    setOpenAfterClose(null);
    view.open(openAfterClose);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs when the close has landed, not on every view change
  }, [openAfterClose, editing]);

  // A partition change (a realm switch in the top bar): the open entry, the drawer and anything
  // getting ready belong to the old one. Not on the first render: a drawer opened by the URL keeps its epoch.
  const shownPartition = useRef(partition);
  useEffect(() => {
    if (shownPartition.current === partition) return;
    shownPartition.current = partition;
    moveEpoch();
    setSeen(new Map());
    setClearResult(null);
    setClearUntil(null);
    if (windowName) setWindowName(undefined, { replace: true });
    setExported(null);
    setOpenAfterClose(null);
    if (editing !== undefined) closeEdit();
    view.open(undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a partition change closes them
  }, [partition]);

  const current = list.data?.find((r) => r.key === view.activeId);
  // A change of selection cannot carry an open confirmation to another entry.
  const deleting = windowName === 'vault-delete' || windowName === 'vault-delete-hoody';
  const target = deleting && view.activeId ? { partition, key: view.activeId } : null;
  const [deleteTarget, setDeleteTarget] = useState(target);
  if (deleting && !deleteTarget && target) setDeleteTarget(target);
  if (!deleting && deleteTarget) setDeleteTarget(null);
  const moved = deleting && (!target || !deleteTarget || deleteTarget.key !== target.key || deleteTarget.partition !== partition);
  const clearEmpty = clearing && list.data?.length === 0;
  useEffect(() => {
    if (moved || clearEmpty || (editOpen && windowName)) setWindowName(undefined, { replace: true });
  }, [moved, clearEmpty, editOpen, windowName, setWindowName]);
  // While a detail shows, every hold shows in it, the open entry's first: a narrow page (or Hide list) puts the
  // list and its toolbar off screen, and after a held save's drawer closes the banner is the hold's one place.
  const aboutOpen = (h: (typeof holds)[number]) => !!current && h.id.partition === partition && h.id.op !== 'clear' && h.id.key === current.key;
  const detailShown = view.activeId !== undefined && (!!current || !!list.data);
  const detailHolds = [...holds.filter(aboutOpen), ...holds.filter((h) => !aboutOpen(h))];
  const isEmpty = list.data?.length === 0;
  // A link that brings a search or a filter keeps its tools, whatever the count.
  const few = isBrowser && !!list.data && list.data.length <= 10 && !view.isFiltered;
  // One way into the import, from the More menu and from the empty vault alike: a new run starts with no old report.
  const openImport = () => {
    setImportReports([]);
    setImporting(true);
  };
  const s = stats.data;
  const clearRateOver = clearResult?.outcome === 'failed' && clearResult.problem.kind === 'rate' && clearLeft === 0;
  const clearText = clearResult && !clearRateOver ? changeText(t, clearResult, clearLeft) : null;

  // A 403 points at the top bar: the login may have the vault of another realm, or of Global ("All realms").
  if (problem?.kind === 'forbidden') {
    return (
      <LookPage>
        <PageLead title={t('title.page')} why={t('lead.line')} scene="vault" more={pageActions().actions} />
        {/* Holds stay reachable here too: Stop watching needs no read of the refused partition. */}
        <Holds holds={holds} nameOf={nameOf} />
          <NoAccessState
            title={t('forbidden.title')}
            body={
              <>
                {t('forbidden.body', { name: partitionName })} <span>{t('partition.pickOther')}</span>
              </>
            }
            signOut
          />
      </LookPage>
    );
  }

  const hasBanner = (!detailShown && holds.length > 0) || !!clearText || !!exported || importReports.length > 0;
  const partitionHelp = partition === GLOBAL
    ? `${t('partition.noteGlobal')}${allRealms ? ` ${t('partition.pickHint')}` : ''}`
    : t('partition.noteRealm', { name: partitionName });
  const pageMenu: MenuEntry[] = list.data && list.data.length > 0 ? [
    // Export saves a file to the device (exportVault.ts saveExport: a download link). A terminal has no
    // download, so the item is left out there rather than fail after every value was read.
    ...(isBrowser ? [{ id: 'export', label: t('action.export'), icon: 'download' as const, opens: true, onAction: () => setExporting(true) }] : []),
    { id: 'import', label: t('action.import'), icon: 'upload', opens: true, onAction: openImport },
    '-',
    {
      id: 'clear',
      icon: 'trash',
      label: t('action.clear'),
      tone: 'danger',
      opens: true,
      isDisabled: clearLeft > 0,
      disabledReason: t('problem.rateButton', { seconds: clearLeft }),
      onAction: () => setClearing(true),
    },
  ] : [];
  const { actions, menu } = pageActions(pageMenu, isBrowser && phone);
  // The line to read one by its name, shown with a name of this list (the person's own first).
  const names = (list.data ?? []).map((r) => r.key).sort();
  const example = names.find((k) => !isHoodyKey(k)) ?? names[0];
  const place = <Term tip={partitionHelp}>{partition === GLOBAL ? t('partition.headGlobal') : partitionName}</Term>;

  return (
    <>
      <LookPage>
        {/* On a phone an opened entry has the screen to itself, under its own name with the way back; without entries the list's
            place says how to start. */}
        {narrow && detailShown ? (
          <WayBackContext value={{ name: t('entries.title'), back: () => view.open(undefined) }}>
            <PageLead title={entryName(t, view.activeId ?? '')} scene="vault" />
          </WayBackContext>
        ) : <PageLead
          title={t('title.page')}
          why={t('lead.line')}
          scene="vault"
          short={isEmpty ? undefined : t('short.new')}
          action={isEmpty ? undefined : <Button variant="primary" icon="plus" onPress={() => openEdit('new')}>{t('action.new')}</Button>}
          more={<HeadCompact.Provider value={false}>{menu}{actions}</HeadCompact.Provider>}
        />}
        {hasBanner && (
          <div className={css.notices}>
            {!detailShown && <Holds holds={holds} nameOf={nameOf} />}
            {clearText && <Band tone="warn" error={clearResult?.outcome === 'failed' ? clearResult.error : undefined} /* noDetails: only a failed clear (refused by the API, or by core before sending) carries a rejection; held and stale have none */>{clearText}</Band>}
            {exported && <Band tone="neutral">{t('export.done', { file: exported.file, count: exported.count })}</Band>}
            {importReports.map((text, i) => (
              // The list only grows or clears, so the index is each band's own.
              <Band key={i} tone="warn" /* noDetails: counts and names of a cut-short import */>
                {text}
              </Band>
            ))}
          </div>
        )}
        <div ref={narrowRef} className={css.areas} data-open={detailShown ? '' : undefined}>
          <div className={css.entries}>
            <Area flush mainList sign="lock" title={t('entries.title')} action={<>{place}{few && !isEmpty && <IconButton icon="reload" label={t('entries.reload')} busy={list.isFetching} onPress={() => void list.refetch()} />}</>} foot={s && !isEmpty && !detailShown ? <Room stats={s} name={partitionName} /> : undefined}>
              <div className={css.table}>
              {isEmpty && (
                <EmptyScene
                  scene="vault"
                  title={t('empty.title')}
                  why={t('empty.body')}
                  action={
                    <>
                      <Button variant="primary" icon="plus" onPress={() => openEdit('new')}>{t('action.new')}</Button>
                      <Button icon="upload" onPress={openImport}>{t('empty.import')}</Button>
                    </>
                  }
                />
              )}
              {!isEmpty && <DataTable
                label={t('title')}
                columns={columns}
                view={few ? { ...view, chips: [] } : view}
                fill={false}
                maxHeight={560}
                // A handful is read at a glance: search, filters and the cards come with the eleventh entry.
                {...(few ? { bare: true, search: false as const } : {})}
                presentation={isBrowser && !few && presentation === 'cards' ? 'cards' : 'auto'}
                presentChoice={isBrowser && !few ? { value: presentation, onChange: setPresentation } : undefined}
                onRetry={() => void list.refetch()}
                onRefresh={() => void list.refetch()}
                noMatch={t('noMatch')}
                countLabel={(n) => t('count', { count: n })}
                onRowAction={(r) => view.open(r.key)}
                // Beside an opened entry the list is narrow; the entry has the same actions.
                actions={isBrowser && !detailShown ? (r) => [
                  { id: 'copy', label: t('action.copyName'), icon: 'copy', copy: r.key, onAction: () => undefined },
                  // The Hub's own entries are not replaced by hand, as in the opened entry.
                  ...(isHoodyKey(r.key) ? [] : [{ id: 'replace', label: t('action.replace'), icon: 'pen' as const, opens: true, onAction: () => openEdit(`${REPLACE}${r.key}`) }]),
                ] : undefined}
                menuAbout={(r) => ({ name: entryName(t, r.key), sign: 'lock' })}
                storageKey="vault"
              />}
              </div>
            </Area>
            {!detailShown && example && <div className={css.use}><UseIt name={example} partition={partition} /></div>}
          </div>
          {detailShown ? (
            // Esc leads back to the list, as in every list with an opened thing.
            // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- the pane only listens for Esc
            <section className={css.side} aria-label={t('detail.pane')} onKeyDown={(e) => { if (e.key === 'Escape' && !e.defaultPrevented) view.open(undefined); }}>
              {current ? (
                <Entry
                  key={`${partition}\u0000${current.key}`}
                  row={current}
                  deleteOpen={deleting && !moved && !editOpen}
                  partition={partition}
                  partitionName={partitionName}
                  seen={seen}
                  holds={detailHolds}
                  nameOf={nameOf}
                  onClose={() => view.open(undefined)}
                  named={narrow}
                  onValueRead={(k, version, encrypted) => setSeen((prev) => noteRead(prev, k, version, encrypted))}
                  onReplace={() => openEdit(`${REPLACE}${current.key}`)}
                  onEncrypt={() => {
                    setEncryptFirst(true);
                    openEdit(`${REPLACE}${current.key}`);
                  }}
                  onDeleted={() => {
                    const gone = current.key;
                    setSeen((prev) => forgetSeen(prev, (k) => k === gone));
                    view.open(undefined);
                  }}
                />
              ) : (
                <Area sign="lock" title={narrow ? t('detail.pane') : entryName(t, view.activeId ?? '')}>
                  <Holds holds={holds} nameOf={nameOf} />
                  <EmptyState icon="not-found" title={t('detail.notFound')} action={<BackButton onPress={() => view.open(undefined)}>{t('detail.back')}</BackButton>} />
                </Area>
              )}
            </section>
          ) : (
            <div className={css.side}>
              <Readers partition={partition} name={partitionName} />
            </div>
          )}
        </div>
        <Faq faq={{ items }} />
      </LookPage>
      {editOpen && (
        <EditDrawer
          key={`${partition}\u0000${editing}`}
          partition={partition}
          partitionName={partitionName}
          {...(editKey === undefined
            ? {}
            : // Unknown until the list answered (undefined), never "none": the drawer waits before offering to edit it.
              { entryKey: editKey, encryptFirst, onReadList: () => void list.refetch({ cancelRefetch: false }), ...(list.data ? { metadata: editRow?.metadata ?? null } : {}), ...(editRow ? { version: editRow.updated_at, wasEncrypted: looksEncrypted(editRow, seen) } : {}) })}
          onClose={closeEdit}
          onSaved={(k) => {
            setOpenAfterClose(k);
            closeEdit();
          }}
        />
      )}
      {exportSeen && (
        <ExportDialog
          isOpen={exporting}
          onOpenChange={setExporting}
          partition={partition}
          partitionName={partitionName}
          onSaved={(file, count) => setExported({ file, count })}
        />
      )}
      {importSeen && <ImportDialog isOpen={importing} onOpenChange={setImporting} partition={partition} partitionName={partitionName} seen={seen} onReport={addImportReport} />}
      <ClearDialog
        isOpen={clearing && !editOpen && !!list.data?.length && clearLeft === 0}
        onOpenChange={setClearing}
        partition={partition}
        partitionName={partitionName}
        rows={list.data ?? []}
        waiting={clearLeft > 0}
        onListMoved={() => {
          void list.refetch();
          void stats.refetch();
        }}
        onResult={(c) => {
          setClearResult(c);
          setClearUntil(rateUntil(c));
        }}
      />
    </>
  );
}
