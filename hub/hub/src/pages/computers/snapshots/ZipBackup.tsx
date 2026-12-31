// Download folders: pick folders of this computer and
// download each as a .zip through its files program. A read: nothing is sent to change anything, so nothing is held.
// Before a folder's Download shows, a cheap count asks the program about the folder's size. It is an estimate
// (files.ts FolderCount), so the download always stays: over 100,000 found, the row says it may be too big and its ⋯
// menu offers its subfolders; under, or when the count cannot say, the row says so in a few words. The download itself
// is a plain link to the computer's own files-program address (programUrl, no token in it): the browser streams it to
// disk and shows the progress. The Hub never holds the archive and never claims a download finished, since it cannot
// see that. Add folder (the card head) opens a window with one field: type the path, walk the list under it, or browse.
import { AnatomySection, Band, Button, DataTable, Drawer, IconMark, LinkButton, PathField, StartBehind, createColumnHelper, formatDateTime, useStrings, useWindow, type ActionSpec, type RowActionEntry } from '@kit';
import { useCallback, useEffect, useState } from 'react';
import { withoutKit } from '../logic';
import type { Computer } from '../types';
import { programUrl } from '../urls';
import { useFolderCount, useFolderPathReads, type FolderCount } from './files';
import { MAX_FOLDERS, START_FOLDERS, zipName, zipPath, zipUrl } from './zip';
import strings from './strings.en.json';

const col = createColumnHelper<string>();
/** A path reads left to right in a right-to-left page too (Unicode isolates: text only). */
const ltr = (path: string): string => `\u2066${path}\u2069`;

