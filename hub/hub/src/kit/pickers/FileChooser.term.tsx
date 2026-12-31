// FileChooser in the terminal (the web's FileChooser.tsx): the one dialog for choosing files or a folder on a
// computer. The reads, the place kept per computer, the modes, the chosen files and what a choice sends are the web
// file's own rules, kept line for line: a change to them there is made here too. Drawn as the web's phone layout:
//   Computer [shop-1 ▾]   Places ▾
//   ↑ Up  ← Back  ~ / src / app          View ▾
//   / Filter, or type a path             Find in subfolders
//    ..
//   ›  src
//      README.md                              2.1 KB · 3 days ago
//   2 files chosen  [~/a.txt ×] [~/b.txt ×]
// - Places and the recent places and files are one menu. The view menu holds hidden files and the sort.
// - Keys in the list: ↓/↑ move, Enter or Space opens or selects, Backspace goes up (or ends a search). Opening a folder
//   from the list (a folder row, a search match, Backspace) replaces the rows, so the row that had the focus is gone:
//   the focus comes back to the list once the new rows are drawn, unless the person has put it elsewhere meanwhile.
// - ↓ in the box moves into the list, as on the web.
// - No preview column: the selected file is named by its row.
// - Below the top folder the list starts with "..", the folder above (as Up and Backspace).
import { type ReactNode, useEffect, useRef, useState } from 'react';
import type * as Web from './FileChooser';
import { Box, Pressable, Scroll, Text, useFocusControl, useFocusedNode, type Focusable, type FocusControl, type FocusId, type Key } from '../../term/prim';
import { Button } from '../controls/Button';
import { TextButton } from '../controls/Link';
import { Tag } from '../data/Display';
import { SearchField } from '../forms/fields';
import { pathCrumbs } from '../forms/pathPick';
import { formatBinaryBytes, formatBytes, formatRelative } from '../format';
import { Dialog } from '../overlays/Dialog';
import { ActionMenu, type MenuAction } from '../overlays/Menu';
import { Notice } from '../states/Band';
import { ErrorState } from '../states/States';
import { ComputerPicker } from './ComputerPicker';
import { useFileChooserCore, type ChooserT } from './FileChooser.hooks';
import { foldCrumbs, fullPathOf, hiddenCount, type ChooserReads } from './fileChooser';

export type {
  ChooserEntry, ChooserFileRef, ChooserFind, ChooserFindAsk, ChooserFolder, ChooserFound, ChooserPlace, ChooserPlaceLink, ChooserPreview, ChooserPreviewState, ChooserReads, ChooserResult,
} from './fileChooser';

export type { FileChooserProps } from './FileChooser';
type FileChooserProps = Web.FileChooserProps;

type Mode = FileChooserProps['mode'];

// Mounted only while open: each opening starts from the caller's computer and folder.
export const FileChooser: typeof Web.FileChooser = (p) => (p.isOpen ? <Open {...p} /> : null);

