// The chat's folder, beside the talk: its folders and files, and one file's text with its lines. Read with the Files page's own reads.
import { useCallback, useEffect, useMemo, useRef, type ReactNode } from 'react';
import type { Target } from '@core';
import { Button, Icon, IconButton, LinkButton, PixelSign, formatBytes, useDataView, useStrings } from '@kit';
import { ListSearch } from '@kit/data/ListSearch';
import { FileLook } from '@kit/chat/side/FileLook';
import { short } from '@kit/chat/side/read.pure';
import { fileAddress } from '@kit/path/links.pure';
import { PathTrack } from '@kit/pick/PathBar';
import { readFileBytes, useFolder } from '../../files/links';
import { filesComputerOf } from '../parts/mentionFiles';
import strings from '@kit/chat/side/side.strings.en.json';
import s from '@kit/chat/side/side.module.css';

const NO_COLUMNS: readonly never[] = [];
const PICTURE = /\.(png|jpe?g|gif|webp|avif)$/iu;

function OneFile({ target, path, line, folder, onRemark }: { target: Target; path: string; line?: number | undefined; folder: string; onRemark: ((text: string) => void) | undefined }) {
  const t = useStrings(strings);
  const at = { id: target.container.id, project: target.project.id, server: target.container.server_name };
  const tab = fileAddress(at, path, false, 'page'), save = fileAddress(at, path, false, 'download');
  return (
    <FileLook name={path.slice(path.lastIndexOf('/') + 1)} path={short(path, folder)} of={`${at.project}/${at.id}:${path}`} line={line} onRemark={onRemark}
      read={(maxBytes, signal) => readFileBytes(filesComputerOf(target), path, { maxBytes, signal })}
      ways={(
        <>
          {tab && <LinkButton href={tab} size="sm" iconEnd="external">{t('bench.newTab')}</LinkButton>}
          {save && <LinkButton href={save} size="sm" variant="secondary">{t('look.download')}</LinkButton>}
        </>
      )} />
  );
}

/** The path down to a folder or file, as every path of the Hub: the chat's own folder by its name, or from "/" on outside it. */
function Way({ dir, file, folder, onAt }: { dir: string; file: string; folder: string; onAt: (path: string) => void }) {
  const t = useStrings(strings);
  const base = folder.replace(/\/+$/u, '');
  const from = base !== '' && (dir === base || dir.startsWith(`${base}/`)) ? base : '';
  const top = from ? from.slice(from.lastIndexOf('/') + 1) : '/';
  const show = useCallback((name: string) => (name === '/' ? top : name), [top]);
  const full = (path: string) => (path === '/' ? from || '/' : from + path);
  return (
    <nav className={s.way} aria-label={t('files.way')} translate="no" dir="ltr">
      <PathTrack path={(file || dir).slice(from.length) || '/'} onGo={(to) => onAt(to === '/' ? `${from}/` : `${from}${to}/`)} full={full} show={show} />
    </nav>
  );
}

/** +/- of a changed file; a file written whole has no count and says it in a word. */
function Marks({ n }: { n: { added: number; removed: number } }) {
  const t = useStrings(strings);
  return n.added + n.removed === 0 ? <span className={s.quiet}>{t('files.changedIn')}</span> : <span className={s.plusMinus}><b data-t="+">+{n.added}</b><b data-t="-">−{n.removed}</b></span>;
}

export function Files({ target, folder, at, line, onAt, onRemark, changed, onChange, outside }: {
  target: Target; folder: string; at: string; line?: number | undefined; onAt: (path: string) => void; onRemark: ((text: string) => void) | undefined;
  changed: ReadonlyMap<string, { added: number; removed: number }>; onChange: () => void; outside: ReactNode;
}) {
  const t = useStrings(strings);
  // `at` ends in "/" for a folder; else it is a file.
  const file = !at.endsWith('/');
  const dir = file ? at.slice(0, at.lastIndexOf('/')) || '/' : at.replace(/\/+$/u, '') || '/';
  const q = useFolder(filesComputerOf(target), dir, !file);
  const entries = q.data?.entries;
  const all = useMemo(() => [...(entries ?? [])].filter((e) => !e.lossy).sort((a, b) => Number(b.dir) - Number(a.dir) || a.name.localeCompare(b.name)), [entries]);
  const view = useDataView<(typeof all)[number]>({ rows: all, columns: NO_COLUMNS, getRowId: (e) => e.name, search: (e) => [e.name], param: 'bf', context: `${target.container.id}|${dir}` });
  const list = view.matchedRows;
  // Another folder starts without the words of the one before.
  const { setQ } = view;
  const was = useRef(dir);
  useEffect(() => {
    if (was.current === dir) return;
    was.current = dir;
    setQ('');
  }, [dir, setQ]);
  const up = (file ? dir : dir.slice(0, dir.lastIndexOf('/'))) || '/';
  const base = dir === '/' ? '' : dir;
  // A folder carries the mark of the changed files in it.
  const touched = (path: string, isDir: boolean) => (isDir ? [...changed.keys()].some((k) => k.startsWith(`${path}/`)) : changed.has(path));
  const mine = file ? changed.get(at) : undefined;
  return (
    <>
      <div className={s.crumbs}>
        <IconButton size="sm" icon="arrow-up" label={t('files.up')} isDisabled={!file && dir === '/'} onPress={() => onAt(up === '/' ? '/' : `${up}/`)} />
        <Way dir={dir} file={file ? at : ''} folder={folder} onAt={onAt} />
        {mine && <button type="button" className={s.toChange} onClick={onChange} aria-label={t('files.toChange')}><Marks n={mine} /></button>}
        {!file && all.length > 7 && <ListSearch view={view} label={t('files.find')} className={s.find} />}
        {outside}
      </div>
      {file ? <OneFile target={target} path={at} line={line} folder={folder} onRemark={onRemark} /> : (
        <ul className={s.entries}>
          {list.map((e) => {
            const path = `${base}/${e.name}`, n = e.dir ? undefined : changed.get(path);
            return (
              <li key={e.name}>
                <button type="button" className={s.entry} onClick={() => onAt(e.dir ? `${path}/` : path)}>
                  {e.dir ? <PixelSign name="folder" size={18} /> : <Icon name={PICTURE.test(e.name) ? 'file-image' : /\.[a-z]+$/iu.test(e.name) ? 'file-code' : 'file'} size="sm" />}
                  <span translate="no">{e.name}</span>
                  {n ? <Marks n={n} />
                    : e.dir && touched(path, true) ? <span className={s.quiet}>{t('files.changedIn')}</span>
                      : e.size !== null && !e.dir ? <span className={s.quiet}>{formatBytes(e.size)}</span> : null}
                </button>
              </li>
            );
          })}
          {q.data && list.length === 0 && <li className={s.fileNote}>{t(all.length ? 'files.noFind' : 'files.empty')}</li>}
          {!q.data && <li className={s.fileNote} role="status" /* reason: a folder being read, or why it does not show */>{t(q.isError ? 'files.folderFailed' : 'files.folderReading')} {q.isError && <Button size="sm" variant="ghost" onPress={() => void q.refetch()}>{t('again')}</Button>}</li>}
        </ul>
      )}
    </>
  );
}
