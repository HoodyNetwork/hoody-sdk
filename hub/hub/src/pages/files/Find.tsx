// Find below the open folder, by name (the files program's ?q= search) or by the text inside files (its grep),
// in a drawer beside the list. A search runs when asked (Enter or Find), never per keystroke: it walks the folder on
// the computer. Matches are paths below the folder; a folder opens in the pane, a file previews on row click with a
// quiet Show in folder action. Reads only. The top folder has no documented search, so there the drawer lists the
// computer's top folders (the pane's own listing of /, watched in its cache, never read again here) as whole clickable
// rows inside an ItemList: the pane stays where it is, and Other folders goes back to the list.
import { artSearch, Button, Drawer, Drawing, EmptyState, ErrorState, ItemList, Row, RowNote, SearchField, SegmentedControl, Skeleton, TextButton, ComputerReads, formatBytes, useStrings, type ItemProps } from '@kit';
import { useCallback, useMemo, useState } from 'react';
import { useFolder, type FilesComputer } from './data';
import { blockedPath, displayName, entryOk, joinPath, parentOf, partsOf } from './logic';
import { around, FIND_CAP, findQuery, type Found } from './ro';
import { covered } from './ro.pure';
import { useInFrame } from './places/frame';
import frameStrings from './places/frame.strings.en.json';
import { oddOf, oddWords } from './places/odd';
import { useFind, useFindText } from './ro.data';
import { shortPath } from './storage/logic';
import s from './files.module.css';
import strings from './strings.en.json';