function Open(p: FileChooserProps) {
  const { onClose, mode, title, primaryLabel, reads, computers, computersStatus, rootLabel, computerName, limits, problem, error } = p;
  const c = useFileChooserCore(p);
  const { t, many, computer, choice, shown, place, folder, here, finding, found, ask, rows, cursor, tray, view, working, takesFolder, outside, filter } = c;
  // The list's rows by key (the cursor moves among them), and the row the arrows left from.
  const stops = useRef(new Map<string, { current: Focusable | null }>());
  const [at, setAt] = useState<string | null>(null);
  // Set when a folder is opened from the list; the effect after `stop` gives the focus back to the new rows. The
  // dialog's own focus scope (its layer has its own FocusRoot) is read from inside it by DialogFocus.
  const backToList = useRef(false);
  const dialogFocus = useRef<FocusControl | null>(null);
  // The stop the scope handed the focus to while the list was waiting for its folder (the opened row was removed and
  // nothing of the list was there to take it). It stays the list's to take back until the focus moves off it: a key
  // that moves nothing there (↓ on a button) leaves it, a Tab away makes the focus the person's.
  const waitedOn = useRef<FocusId | null>(null);
  const onDialogFocus = (): void => {
    const scope = dialogFocus.current;
    if (scope === null) return;
    if (backToList.current && scope.handed()) waitedOn.current = scope.current();
    else if (scope.current() !== waitedOn.current) waitedOn.current = null;
  };

  const stopOf = (key: string) => {
    let h = stops.current.get(key);
    if (!h) { h = { current: null }; stops.current.set(key, h); }
    return h;
  };
  const onRowKey = (k: Key, key: string): boolean => {
    const i = rows.findIndex((r) => r.key === key);
    const to = (j: number) => { stops.current.get(rows[Math.max(0, Math.min(rows.length - 1, j))]?.key ?? '')?.current?.focus(); return true; };
    switch (k.name) {
      case 'down': return to(i + 1);
      case 'up': if (i === 0 && parentRow) { parentStop.current?.focus(); return true; } return to(i - 1);
      case 'home': return to(0);
      case 'end': return to(rows.length - 1);
      case 'pagedown': return to(i + 10);
      case 'pageup': return to(i - 10);
      case 'backspace':
        if (finding) { backToList.current = true; c.endFind(); }
        else if (shown !== '') { backToList.current = true; c.up(); }
        return true;
      default: return false;
    }
  };

  const crumbs = pathCrumbs(shown);
  const side = c.side;
  const fold = foldCrumbs(crumbs.map(([path, part], i) => ({ path, label: i === 0 ? rootLabel : part, last: i === crumbs.length - 1 })));
  const onName = choice?.name ?? (many ? undefined : computerName);
  const upWhy = rootLabel === '/' ? t('fc.upTop') : t('fc.upRoot', { root: rootLabel });
  // "..": the folder above, first in the list while one is shown below the top folder (not over a search's matches).
  const parentRow = shown !== '' && place !== null && !finding && !outside;
  const parentStop = useRef<Focusable | null>(null);

  // The sort actions, as the web's column heads: gone while a search's matches are shown (they come in the order found,
  // and a sort there changed nothing but the folder's stored order); the sort in use says its direction and what a press
  // does (the web head's own words).
  const viewItems: MenuAction[] = [
    { id: 'hidden', label: t('fc.hiddenShow'), checked: view.hidden, onAction: () => c.setView({ hidden: !view.hidden }) },
    ...(finding ? [] : (['name', 'size', 'modified'] as const).map((col): MenuAction => ({
      id: `sort-${col}`, label: t('fc.sortBy', { column: t(`fc.col.${col}`) }), checked: view.sort === col, onAction: () => c.sortBy(col),
      ...(view.sort === col ? { description: t(view.desc ? 'fc.sortedDown' : 'fc.sortedUp', { column: t(`fc.col.${col}`) }) } : {}),
    }))),
  ];

  const max = limits?.maxFiles;
  // One base for every size shown: the caller's limits' own when it says they are kept in 1024s.
  const sizeText = limits?.sizes === 'binary' ? formatBinaryBytes : formatBytes;
  const stop = at !== null && rows.some((r) => r.key === at) ? at : cursor !== null && rows.some((r) => r.key === cursor) ? cursor : rows[0]?.key;
  // Back to the list after a folder was opened from it (backToList): the row that had the focus unmounted, so nothing
  // has it; the list's stop (the file a search match selected, else the first row) takes it once rows are drawn.
  // A folder that answers late leaves a frame with no rows: the scope hands the removed focus to a button of the
  // dialog meanwhile (waitedOn), which nobody chose, so the list takes it back from there too. A focus the person
  // moved while waiting is theirs and stays.
  // A folder whose listing came back with nothing to show has no row to take it: its ".." row does (Backspace there
  // goes up again), once that listing is in.
  const emptied = rows.length === 0 && parentRow && here !== null && here.reading !== true;
  useEffect(() => {
    if (!backToList.current || (rows.length === 0 && !emptied)) return;
    backToList.current = false;
    const waited = waitedOn.current;
    waitedOn.current = null;
    const scope = dialogFocus.current;
    if (scope === null) return;
    const has = scope.current();
    if (has !== null && has !== waited) return;
    const to = emptied ? parentStop.current : stop !== undefined ? stops.current.get(stop)?.current : null;
    if (!to) return;
    to.focus();
    // The Hub put the focus there, not the person: the Enter that opened the folder, still held or pressed again as
    // the rows arrive, must not also press the row it landed on (a search match arrives selected: that press chose it).
    scope.arrived();
  }, [rows, stop, emptied]);
  return (
    <Dialog
      isOpen
      onOpenChange={(o) => { if (!o) onClose(); }}
      title={title ?? (onName ? t(`fc.titleOn.${mode}`, { computer: onName }) : t(`fc.title.${mode}`))}
      overlayId={p.overlayId}
      size="xl"
      primaryLabel={takesFolder ? t('fc.useFolder') : (primaryLabel ?? t('fc.choose'))}
      onPrimary={c.onPrimary}
      primaryDisabled={c.primaryOff}
      busy={working}
      // Enter in the box opens or selects what was typed (submitBox), as on the web, where the box's own Enter runs
      // first; the terminal dialog would otherwise take it for the primary and choose the folder already open.
      fieldEnter="field"
    >
      <Box dir="column" gap={1} shrink={0}>
        <DialogFocus into={dialogFocus} onFocus={onDialogFocus} />
        <Box dir="row" wrap gapX={2} align="center" shrink={0}>
          {many && (
            <ComputerPicker
              label={t('fc.computer')}
              placeholder={t('fc.computerPick')}
              computers={computers ?? undefined}
              value={computer ?? undefined}
              status={computersStatus}
              isDisabled={working}
              onChange={c.switchTo}
            />
          )}
          <ActionMenu
            label={t('fc.places')}
            icon="home"
            placement="bottom start"
            items={side.flatMap((g) => g.links.map((l): MenuAction => ({ id: l.id, label: l.label, description: g.label, onAction: () => c.openSide(l) })))}
          />
        </Box>

        <Box dir="row" wrap gapX={2} align="center" shrink={0}>
          <Box dir="row" wrap gapX={1} align="center" shrink={1} sem={{ role: 'group', name: t('fc.where') }}>
            <Button variant="ghost" size="sm" isDisabled={shown === '' || place === null} {...(shown === '' && place !== null ? { disabledReason: upWhy } : {})} onPress={c.up}>{t('fc.up')}</Button>
            <Button variant="ghost" size="sm" isDisabled={!c.canBack} disabledReason={t('fc.backNone')} onPress={c.back}>{t('fc.back')}</Button>
            {[...fold.head, ...(fold.folded.length ? [null] : []), ...fold.tail].map((x, i) => (
              <Box key={x ? x.path : 'fold'} dir="row" gap={1} shrink={0}>
                {i > 0 && !(i === 1 && rootLabel === '/') && <Text colour="faint" sem={{ hidden: true }}>/</Text>}
                {x === null ? (
                  <ActionMenu label={t('fc.crumbsMore')} items={fold.folded.map((f): MenuAction => ({ id: f.path, label: f.label, onAction: () => c.go(f.path) }))} />
                ) : x.last ? <Text bold sem={{ current: 'location' }}>{x.label}</Text> : <TextButton literal onPress={() => c.go(x.path)}>{x.label}</TextButton>}
              </Box>
            ))}
          </Box>
          <ActionMenu label={t('fc.view')} icon="sliders" items={viewItems} />
        </Box>

        <Box dir="row" wrap gapX={2} align="center" shrink={0}>
          <SearchField
            label={t('fc.box')}
            placeholder={t('fc.boxPlaceholder')}
            value={c.text}
            onChange={c.typeText}
            onSubmit={c.submitBox}
            // ↓ moves from the box into the list, as on the web (FileChooser.tsx): onto the list's stop, the row Tab
            // reaches (the first match while a filter is typed).
            onKeyDown={(e) => {
              if (e.key !== 'ArrowDown') { e.continuePropagation(); return; }
              e.preventDefault();
              if (stop !== undefined) stops.current.get(stop)?.current?.focus();
            }}
          />
          {reads.find && (
            <TextButton icon="search" isDisabled={filter === '' || c.findOff !== null || place === null} disabledReason={c.findOff ?? t('fc.findNeedsWords')} onPress={c.startFind}>
              {t('fc.find')}
            </TextButton>
          )}
        </Box>

        {finding && ask && (
          <Box dir="row" wrap gapX={2} shrink={0} sem={{ role: 'status' }}>
            <Text colour="muted">{t('fc.findResults', { query: ask.query, folder: fullPathOf(rootLabel, ask.dir) })}</Text>
            <TextButton onPress={c.endFind}>{t('fc.findBack')}</TextButton>
          </Box>
        )}

        {parentRow && (
          <Pressable
            dir="row"
            gap={1}
            shrink={0}
            handle={parentStop}
            tabStop={rows.length === 0}
            onPress={() => { backToList.current = true; c.up(); }}
            onKey={(k) => {
              if (k.name === 'down' && rows[0]) { stops.current.get(rows[0].key)?.current?.focus(); return true; }
              if (k.name === 'backspace') { backToList.current = true; c.up(); return true; }
              return false;
            }}
            sem={{ role: 'button', name: t('fc.parentRow') }}
          >
            <Text colour="ink" shrink={0} sem={{ hidden: true }}>{PARENT_MARK}</Text>
            <Text colour="ink" sem={{ hidden: true }}>{PARENT_NAME}</Text>
          </Pressable>
        )}
        {rows.length === 0 ? (
          <ListNote
            t={t}
            noComputer={place === null}
            outside={outside || folder.outside === true}
            rootLabel={rootLabel}
            at={fullPathOf(rootLabel, shown).replace(/(.)\/+$/u, '$1')}
            finding={finding}
            find={finding ? { reading: !found || found.reading === true, failed: found?.failed === true, error: found?.error } : null}
            folder={here}
            asked={folder}
            filter={filter}
            mode={mode}
            hidden={view.hidden}
          />
        ) : (
          <Scroll dir="column" maxHeight={LIST_ROWS} followFocus sem={{ role: 'listbox', name: t('fc.entries') }}>
            {rows.map((r) => {
              const current = cursor === r.key && !r.e.dir;
              const chosen = mode === 'files' && !r.e.dir && c.inTray(r);
              const size = r.e.dir || r.e.size === null || r.e.size === undefined ? '' : sizeText(r.e.size);
              const when = r.e.modified === null || r.e.modified === undefined ? '' : formatRelative(r.e.modified);
              const name = r.e.name;
              const said = [r.e.dir ? t('fc.folderRow', { name }) : name, size, when, current ? t('fc.selected') : '', chosen ? t('fc.chosen') : '', r.why ?? ''].filter(Boolean).join(', ');
              const under = r.why ?? (finding ? t('fc.foundIn', { folder: fullPathOf(rootLabel, r.dirIn) }) : null);
              return (
                <Pressable
                  key={r.key}
                  dir="column"
                  shrink={0}
                  handle={stopOf(r.key)}
                  tabStop={r.key === stop}
                  onPress={() => { if (!r.off && (r.e.dir || finding)) backToList.current = true; c.act(r.key); }}
                  onKey={(k) => onRowKey(k, r.key)}
                  onFocusChange={(f) => { if (f) setAt(r.key); }}
                  sem={{ role: 'option', name: said, selected: current || chosen, ...(r.off ? { disabled: true } : {}) }}
                >
                  <Box dir="row" gap={1} shrink={0} sem={{ hidden: true }}>
                    <Text colour={r.off ? 'faint' : 'ink'} shrink={0}>{chosen ? '[x]' : current ? '(•)' : r.e.dir ? ' › ' : '   '}</Text>
                    <Text truncate colour={r.off ? 'faint' : 'ink'} bold={current || chosen}>{name}{r.e.link ? ` (${t('fc.linkMark')})` : ''}</Text>
                    <Box dir="row" grow={1} justify="end" shrink={0}><Text colour="muted">{[size, when].filter(Boolean).join(' · ')}</Text></Box>
                  </Box>
                  {under ? <Box pad={{ left: 4 }} shrink={0} sem={{ hidden: true }}><Text colour="muted" truncate>{under}</Text></Box> : null}
                </Pressable>
              );
            })}
          </Scroll>
        )}
        {found?.capped && <Text colour="muted">{t('fc.findCapped')}</Text>}
        {!finding && here && (here.hidden ?? 0) > 0 && <Text colour="muted">{t('fc.unshown', { count: here.hidden ?? 0 })}</Text>}

        {mode === 'files' && (
          <Box dir="row" wrap gapX={1} align="center" shrink={0} sem={{ role: 'group', name: t('fc.tray') }}>
            <Text colour="muted" sem={{ role: 'status' }}>{max !== undefined ? t('fc.trayOf', { count: tray.length, max }) : t('fc.trayCount', { count: tray.length })}</Text>
            {tray.map((x) => (
              <Tag key={(x.computer?.id ?? '') + '\n' + x.path} onRemove={() => c.untray(x)}>
                {x.computer && x.computer.id !== computer ? `${x.computer.name}: ${x.fullPath}` : x.fullPath}
              </Tag>
            ))}
          </Box>
        )}

        {c.missing !== null && <Notice level="warn" inline>{t('fc.recentGone', { name: c.missing })}</Notice>}
        {c.full && max !== undefined && <Notice level="warn" inline>{t('fc.trayFull', { count: max })}</Notice>}
        {limits?.note && <Text colour="muted">{limits.note}</Text>}
        {problem && <Notice level="warn" inline>{problem}</Notice>}
        {(c.failure ?? error ?? null) !== null && <ErrorState size="compact" title={t('fc.chooseFailed')} error={c.failure === true ? undefined : (c.failure ?? error)} />}
      </Box>
    </Dialog>
  );
}

