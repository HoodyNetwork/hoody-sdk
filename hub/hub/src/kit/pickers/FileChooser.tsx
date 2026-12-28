// FileChooser: the one dialog for choosing files or a folder on a computer. The host reads (ChooserReads: one folder at a
// time, an optional preview and an optional search below a folder); the kit owns everything a person does here:
//   - the computer (the kit ComputerPicker, when the host lists computers): the folder open on each one is kept while
//     the dialog is open, so switching back returns to the same place; a computer that cannot be opened is listed with
//     its reason and cannot be picked;
//   - the place: Up, Back, the folders above as steps (each one opens; a deep path folds its middle steps into one menu),
//     and one box that filters the open folder as it is typed, or, typed with a "/" (or "~" on a host that names the home
//     folder), is a path (its folder is listed, its last part filters; Enter opens the one match, or the folder named);
//   - the side column: the host's places, and the recent places and files this device keeps (`recents`);
//   - the list: kind, name (cut in the middle, the whole name in its tip), size and time; sorted from the header;
//     hidden names on request; a file `accept` refuses is listed with the reason and cannot be chosen;
//   - the modes: `file` (press a file to select it, press it again or Choose to take it), `files` (each press adds to or
//     removes from the chosen files, kept across folders and computers, against the caller's `limits`), `folder` (files are
//     listed but cannot be chosen; Use this folder takes the open one), `any` (a selected file, else the open folder);
//   - keys: arrows move, Enter opens or selects, Backspace goes up, letters jump to a name, Escape closes.
// What is chosen goes to `onChoose` as ChooserResult rows; a promise it returns keeps the dialog busy, and its rejection
// stays in the dialog with its details.
import { type KeyboardEvent, type ReactNode, useEffect, useMemo, useRef } from 'react';
import { Button as AriaButton, ListBox, ListBoxItem } from 'react-aria-components';
import { IconButton, cx } from '../controls/Button';
import { TextButton } from '../controls/Link';
import { SrOnly, Tag } from '../data/Display';
import { CodeBlock, type CodeLang } from '../data/Ids';
import { SearchField } from '../forms/fields';
import { pathCrumbs } from '../forms/pathPick';
import { formatBinaryBytes, formatBytes, formatRelative } from '../format';
import { Icon } from '../icons';
import { Dialog } from '../overlays/Dialog';
import { useInnerWheel } from '../overlays/innerWheel';
import { ActionMenu, type MenuAction } from '../overlays/Menu';
import { useIsPhone } from '../overlays/shared';
import { Notice } from '../states/Band';
import { ErrorState, Skeleton } from '../states/States';
import { ComputerPicker, type ComputerChoice } from './ComputerPicker';
import { useFileChooserCore, type ChooserRow, type ChooserT } from './FileChooser.hooks';
import {
  entryIcon, foldCrumbs, fullPathOf, hiddenCount, nameParts,
  type ChooserEntry, type ChooserPlaceLink, type ChooserReads, type ChooserResult,
} from './fileChooser';
import s from './FileChooser.module.css';

export type {
  ChooserEntry, ChooserFileRef, ChooserFind, ChooserFindAsk, ChooserFolder, ChooserFound, ChooserPlace, ChooserPlaceLink, ChooserPreview, ChooserPreviewState, ChooserReads, ChooserResult,
} from './fileChooser';

