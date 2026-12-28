// Find by name below the open folder: the files program's ?q= search,
// in a drawer beside the list. A search runs when asked (Enter or Find), never per keystroke: it walks the folder on
// the computer. Matches are paths below the folder; a folder opens in the pane, a file previews on row click with a
// quiet Show in folder action. Reads only. The top folder has no documented search, so there the drawer lists the
// computer's top folders (the pane's own listing of /, watched in its cache, never read again here) as whole clickable
// rows inside an ItemList: the pane stays where it is, and Other folders goes back to the list.
import { artSearch, Button, Drawer, Drawing, EmptyState, ErrorState, ItemList, Row, RowNote, SearchField, Skeleton, TextButton, ComputerReads, formatBytes, useStrings, type ItemProps } from '@kit';
import { useCallback, useMemo, useState } from 'react';
import { useFolder, type FilesComputer } from './data';
import { blockedPath, displayName, entryOk, joinPath, parentOf, partsOf } from './logic';
import { FIND_CAP, findQuery, type Found } from './ro';
import { useInFrame } from './places/frame';
import frameStrings from './places/frame.strings.en.json';
import { oddOf, oddWords } from './places/odd';
import { useFind } from './ro.data';
import s from './files.module.css';
import strings from './strings.en.json';

const PAGE = 100;
/** Every ask on this page, across drawer openings: an ask's number is part of its search's key, so no two asks share a
 *  cached answer, also after the drawer was closed and opened again. */
let asks = 0;

/** Drawer for searching files by name below the open folder (or picking a top folder to search in). `words`: what to look for,
 *  typed elsewhere already: the search runs as the drawer opens, or once a top folder is picked. */