/** Rows of the list shown at once; the rest scroll. */
const LIST_ROWS = 14;
/** The ".." row: the folder above, drawn as a path names it. */
const PARENT_MARK = ' ▴ ';
const PARENT_NAME = '..';

type T = ChooserT;

/** Hands the dialog's focus scope out: the chooser's body is drawn inside the dialog's FocusRoot, its state outside. */
function DialogFocus({ into, onFocus }: { into: { current: FocusControl | null }; /** Told each time the scope's focus is told (moved, handed on, told again). */ onFocus: () => void }): null {
  into.current = useFocusControl();
  useFocusedNode(onFocus);
  return null;
}

/** The line the list shows instead of rows: why there is nothing to choose from. */
function ListNote({ t, noComputer, outside, rootLabel, at, finding, find, folder, asked, filter, mode, hidden }: {
  t: T; noComputer: boolean; outside: boolean; rootLabel: string; at: string; finding: boolean;
  find: { reading: boolean; failed: boolean; error: unknown } | null;
  /** The folder shown (its listing is in), and what the host says of the folder asked for. */
  folder: ChooserReads['folder'] | null; asked: ChooserReads['folder'];
  filter: string; mode: Mode; hidden: boolean;
}): ReactNode {
  const line = (words: string, busy = false) => <Text colour="muted" sem={busy ? { busy: true } : undefined}>{words}</Text>;
  if (noComputer) return line(t('fc.noComputer'));
  if (outside) return line(t('fc.outside', { root: rootLabel }));
  if (finding && find) {
    if (find.failed) return <ErrorState size="compact" title={t('fc.findFailed')} error={find.error} />;
    return find.reading ? line(t('fc.findReading'), true) : line(t('fc.findNone'));
  }
  if (asked.blocked) return line(asked.blocked);
  if (asked.failed && !asked.reading) return <ErrorState size="sm" title={t('fc.failedAt', { path: at })} error={asked.error} onRetry={asked.retry} />;
  if (folder === null) return line(t('fc.reading'), true);
  if (folder.entries.length === 0) return line(t('fc.empty'));
  if (filter !== '') return line(t('fc.noMatch', { filter }));
  if (!hidden && hiddenCount(folder.entries) === folder.entries.length) return line(t('fc.hiddenOnly'));
  return line(mode === 'folder' ? t('fc.noFolders') : t('fc.empty'));
}