export interface FileChooserProps {
  /** Whether the surface is open. */
  isOpen: boolean;
  /** Request that this surface close. */
  onClose: () => void;
  /** The overlay's name (`data-hub-overlay`), unique on its page. */
  overlayId: string;
  /** What is chosen: one file, several files, a folder, or (`any`) one file or the open folder. */
  mode: 'file' | 'files' | 'folder' | 'any';
  /** The dialog's title; by default "Choose a file", "Choose files" or "Choose a folder". */
  title?: string;
  /** The primary's words ("Attach"); by default "Choose", or "Use this folder". */
  primaryLabel?: string;
  /** The host's reads. Each `want` must keep one identity (useCallback). */
  reads: ChooserReads;
  /** The computers to choose among (the kit ComputerPicker's rows; null while the list is read). Absent: the host has one
   *  place, and the chooser shows no computer. */
  computers?: readonly ComputerChoice[] | null;
  /** The computer list could not be read. */
  computersStatus?: { error?: unknown; onRetry?: () => void };
  /** The computer opened first (the chat's, the page's). */
  current?: string;
  /** How the root reads on a computer ("/", "~", "/srv/shop"). */
  rootLabel: string;
  /** The folder opened first on `current` (or in the one place): '' the root, "a/b/" below it. */
  start?: string;
  /** The home folder under the root ("home/ada/"), when the host knows it: the side column offers it after the top folder,
   *  and "~" typed in the box names it. */
  home?: string;
  /** The computer's name, for a host with one place (no `computers`): the title says where the files are. With
   *  `computers`, the chosen computer's name is used. */
  computerName?: string;
  /** Places the side column offers for a computer, after the top folder. */
  places?: (computer: string | null) => readonly ChooserPlaceLink[];
  /** Why a file cannot be chosen, in words the row shows; null when it can. Asked for files only. */
  accept?: (entry: ChooserEntry) => string | null;
  /** `files` mode: the most files taken, and one line stating the caller's own rules (sizes, kinds). `sizes: 'binary'`
   *  when that line's limits are kept in 1024s: every file's size here then reads on the same base, so a file of exactly
   *  a limit reads the limit ("24 KB" beside "up to 24 KB", never "25 KB"). */
  limits?: { maxFiles?: number; note?: string; sizes?: 'binary' };
  /** A short name (lowercase letters, digits, dashes): recent places and files, and the view, are kept on this device
   *  under it. Without it nothing is kept. */
  recents?: string;
  /** Takes the choice. A returned promise keeps the dialog busy; its rejection is shown here with its details. The host
   *  closes the dialog (onClose is not called for it). `false` (or a promise of it) says the host refused the choice (it
   *  shows `problem`): a refused choice is not kept in the recents. A list (or a promise of one) names the rows of
   *  `picked` the host took when it took only part: only those are kept. */
  onChoose: (picked: readonly ChooserResult[]) => void | false | readonly ChooserResult[] | Promise<void | false | readonly ChooserResult[]>;
  /** The host is working on the choice. */
  busy?: boolean;
  /** Why the last choice was refused, in the host's words (too large, not a text file). */
  problem?: string;
  /** The rejection of the host's own read of the choice, shown with its details. */
  error?: unknown;
}

type Mode = FileChooserProps['mode'];

/** Browse folders and choose files on a computer. */
export function FileChooser(p: FileChooserProps): ReactNode {
  // Mounted only while open: each opening starts from the caller's computer and folder.
  return p.isOpen ? <Open {...p} /> : null;
}

