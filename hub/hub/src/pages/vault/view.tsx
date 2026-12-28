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
  Band,
  Button,
  DataTable,
  Drawing,
  EmptyState,
  InfoTip,
  ListDetailPage,
  MarkCell,
  RowNote,
  When,
  Row,
  NoAccessState,
  StatusPill,
  Tag,
  artVault,
  statusPillMetrics,
  createColumnHelper,
  formatBinaryBytes,
  keepUnits,
  lazyPanel,
  useDataView,
  useDrawerParam,
  useSearchParam,
  useStrings,
} from '@kit';
import { hostEnv, realmLabel, useAgentScopeFacts, useRealms } from '@core';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { moveEpoch, problemOf, takeLeftImportReports, useIsAccount, useVaultHolds, useVaultList, useVaultStats, type Change } from './data';
import { GLOBAL, isHoodyKey, keyProblem, forgetSeen, looksEncrypted, noteRead, partitionOf, type Partition, type SeenEncrypted, type VaultRow } from './logic';
import { ClearDialog } from './parts/ClearDialog';
import { pageFaq } from './faq';
import { EntryMark } from './parts/EntryMark';
import { Entry } from './parts/Entry';
import { Holds } from './parts/Holds';
import { changeText, rateUntil, useCountdown } from './parts/words';
import strings from './strings.en.json';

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

export default function VaultPage() {
  const t = useStrings(strings);
  const isAccount = useIsAccount();
  const agentFacts = useAgentScopeFacts(null);
  if (!isAccount) {
    return (
      <ListDetailPage
        emptyAsFrame
        header={{ title: t('title'), subtitle: t('subtitle'), actions: <AgentHint page="vault" facts={agentFacts} /> }}
        list={<NoAccessState title={t('token.title')} body={t('token.body')} signOut />}
        detail={null}
      />
    );
  }
  return <AccountVault />;
}