const PAGE = 100;
/** The longest path in the drawer's title. */
const TITLE_PATH = 28;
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
  const [by, setBy] = useState<'names' | 'text'>('names');
  const inText = by === 'text';
  // Covered lines the person asked to see, of this search only.
  const [bare, setBare] = useState<{ of: number; ids: readonly string[] }>({ of: 0, ids: [] });
  // Opened at the top: the top folder picked in the drawer to find in, or null while the list shows.
  const [picked, setPicked] = useState<string | null>(null);
  const fromTop = partsOf(base).length === 0;
  const here = picked ?? base;
  const atTop = partsOf(here).length === 0;
  // The pane at / owns this read: the drawer only watches its cache and never asks again (an old listing included).
  const top = useFolder(c, '/', false);
  const clean = findQuery(typed);
  const names = useFind(c, here, asked, round, !inText && !atTop && !!asked);
  const texts = useFindText(c, here, asked, round, inText && !atTop && !!asked);
  const find = inText ? texts : names;
  // A deep folder by its first and its last name: the whole path would run over the words below it on a phone.
  const where = atTop ? c.name : shortPath(displayName(here), TITLE_PATH);
  // Runs on the text it is given: the field's own value on Enter, so an Enter that arrives with the text (a paste
  // ending in a newline, keys faster than a render) searches for that text, never the last text drawn.
  const go = (text: string) => { const q = findQuery(text); if (q) { setAsked(q); setRound(++asks); setShown(PAGE); } };
  // The words stay: the other kind of search runs with them at once.
  const kinds = useMemo(() => [{ id: 'names' as const, label: t('find.names') }, { id: 'text' as const, label: t('find.text') }], [t]);
  const pickKind = (k: 'names' | 'text') => { setBy(k); setShown(PAGE); if (asked) setRound(++asks); };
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

  const foundItems = useMemo((): ItemProps[] => (names.data?.items ?? []).slice(0, shown).map((f, i) => {
    // The match itself must be addressable: a folder to open it, a file to preview it (and so its folder too).
    const blocked = blockedPath(f.path);
    const why = f.lossy ? t('name.lossy') : f.twin ? t('find.twin') : blocked ? t(`blocked.${blocked}`) : null;
    const shortStatus = f.lossy ? t('row.lossy') : why ? t('row.closed') : null;
    const shownName = displayName(f.name);
    // A press on the row opens the match; where it lies is in the row's menu, for folders too, so all rows end alike.
    const showIt = { menu: [{ id: 'show', label: t('find.show'), icon: 'files' as const, onAction: () => onOpen(parentOf(f.path)) }] };
    return {
      id: f.twin ? `${i}:${f.path}` : f.path,
      title: shownName,
      name: f.dir ? t('find.openOne', { name: shownName }) : t('find.previewOne', { name: shownName }),
      leading: f.dir ? 'files' : 'notes',
      ...(why
        ? framed ? { meta: [f.lossy ? tf('odd.lossy') : why] as const } : { status: { tone: 'neutral' as const, label: shortStatus!, tip: why } }
        : f.dir
          ? { onOpen: () => onOpen(f.path), meta: [t('kind.folder')] as const, actions: showIt }
          : {
              onOpen: () => onPreview(f),
              meta: [f.size === null ? t('kind.file') : formatBytes(f.size)] as const,
              actions: showIt,
            }),
    };
  }), [names.data, shown, onOpen, onPreview, t, tf, framed]);

  // One row a line found: the file's name, then where in it and the words around.
  const textItems = useMemo((): ItemProps[] => (texts.data?.items ?? []).slice(0, shown).map((f, i) => {
    const blocked = blockedPath(f.path);
    const why = f.lossy ? t('name.lossy') : blocked ? t(`blocked.${blocked}`) : null;
    const shownName = displayName(f.name);
    const id = `${i}:${f.path}:${f.line}`;
    // With its text: another line at the same place is covered again.
    const at = `${id}:${f.text}`;
    const cover = covered(f.path, f.text);
    const open = bare.of === round && bare.ids.includes(at);
    const words = cover !== null && !open ? cover : around(f.text, asked);
    const about = { n: String(f.line), name: shownName };
    return {
      id,
      title: shownName,
      name: t('find.previewOne', { name: shownName }),
      leading: 'notes',
      meta: why ? [why] as const : [t('find.line', { n: String(f.line), text: displayName(words) })] as const,
      ...(why ? {} : { onOpen: () => onPreview(f), actions: {
        ...(cover === null ? {} : { inline: [{
          id: 'reveal', label: t(open ? 'find.cover' : 'find.reveal'), name: t(open ? 'find.coverOne' : 'find.revealOne', about), dismiss: true,
          onPress: () => setBare((x) => ({ of: round, ids: open ? x.ids.filter((y) => y !== at) : [...(x.of === round ? x.ids : []), at] })),
        }] as const }),
        menu: [{ id: 'show', label: t('find.show'), icon: 'files' as const, onAction: () => onOpen(parentOf(f.path)) }],
      } }),
    };
  }), [texts.data, shown, asked, onOpen, onPreview, t, bare, round]);

  let body;
  if (atTop && !tops && !top.isError && top.isFetching) body = <Skeleton variant="text" rows={5} />;
  // A top read that failed says so: never "Open a folder first" over folders it could not read.
  else if (atTop && top.isError && !tops) {
    body = <ComputerReads failures={[{ id: c.id, name: c.name, context: t('find.topFailed'), error: top.error, at: top.errorUpdatedAt, retry: top.refetch, busy: top.isFetching }]} />;
  } else if (atTop && (!tops || tops.length === 0)) body = <EmptyState size="sm" icon="files" title={t('find.top')} body={t('find.topBody')} />;
  else if (atTop && tops) body = <ItemList label={t('find.tops')} items={topItems} />;
  else if (!asked) body = null;
  else if (find.isError) {
    const { status: st, code } = (find.error ?? {}) as { status?: unknown; code?: unknown };
    // A program too old for the search in files answers 404 as well: only its own word about the folder says that it is gone.
    const gone = st === 404 && (!inText || code === 'Path not found');
    body = st === 403
      // The field that had the focus is gone with it, so the one thing left to press takes it.
      // eslint-disable-next-line jsx-a11y/no-autofocus
      ? <EmptyState size="sm" icon="warn" title={t('find.off')} action={<Button autoFocus busy={find.isFetching} onPress={() => void find.refetch()}>{t('action.checkAgain')}</Button>} />
      : gone
        ? <EmptyState size="sm" icon="not-found" title={t('pr.gone')} />
        : <ErrorState size="sm" title={t('find.failed')} body={t('find.failedBody')} error={find.error} onRetry={() => void find.refetch()} retrying={find.isFetching} />;
  } else if (!find.data) body = <Skeleton variant="text" rows={5} />;
  else if (inText && texts.data) {
    const { items, cut } = texts.data;
    body = !items.length
      ? <EmptyState size="sm" icon="search" picture={<Drawing art={artSearch} />} title={cut ? t('find.textSlow') : t('find.textNone', { q: asked })} body={cut ? t('find.textSlowBody') : t('find.textNoneBody')} />
      : (
        <>
          <RowNote>{cut ? t('find.textCut', { count: items.length }) : t('find.textCount', { count: items.length })}</RowNote>
          <ItemList label={t('find.list', { q: asked })} items={textItems} />
          {items.length > shown ? <TextButton onPress={() => setShown((n) => n + PAGE)}>{t('find.more')}</TextButton> : null}
        </>
      );
  } else if (!names.data) body = null;
  else if (names.data.items.length === 0) body = <EmptyState size="sm" icon="search" picture={<Drawing art={artSearch} />} title={t('find.none', { q: asked })} body={t('find.noneBody')} />;
  else {
    const items = names.data.items;
    body = (
      <>
        <RowNote>{names.data.capped ? t('find.capped', { count: FIND_CAP }) : t('find.count', { count: items.length })}</RowNote>
        <ItemList label={t('find.list', { q: asked })} items={foundItems} />
        {items.length > shown ? <TextButton onPress={() => setShown((n) => n + PAGE)}>{t('find.more')}</TextButton> : null}
      </>
    );
  }

  // The header's one quiet line says what the drawer does here: at the top, pick a folder (while its folders are listed);
  // in a folder, how a search runs.
  // Where the computer refuses this kind of search there is no field for it; the other kind stays in reach.
  const off = !atTop && !!asked && find.isError && (find.error as { status?: unknown } | null)?.status === 403;
  const subtitle = off ? undefined : atTop ? (tops && tops.length > 0 ? t('find.topNote') : undefined) : t(inText ? 'find.textHint' : 'find.hint');

  return (
    <Drawer sign="folder" resizeKey="files-find" overlayId="files-find" isOpen onOpenChange={(open) => { if (!open) onClose(); }} title={t('find.title', { folder: where })} why={subtitle} size="md" {...(fromTop && !atTop ? { onBack: () => pick(null), backLabel: t('find.back') } : {})}>
      <div className={s.preview}>
        {atTop ? null : <SegmentedControl label={t('find.by')} items={kinds} value={by} onChange={pickKind} />}
        {atTop || off ? null : (
          <Row gap={2} align="end">
            <SearchField
              label={t(inText ? 'find.textField' : 'find.field')}
              value={typed}
              onChange={setTyped}
              onSubmit={(v) => go(v)}
            />
            <Button variant="primary" icon="search" isDisabled={!clean} onPress={() => go(typed)}>{t('action.find')}</Button>
          </Row>
        )}
        {tooLong && !off ? <RowNote>{t('find.tooLong')}</RowNote> : null}
        {body}
      </div>
    </Drawer>
  );
}