function Open(p: FileChooserProps) {
  const { onClose, mode, title, primaryLabel, reads, computers, computersStatus, rootLabel, computerName, limits, problem, error } = p;
  const c = useFileChooserCore(p);
  const { t, many, computer, choice, shown, place, folder, here, finding, found, ask, rows, cursor, cursorRow, tray, view, working, takesFolder, outside, filter } = c;
  const phone = useIsPhone();
  const listRef = useRef<HTMLDivElement>(null);
  // The entry list takes the wheel while the pointer is on it, also mid-run of the dialog's scroll.
  useInnerWheel(listRef);

  const onListKey = (e: KeyboardEvent) => {
    if (e.key !== 'Backspace' || e.target instanceof HTMLInputElement) return;
    e.preventDefault();
    if (finding) c.endFind();
    else if (shown !== '') c.up();
  };

  // The preview follows the selected file while the column shows.
  const previewOn = reads.preview !== undefined && view.preview && mode !== 'folder';
  const previewFile = useMemo(() => (previewOn && cursorRow ? { computer, path: cursorRow.dirIn + cursorRow.e.name, name: cursorRow.e.name } : null), [previewOn, computer, cursorRow?.dirIn, cursorRow?.e.name]); // eslint-disable-line react-hooks/exhaustive-deps -- the row's place and name are the file
  const wantPreview = reads.preview?.want;
  useEffect(() => { wantPreview?.(previewFile); }, [wantPreview, previewFile]);
  useEffect(() => () => wantPreview?.(null), [wantPreview]);

  const crumbs = pathCrumbs(shown);
  const side = c.side;
  const fold = foldCrumbs(crumbs.map(([path, part], i) => ({ path, label: i === 0 ? rootLabel : part, last: i === crumbs.length - 1 })));
  const onName = choice?.name ?? (many ? undefined : computerName);
  const upWhy = rootLabel === '/' ? t('fc.upTop') : t('fc.upRoot', { root: rootLabel });
  const viewItems: MenuAction[] = [
    { id: 'hidden', label: t('fc.hiddenShow'), checked: view.hidden, onAction: () => c.setView({ hidden: !view.hidden }) },
    ...(reads.preview && mode !== 'folder' ? [{ id: 'preview', label: t('fc.previewShow'), checked: view.preview, onAction: () => c.setView({ preview: !view.preview }) }] : []),
  ];
  const max = limits?.maxFiles;
  // One base for every size shown: the caller's limits' own when it says they are kept in 1024s.
  const sizeText = limits?.sizes === 'binary' ? formatBinaryBytes : formatBytes;

  return (
    <Dialog
      isOpen
      onOpenChange={(o) => { if (!o) onClose(); }}
      title={title ?? (onName ? t(`fc.titleOn.${mode}`, { computer: onName }) : t(`fc.title.${mode}`))}
      overlayId={p.overlayId}
      // Enter in the box is the box's (submitBox), as in the terminal: a held Enter, which the box's field lets pass,
      // never presses "Choose" / "Use this folder".
      fieldEnter="field"
      size="xl"
      className={s.dialog}
      primaryLabel={takesFolder ? t('fc.useFolder') : (primaryLabel ?? t('fc.choose'))}
      footer={mode === 'files' && (
        <span className={s.trayCount} role="status">
          {max !== undefined ? t('fc.trayOf', { count: tray.length, max }) : t('fc.trayCount', { count: tray.length })}
        </span>
      )}
      onPrimary={c.onPrimary}
      primaryDisabled={c.primaryOff}
      busy={working}
    >
      {(many || phone) && (
        <div className={s.top}>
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
          {phone && (
            <ActionMenu
              label={t('fc.places')}
              icon="home"
              placement="bottom start"
              items={side.flatMap((g) => g.links.map((l): MenuAction => ({ id: l.id, label: l.label, ...(l.icon ? { icon: l.icon } : {}), description: g.label, onAction: () => c.openSide(l) })))}
            />
          )}
        </div>
      )}
      <div className={cx(s.grid, previewOn && s.withPreview)} data-chooser="" data-mode={mode}>
        {!phone && (
          <div className={s.side} role="group" aria-label={t('fc.side')}>
            {side.map((g) => (
            <div key={g.id} className={s.sideGroup} role="group" aria-label={g.label}>
              <div className={s.sideLabel} aria-hidden="true">{g.label}</div>
              {g.links.map((l) => (
                <AriaButton key={l.id} className={s.sideLink} data-current={!l.recent && l.dir === shown ? '' : undefined} onPress={() => c.openSide(l)}>
                  <Icon name={l.icon ?? 'files'} size="sm" />
                  <span className={s.sideText} title={l.title ?? l.label}>{l.label}</span>
                </AriaButton>
              ))}
            </div>
          ))}
          </div>
        )}

        <div className={s.main}>
          <div className={s.whereLine}>
          <div className={s.where} role="group" aria-label={t('fc.where')}>
            <IconButton icon="arrow-up" size="sm" variant="ghost" label={t('fc.up')} isDisabled={shown === '' || place === null} {...(shown === '' && place !== null ? { disabledReason: upWhy } : {})} onPress={c.up} />
            <IconButton icon="arrow-left" size="sm" variant="ghost" label={t('fc.back')} isDisabled={!c.canBack} disabledReason={t('fc.backNone')} onPress={c.back} />
            <span className={s.crumbs}>
              {[...fold.head, ...(fold.folded.length ? [null] : []), ...fold.tail].map((x, i) => (
                <span key={x ? x.path : 'fold'} className={s.crumb}>
                  {i > 0 && <Icon name="chevron-right" size="sm" className={s.crumbSep} />}
                  {x === null ? (
                    <ActionMenu label={t('fc.crumbsMore')} items={fold.folded.map((f): MenuAction => ({ id: f.path, label: f.label, onAction: () => c.go(f.path) }))} />
                  ) : x.last ? <span className={s.mono} aria-current="location">{x.label}</span> : <TextButton literal onPress={() => c.go(x.path)}>{x.label}</TextButton>}
                </span>
              ))}
            </span>
          </div>
          <ActionMenu label={t('fc.view')} icon="sliders" items={viewItems} />
          </div>

          <div className={s.tools}>
            <SearchField
              label={t('fc.box')}
              placeholder={t('fc.boxPlaceholder')}
              value={c.text}
              onChange={c.typeText}
              onSubmit={c.submitBox}
              onKeyDown={(e) => {
                if (e.key !== 'ArrowDown') { e.continuePropagation(); return; }
                e.preventDefault();
                listRef.current?.focus();
              }}
              className={s.box}
            />
            {reads.find && (
              <TextButton icon="search" isDisabled={filter === '' || c.findOff !== null || place === null} disabledReason={c.findOff ?? t('fc.findNeedsWords')} onPress={c.startFind}>
                {t('fc.find')}
              </TextButton>
            )}
          </div>

          {finding && ask && (
            <div className={s.findLine} role="status">
              <span className={s.findWords}>{t('fc.findResults', { query: ask.query, folder: fullPathOf(rootLabel, ask.dir) })}</span>
              <TextButton onPress={c.endFind}>{t('fc.findBack')}</TextButton>
            </div>
          )}

          <div className={s.table}>
          {!finding && (
            <div className={s.head} role="group" aria-label={t('fc.sort')}>
              {(['name', 'size', 'modified'] as const).map((col) => {
                const on = view.sort === col;
                const words = t(`fc.col.${col}`);
                return (
                  <AriaButton key={col} className={cx(s.headCell, col === 'size' && s.col_size, col === 'modified' && s.col_modified)} aria-label={on ? t(view.desc ? 'fc.sortedDown' : 'fc.sortedUp', { column: words }) : t('fc.sortBy', { column: words })} onPress={() => c.sortBy(col)}>
                    <span aria-hidden="true">{words}</span>
                    {on && <Icon name={view.desc ? 'arrow-down' : 'arrow-up'} size="sm" />}
                  </AriaButton>
                );
              })}
            </div>
          )}

          <div className={s.listWrap} role="presentation" onKeyDown={onListKey}>
            <ListBox
              ref={listRef}
              aria-label={t('fc.entries')}
              className={s.list}
              items={rows}
              dependencies={[cursor, tray, mode, finding]}
              disabledKeys={rows.filter((r) => r.off).map((r) => r.key)}
              onAction={(k) => c.act(String(k))}
              renderEmptyState={() => (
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
              )}
            >
              {(r: ChooserRow) => {
                const current = cursor === r.key && !r.e.dir;
                const chosen = mode === 'files' && !r.e.dir && c.inTray(r);
                const [head, tail] = nameParts(r.e.name);
                const size = r.e.dir || r.e.size === null || r.e.size === undefined ? '' : sizeText(r.e.size);
                const when = r.e.modified === null || r.e.modified === undefined ? '' : formatRelative(r.e.modified);
                const said = [r.e.dir ? t('fc.folderRow', { name: r.e.name }) : r.e.name, size, when, current ? t('fc.selected') : '', chosen ? t('fc.chosen') : '', r.why ?? ''].filter(Boolean).join(', ');
                return (
                  <ListBoxItem id={r.key} textValue={r.e.name} aria-label={said} className={s.row} data-current={current ? '' : undefined} data-chosen={chosen ? '' : undefined}>
                    <span className={s.rowIcon}>
                      {chosen ? <Icon name="check" size="sm" /> : <Icon name={entryIcon(r.e)} size="sm" />}
                    </span>
                    <span className={s.rowMain}>
                      <span className={s.rowName} title={r.e.name}>
                        <span className={s.nameHead}>{head}</span>
                        {tail && <span className={s.nameTail}>{tail}</span>}
                        {r.e.link && <Icon name="link" size="sm" className={s.linkMark} label={t('fc.linkMark')} />}
                      </span>
                      {r.why ? <span className={s.rowWhy}>{r.why}</span> : finding && <span className={s.rowWhy}>{t('fc.foundIn', { folder: fullPathOf(rootLabel, r.dirIn) })}</span>}
                    </span>
                    <span className={cx(s.rowCell, s.col_size)}>{size}</span>
                    <span className={cx(s.rowCell, s.col_modified)}>{when}</span>
                  </ListBoxItem>
                );
              }}
            </ListBox>
          </div>
          </div>
          {found?.capped && <div className={s.under}>{t('fc.findCapped')}</div>}
          {!finding && here && (here.hidden ?? 0) > 0 && <div className={s.under}>{t('fc.unshown', { count: here.hidden ?? 0 })}</div>}
        </div>

        {previewOn && reads.preview && (
          <PreviewPane
            sizeText={sizeText}
            t={t}
            file={cursorRow ? { name: cursorRow.e.name, size: cursorRow.e.size ?? null, modified: cursorRow.e.modified ?? null, full: fullPathOf(rootLabel, cursorRow.dirIn + cursorRow.e.name) } : null}
            state={previewFile && reads.preview.of && reads.preview.of.path === previewFile.path && reads.preview.of.computer === previewFile.computer ? reads.preview.state : { kind: 'loading' }}
            onRetry={reads.preview.retry}
          />
        )}

        {mode === 'files' && tray.length > 0 && (
          <div className={s.tray} role="group" aria-label={t('fc.tray')}>
            {tray.map((x) => (
              <Tag key={(x.computer?.id ?? '') + '\n' + x.path} onRemove={() => c.untray(x)}>
                {x.computer && x.computer.id !== computer ? `${x.computer.name}: ${x.fullPath}` : x.fullPath}
              </Tag>
            ))}
          </div>
        )}
      </div>

      {c.full && max !== undefined && <Notice level="warn" inline>{t('fc.trayFull', { count: max })}</Notice>}
      {limits?.note && <div className={s.under}>{limits.note}</div>}
      {problem && <Notice level="warn" inline><span role="alert">{problem}</span></Notice>}
      {(c.failure ?? error ?? null) !== null && <ErrorState size="compact" title={t('fc.chooseFailed')} error={c.failure === true ? undefined : (c.failure ?? error)} />}
    </Dialog>
  );
}