function AccountVault() {
  const t = useStrings(strings);
  const { items } = pageFaq(t);
  const realms = useRealms();
  const agentFacts = useAgentScopeFacts(null);
  const nameOf = useNameOf();
  const [inParam, setIn] = useSearchParam('in');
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
  const editOpen = editing === 'new' || (editKey !== undefined && keyProblem(editKey) === null);
  const editRow = editKey === undefined ? undefined : list.data?.find((r) => r.key === editKey);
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
  const [clearing, setClearing] = useState(false);
  const [exporting, setExporting] = useState(false);
  // Import: the kit Dialog closes itself at a context end (a realm switch), and a run cut short reports below.
  const [importing, setImporting] = useState(false);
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
  const columns = useMemo(
    () => [
      col.accessor('key', {
        header: t('col.name'),
        meta: { pinned: true, list: 'primary' },
        cell: (c) => {
          const name = c.getValue();
          return isHoodyKey(name) || !isBrowser ? <MarkCell mark={<EntryMark name={name} />}>{name}</MarkCell> : name;
        },
      }),
      col.accessor((r) => (looksEncrypted(r, seen) ? 0 : 1), {
        id: 'lock',
        header: t('col.lock'),
        // Sized to its pill's words (as web and terminal draw them), not a fixed 150 px: the terminal then keeps Kind and Size.
        meta: { size: 'fit', fitText: (r: VaultRow) => (looksEncrypted(r, seen) ? t('lock.yes') : t('lock.no')), fitMetrics: statusPillMetrics(), fitPad: 24, priority: 1, list: 'status' },
        cell: (c) =>
          looksEncrypted(c.row.original, seen) ? (
            <StatusPill tone="ok">{t('lock.yes')}</StatusPill>
          ) : isBrowser ? null : (
            <StatusPill tone="neutral">{t('lock.no')}</StatusPill>
          ),
      }),
      col.accessor((r) => (isHoodyKey(r.key) ? 0 : 1), {
        id: 'kind',
        header: t('col.kind'),
        meta: { size: 'fit', fitText: (r: VaultRow) => (isHoodyKey(r.key) ? t('kind.hoody') : t('kind.own')), priority: 2, list: 'meta' },
        cell: (c) => (isHoodyKey(c.row.original.key) ? <Tag>{t('kind.hoody')}</Tag> : isBrowser ? null : t('kind.own')),
      }),
      col.accessor('size_bytes', { header: t('col.size'), cell: (c) => formatBinaryBytes(c.getValue()), meta: { align: 'end', width: '104px', priority: 4, list: 'meta' } }),
      col.accessor('updated_at', {
        header: t('col.updated'),
        cell: (c) => (c.getValue() ? <When at={c.getValue()} /> : null),
        meta: { width: '200px', align: 'end', priority: 3, list: 'meta' },
      }),
    ],
    [t, seen, isBrowser],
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
    setClearing(false);
    setExporting(false);
    setExported(null);
    setOpenAfterClose(null);
    closeEdit();
    view.open(undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a partition change closes them
  }, [partition]);

  const current = list.data?.find((r) => r.key === view.activeId);
  // While a detail shows, every hold shows in it, the open entry's first: a narrow page (or Hide list) puts the
  // list and its toolbar off screen, and after a held save's drawer closes the banner is the hold's one place.
  const aboutOpen = (h: (typeof holds)[number]) => !!current && h.id.partition === partition && h.id.op !== 'clear' && h.id.key === current.key;
  const detailShown = view.activeId !== undefined && (!!current || !!list.data);
  const detailHolds = [...holds.filter(aboutOpen), ...holds.filter((h) => !aboutOpen(h))];
  const isEmpty = list.data?.length === 0;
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
      <ListDetailPage
        emptyAsFrame
        header={{
          title: t('title'),
          subtitle: t('subtitle'),
          actions: <AgentHint page="vault" facts={agentFacts} />,
        }}
        // Holds stay reachable here too: Stop watching needs no read of the refused partition.
        banner={holds.length > 0 ? <Holds holds={holds} nameOf={nameOf} /> : undefined}
        list={
          <NoAccessState
            title={t('forbidden.title')}
            body={
              <>
                {t('forbidden.body', { name: partitionName })} <span>{t('partition.pickOther')}</span>
              </>
            }
            signOut
          />
        }
        detail={null}
      />
    );
  }

  const hasBanner = (!detailShown && holds.length > 0) || !!clearText || !!exported || importReports.length > 0;
  const hasRows = !!list.data && list.data.length > 0 && !list.error;
  const partitionHelp = partition === GLOBAL
    ? `${t('partition.noteGlobal')}${allRealms ? ` ${t('partition.pickHint')}` : ''}`
    : t('partition.noteRealm', { name: partitionName });
  const headerContext = detailShown ? (
    <RowNote>{partition === GLOBAL ? t('partition.lineGlobal') : t('partition.lineRealm', { name: partitionName })}</RowNote>
  ) : hasRows && s ? (
    <Row gap={1} wrap align="center">
      <RowNote>
        {t('header.metaLine', {
          partition: partitionName,
          entries: t('count', { count: s.totalKeys }),
          size: formatBinaryBytes(s.totalBytes),
          used: t('stats.usedValue', { percent: Math.round(s.usedPercent), detail: keepUnits(t('stats.usedDetail', { limit: s.limitMb })) }),
        })}
      </RowNote>
      <InfoTip text={partitionHelp} subject={partitionName} />
    </Row>
  ) : (
    // No rows to count (empty, loading or unread): the partition is still named, with where other entries live.
    <RowNote>{partitionHelp}</RowNote>
  );

  return (
    <>
      <ListDetailPage
        emptyAsFrame
        storageKey="vault"
        faq={{ items }}
        header={{
          title: t('title'),
          subtitle: t('subtitle'),
          ...(headerContext ? { context: headerContext } : {}),
          primary: isEmpty ? undefined : { label: t('action.new'), icon: 'plus', onPress: () => openEdit('new') },
          // The agent hint shows in every state, in the header's actions as on every page; More is the header's own ⋯
          // (PageHeader `menu`), apart from it and only while the vault has entries.
          actions: <AgentHint page="vault" facts={agentFacts} />,
          menu:
            list.data && list.data.length > 0 ? (
              <ActionMenu
                label={t('action.more')}
                items={[
                  // Export saves a file to the device (exportVault.ts saveExport: a download link). A terminal has no
                  // download, so the item is left out there rather than fail after every value was read.
                  ...(hostEnv().browserPage === true
                    ? [{ id: 'export', label: t('action.export'), icon: 'download' as const, opens: true, onAction: () => setExporting(true) }]
                    : []),
                  {
                    id: 'import',
                    label: t('action.import'),
                    icon: 'upload',
                    opens: true,
                    onAction: openImport,
                  },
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
                ]}
              />
            ) : undefined,
        }}
        banner={
          hasBanner ? (
            <>
              {!detailShown && <Holds holds={holds} nameOf={nameOf} />}
              {clearText && <Band tone="warn" error={clearResult?.outcome === 'failed' ? clearResult.error : undefined} /* noDetails: only a failed clear (refused by the API, or by core before sending) carries a rejection; held and stale have none */>{clearText}</Band>}
              {exported && <Band tone="neutral">{t('export.done', { file: exported.file, count: exported.count })}</Band>}
              {importReports.map((text, i) => (
                // The list only grows or clears, so the index is each band's own.
                <Band key={i} tone="warn" /* noDetails: counts and names of a cut-short import */>
                  {text}
                </Band>
              ))}
            </>
          ) : undefined
        }
        list={
          <DataTable
            label={t('title')}
            columns={columns}
            presentation={isBrowser ? 'list' : 'auto'}
            view={view}
            onRetry={() => void list.refetch()}
            onRefresh={() => void list.refetch()}
            noMatch={t('noMatch')}
            countLabel={(n) => t('count', { count: n })}
            onRowAction={(r) => view.open(r.key)}
            storageKey="vault"
            empty={
              <EmptyState
                icon="lock"
                picture={<Drawing art={artVault} />}
                title={t('empty.title')}
                body={t('empty.body')}
                action={
                  <Button variant="primary" icon="plus" onPress={() => openEdit('new')}>
                    {t('action.new')}
                  </Button>
                }
                secondary={<Button variant="secondary" icon="upload" onPress={openImport}>{t('empty.import')}</Button>}
              />
            }
          />
        }
        detail={
          view.activeId === undefined ? null : current ? (
            <Entry
              key={`${partition}\u0000${current.key}`}
              row={current}
              partition={partition}
              partitionName={partitionName}
              seen={seen}
              holds={detailHolds}
              nameOf={nameOf}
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
          ) : list.data ? (
            <>
              <Holds holds={holds} nameOf={nameOf} />
              <EmptyState icon="not-found" title={t('detail.notFound')} action={<Button onPress={() => view.open(undefined)}>{t('detail.back')}</Button>} />
            </>
          ) : null
        }
      />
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
        isOpen={clearing && clearLeft === 0}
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