/** Pick folders and download each one as a zip archive. */
export function ZipBackup({ computer: c }: { computer: Computer }) {
  const t = useStrings(strings);
  const [folders, setFolders] = useState<string[]>([...START_FOLDERS]);
  const [typed, setTyped] = useState('');
  const [started, setStarted] = useState<Record<string, number>>({});
  // The Add folder window: one question, one field.
  const [adding, setAdding] = useWindow('backup-folder');
  // Each listed folder's count, as its row read it (the ⋯ menu offers subfolders only for one found too big).
  const [counts, setCounts] = useState<Record<string, FolderCount | undefined>>({});
  // A list per computer: folders, the picker and started marks never carry over to another one.
  useEffect(() => {
    setFolders([...START_FOLDERS]);
    setTyped('');
    setStarted({});
    setCounts({});
  }, [c.id]);
  const onCount = useCallback((path: string, n: FolderCount | undefined) => setCounts((m) => (m[path] === n ? m : { ...m, [path]: n })), []);

  const base = programUrl(c, 'files');
  const running = c.status === 'running';
  const live = running && !!base;
  const clean = zipPath(typed);
  // The Folder field's reads (one folder at a time, while its list or Browse asks).
  const reads = useFolderPathReads(c);
  const full = folders.length >= MAX_FOLDERS;
  const addFolder = (p: string) => {
    if (full || folders.includes(p)) return;
    setFolders([...folders, p]);
  };
  const add = () => {
    if (!clean || full) return;
    addFolder(clean);
    setTyped('');
    setAdding(false);
  };
  // A typed folder can be added whatever the computer's state (as before the redesign); only browsing and downloading
  // need its files program. Without the Hoody Kit no download can ever come, so there is nothing to add a folder for.
  const noKit = withoutKit(c);
  const addOff = noKit ? t('zip.noKit') : full ? t('zip.full', { max: MAX_FOLDERS }) : undefined;
  const addAction: ActionSpec = { id: 'zip-add', label: t('zip.add'), icon: 'plus', opens: 'dialog', onPress: () => setAdding(true), ...(addOff ? { disabledReason: addOff } : {}) };
  // Made without the Hoody Kit, not running, or no address yet: the list stays (each Download off), and the card says why
  // in its notices. Without the Kit a start would change nothing, so that is said first.
  const notice = noKit ? t('zip.noKit') : !running ? t('zip.notRunning') : !base ? t('zip.noAddress') : null;

  // One row per folder, in the Hub's row system: a folder mark, its path (semibold), what its size check found on the
  // second line, Download as the row's one action and the rest in its ⋯.
  const columns = [
    col.display({ id: 'mark', meta: { list: 'lead', table: false }, cell: () => <IconMark icon="files" /> }),
    col.display({ id: 'folder', header: t('zip.col.folder'), meta: { pinned: true, list: 'primary', listWraps: true, label: t('zip.col.folder') }, cell: (x) => ltr(x.row.original) }),
    col.display({
      id: 'size',
      header: t('zip.col.size'),
      meta: { list: 'meta', listWraps: true, label: t('zip.col.size'), grow: 2 },
      cell: (x) => <ZipNote c={c} path={x.row.original} live={live} at={started[x.row.original]} onCount={onCount} />,
    }),
    col.display({
      id: 'download',
      header: t('zip.col.download'),
      meta: { list: 'status', label: t('zip.col.download'), size: 'fit', fitText: () => t('zip.go'), fitPad: 76 },
      cell: (x) => <ZipLink c={c} path={x.row.original} url={live && base ? zipUrl(base, x.row.original) : ''} at={started[x.row.original]} onStart={() => setStarted((m) => ({ ...m, [x.row.original]: Date.now() }))} />,
    }),
  ];
  const rowActions = (f: string): RowActionEntry[] => [
    ...(live && counts[f] === 'over' ? [{ id: 'subfolders', label: t('zip.subfolders'), opens: true, onAction: () => { setTyped(`${f}/`); setAdding(true); } }] : []),
    { id: 'remove', label: t('zip.removeShort'), onAction: () => setFolders((all) => all.filter((x) => x !== f)) },
  ];

  return (
    <>
      <AnatomySection headingStyle="group" id="zip" title={t('zip.title')} {...(noKit ? {} : { description: t('zip.lede', { name: c.name }) })} actions={{ secondary: [addAction] }} notices={notice ? <Band size="table">{!noKit && !running ? <StartBehind computer={c}>{notice}</StartBehind> : notice}</Band> : undefined} state={{ kind: 'ready' }} flush>
        <DataTable
          label={t('zip.list')}
          data={folders}
          columns={columns}
          getRowId={(f) => f}
          fill={false}
          bare
          noViewMenu
          presentation="list"
          density="compact"
          railLayout={{ standalone: true }}
          railTextWord
          sortParam={false}
          onRowAction={false}
          countLabel={(n) => t('zip.countRows', { count: n })}
          actions={rowActions}
        />
      </AnatomySection>
      {/* One field, asked once: the ⋯ menu's Subfolders opens it with that folder already written. */}
      <Drawer sign="folder" overlayId="computers-snapshots-tab-zip-add" resizeKey="computers-snapshot-zip-add"
        isOpen={adding && !noKit}
        onOpenChange={(o) => { if (!o) { setAdding(false); setTyped(''); } }}
        title={t('zip.drawer.title')}
        size="md"
        cancel={t('zip.close')}
        primary={
          <Button variant="primary" onPress={add} isDisabled={!clean || full}>
            {t('zip.add')}
          </Button>
        }
      >
        {/* Typed or browsed (kit PathField) from the computer's top folder while its files program can be read: the field
            shows the "/" and holds the rest; the path kept is absolute. Otherwise a plain typed path (the line under it says why). */}
        <PathField
          label={t('zip.field')}
          mode="folder"
          rootLabel={live ? '/' : null}
          read={reads}
          computerName={c.name}
          value={live ? typed.replace(/^\/+/u, '') : typed}
          onChange={(v) => setTyped(live && v !== '' ? `/${v.replace(/^\/+/u, '')}` : v)}
          description={full ? t('zip.full', { max: MAX_FOLDERS }) : live ? undefined : notice ?? undefined}
          {...(typed.trim() && !clean ? { errorMessage: t('zip.fieldHelp') } : {})}
        />
      </Drawer>
    </>
  );
}

/** A folder's up-front count in a few words, or its started mark; it hands the count to the list for the ⋯ menu. */
function ZipNote({ c, path, live, at, onCount }: { c: Computer; path: string; live: boolean; at: number | undefined; onCount: (path: string, n: FolderCount | undefined) => void }) {
  const t = useStrings(strings);
  const { count, checking } = useFolderCount(c, path, live);
  useEffect(() => onCount(path, count), [path, count, onCount]);
  const note = !live ? zipName(path)
    : at ? t('zip.started', { when: formatDateTime(new Date(at).toISOString()) })
    : checking ? t('zip.checking')
    : count === 'over' ? t('zip.over')
    : count === 'unknown' ? t('zip.unknown')
    : count === 'under' ? t('zip.under')
    : t('zip.checking');
  return note;
}

/** The folder's Download: a plain link once its count has answered, off before that. */
function ZipLink({ c, path, url, at, onStart }: { c: Computer; path: string; url: string; at: number | undefined; onStart: () => void }) {
  const t = useStrings(strings);
  const { count } = useFolderCount(c, path, url !== '');
  const name = t('zip.goName', { path });
  return url !== '' && count !== undefined ? (
    <LinkButton size="xs" variant="ghost" href={url} icon="download" onPress={onStart} aria-label={at ? t('zip.againName', { path }) : name}>
      {at ? t('zip.again') : t('zip.go')}
    </LinkButton>
  ) : (
    <Button size="xs" variant="ghost" icon="download" isDisabled aria-label={name}>
      {t('zip.go')}
    </Button>
  );
}