type T = ChooserT;

/** The line the list shows instead of rows: why there is nothing to choose from. */
function ListNote({ t, noComputer, outside, rootLabel, at, finding, find, folder, asked, filter, mode, hidden }: {
  t: T; noComputer: boolean; outside: boolean; rootLabel: string; at: string; finding: boolean;
  find: { reading: boolean; failed: boolean; error: unknown } | null;
  /** The folder shown (its listing is in), and what the host says of the folder asked for. */
  folder: ChooserReads['folder'] | null; asked: ChooserReads['folder'];
  filter: string; mode: Mode; hidden: boolean;
}): ReactNode {
  const line = (words: string) => <div className={s.note}>{words}</div>;
  if (noComputer) return line(t('fc.noComputer'));
  if (outside) return line(t('fc.outside', { root: rootLabel }));
  if (finding && find) {
    if (find.failed) return <div className={s.note}><ErrorState size="compact" title={t('fc.findFailed')} error={find.error} /></div>;
    return find.reading ? <div className={s.note} aria-busy="true">{t('fc.findReading')}</div> : line(t('fc.findNone'));
  }
  if (asked.blocked) return line(asked.blocked);
  if (asked.failed && !asked.reading) return <div className={s.note}><ErrorState size="sm" title={t('fc.failedAt', { path: at })} error={asked.error} onRetry={asked.retry} /></div>;
  if (folder === null) return <div className={s.note} aria-busy="true"><Skeleton rows={5} /><SrOnly>{t('fc.reading')}</SrOnly></div>;
  if (folder.entries.length === 0) return line(t('fc.empty'));
  if (filter !== '') return line(t('fc.noMatch', { filter }));
  if (!hidden && hiddenCount(folder.entries) === folder.entries.length) return line(t('fc.hiddenOnly'));
  return line(mode === 'folder' ? t('fc.noFolders') : t('fc.empty'));
}