export function Find({ c, base, words = '', onOpen, onPreview, onClose }: {
  c: FilesComputer;
  base: string;
  words?: string;
  onOpen: (folder: string) => void;
  onPreview: (f: Found) => void;
  onClose: () => void;
}) {
  const t = useStrings(strings);
  // Beside the places list a row that can't be opened says why itself, as in the folder (places/odd.ts).
  const framed = useInFrame();
  const tf = useStrings(frameStrings);
  const [typed, setTyped] = useState(words);
  const [asked, setAsked] = useState(() => (partsOf(base).length > 0 ? findQuery(words) ?? '' : ''));
  // Each Enter or Find is its own search, also for the same words: the folder may have changed since.
  const [round, setRound] = useState(() => (words ? ++asks : 0));
  const [shown, setShown] = useState(PAGE);
  // Opened at the top: the top folder picked in the drawer to find in, or null while the list shows.
  const [picked, setPicked] = useState<string | null>(null);
  const fromTop = partsOf(base).length === 0;
  const here = picked ?? base;
  const atTop = partsOf(here).length === 0;
  // The pane at / owns this read: the drawer only watches its cache and never asks again (an old listing included).
  const top = useFolder(c, '/', false);
  const clean = findQuery(typed);
  const find = useFind(c, here, asked, round, !atTop && !!asked);
  const where = atTop ? c.name : displayName(here);
  // Runs on the text it is given: the field's own value on Enter, so an Enter that arrives with the text (a paste
  // ending in a newline, keys faster than a render) searches for that text, never the last text drawn.
  const go = (text: string) => { const q = findQuery(text); if (q) { setAsked(q); setRound(++asks); setShown(PAGE); } };
  const tooLong = typed.trim() !== '' && clean === null && typed.replace(/[/\\\s]/g, '') !== '';

  /** Another folder to find in (or back to the list, null): its matches start over, from the words the drawer came with. */
  const pick = useCallback((folder: string | null) => {
    setPicked(folder);
    setTyped(words);
    setShown(PAGE);
    const q = folder !== null ? findQuery(words) : null;
    setAsked(q ?? '');
    if (q) setRound(++asks);
  }, [words]);
  const tops = useMemo(() => (top.data && !top.isError ? top.data.entries.filter((e) => e.dir) : null), [top.data, top.isError]);

  const topItems = useMemo((): ItemProps[] => (tops ?? []).map((e) => {
    const path = joinPath('/', e.name);
    const lossy = !entryOk(e);
    const blocked = blockedPath(path);
    const why = lossy ? t('name.lossy') : blocked ? t(`blocked.${blocked}`) : null;
    const shortStatus = lossy ? t('row.lossy') : blocked ? t('row.closed') : null;
    const odd = framed ? oddOf('/', e) : null;
    return {
      id: e.name,
      title: displayName(e.name),
      name: t('find.title', { folder: displayName(path) }),
      leading: 'files',
      ...(odd ? { meta: [oddWords(tf, odd)] as const } : why ? { status: { tone: 'neutral' as const, label: shortStatus!, tip: why } } : { onOpen: () => pick(path) }),
    };
  }), [tops, t, tf, framed, pick]);

  const foundItems = useMemo((): ItemProps[] => (find.data?.items ?? []).slice(0, shown).map((f) => {
    // The match itself must be addressable: a folder to open it, a file to preview it (and so its folder too).
    const blocked = blockedPath(f.path);
    const why = f.lossy ? t('name.lossy') : blocked ? t(`blocked.${blocked}`) : null;
    const shortStatus = f.lossy ? t('row.lossy') : blocked ? t('row.closed') : null;
    const shownName = displayName(f.name);
    return {
      id: f.path,
      title: shownName,
      name: f.dir ? t('find.openOne', { name: shownName }) : t('find.previewOne', { name: shownName }),
      leading: f.dir ? 'files' : 'notes',
      ...(why
        ? framed ? { meta: [f.lossy ? tf('odd.lossy') : why] as const } : { status: { tone: 'neutral' as const, label: shortStatus!, tip: why } }
        : f.dir
          ? { onOpen: () => onOpen(f.path), meta: [t('kind.folder')] as const }
          : {
              onOpen: () => onPreview(f),
              meta: [f.size === null ? t('kind.file') : formatBytes(f.size)] as const,
              actions: { inline: [{ id: 'show', label: t('find.show'), name: t('find.showOne', { name: shownName }), onPress: () => onOpen(parentOf(f.path)) }] as const },
            }),
    };
  }), [find.data, shown, onOpen, onPreview, t, tf, framed]);

  let body;
  if (atTop && !tops && !top.isError && top.isFetching) body = <Skeleton variant="text" rows={5} />;
  // A top read that failed says so: never "Open a folder first" over folders it could not read.
  else if (atTop && top.isError && !tops) {
    body = <ComputerReads failures={[{ id: c.id, name: c.name, context: t('find.topFailed'), error: top.error, at: top.errorUpdatedAt, retry: top.refetch, busy: top.isFetching }]} />;
  } else if (atTop && (!tops || tops.length === 0)) body = <EmptyState size="sm" icon="files" title={t('find.top')} body={t('find.topBody')} />;
  else if (atTop && tops) body = <ItemList label={t('find.tops')} items={topItems} />;
  else if (!asked) body = null;
  else if (find.isError) {
    const st = (find.error as { status?: unknown } | null)?.status;
    body = st === 403
      ? <EmptyState size="sm" icon="warn" title={t('find.off')} />
      : st === 404
        ? <EmptyState size="sm" icon="not-found" title={t('pr.gone')} />
        : <ErrorState size="sm" title={t('find.failed')} body={t('find.failedBody')} error={find.error} onRetry={() => void find.refetch()} retrying={find.isFetching} />;
  } else if (!find.data) body = <Skeleton variant="text" rows={5} />;
  else if (find.data.items.length === 0) body = <EmptyState size="sm" icon="search" picture={<Drawing art={artSearch} />} title={t('find.none', { q: asked })} body={t('find.noneBody')} />;
  else {
    const items = find.data.items;
    body = (
      <>
        <RowNote>{find.data.capped ? t('find.capped', { count: FIND_CAP }) : t('find.count', { count: items.length })}</RowNote>
        <ItemList label={t('find.list', { q: asked })} items={foundItems} />
        {items.length > shown ? <TextButton onPress={() => setShown((n) => n + PAGE)}>{t('find.more')}</TextButton> : null}
      </>
    );
  }

  // The header's one quiet line says what the drawer does here: at the top, pick a folder (while its folders are listed);
  // in a folder, how a search runs.
  const subtitle = atTop ? (tops && tops.length > 0 ? t('find.topNote') : undefined) : t('find.hint');

  return (
    <Drawer resizeKey="files-find" overlayId="files-find" height="fit" isOpen onOpenChange={(open) => { if (!open) onClose(); }} title={t('find.title', { folder: where })} subtitle={subtitle} size="md" {...(fromTop && !atTop ? { onBack: () => pick(null), backLabel: t('find.back') } : {})}>
      <div className={s.preview}>
        {atTop ? null : (
          <Row gap={2} align="end">
            <SearchField
              label={t('find.field')}
              value={typed}
              onChange={setTyped}
              onSubmit={(v) => go(v)}
            />
            <Button variant="primary" icon="search" isDisabled={!clean} onPress={() => go(typed)}>{t('action.find')}</Button>
          </Row>
        )}
        {tooLong ? <RowNote>{t('find.tooLong')}</RowNote> : null}
        {body}
      </div>
    </Drawer>
  );
}