/** The selected file: its name, size, time and whole path, then its first lines or its picture. */
function PreviewPane({ t, file, state, onRetry, sizeText }: { t: T; sizeText: (bytes: number) => string; file: { name: string; size: number | null; modified: number | null; full: string } | null; state: NonNullable<ChooserReads['preview']>['state']; onRetry?: () => void }): ReactNode {
  // A text file of no known kind shows as typed.
  const lang: CodeLang = state.kind === 'text' && state.lang ? state.lang : 'plain';
  return (
    <div className={s.preview} role="group" aria-label={t('fc.preview')}>
      <div className={s.sideLabel} aria-hidden="true">{t('fc.preview')}</div>
      {file === null ? <div className={s.note}>{t('fc.previewHint')}</div> : (
        <>
          <div className={s.previewName} data-literal="">{file.name}</div>
          <div className={s.previewMeta}>{[file.size === null ? t('fc.sizeUnknown') : sizeText(file.size), file.modified === null ? '' : formatRelative(file.modified)].filter(Boolean).join(' · ')}</div>
          <div className={cx(s.previewPath, s.mono)} data-literal="">{file.full}</div>
          {state.kind === 'loading' ? <Skeleton rows={4} />
            : state.kind === 'image' ? <img className={s.previewImage} src={state.url} alt={t('fc.previewOf', { name: file.name })} />
              : state.kind === 'text' ? (
                <>
                  <CodeBlock code={state.text} label={t('fc.previewOf', { name: file.name })} lang={lang} wrap maxHeight="md" // reason: a file of no known kind shows as typed
                  />
                  {state.more && <div className={s.under}>{t('fc.previewMore')}</div>}
                </>
              ) : state.kind === 'none' ? <div className={s.note}>{state.why}</div>
                : <ErrorState size="compact" className={s.previewFailed} title={t('fc.previewFailed')} error={state.error} onRetry={onRetry} />}
        </>
      )}
    </div>
  );
}
