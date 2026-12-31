// FolderPick in the terminal: the path is typed, and the folders of the place typed so far are offered under it (PathField.term).
//   - "/srv", "srv" and, where the home folder is known, "~/srv" are all taken; "." and ".." are worked out.
//   - What is typed is handed on while it can be chosen. A path `refuse` says no to is never handed on: the choice from before stands
//     again, and the reason names the path. So the field at rest always shows what will be sent.
//   - Emptied: no folder where one may be left out, else the home folder.
//   - A path that isn't in the folder it was typed for is taken, as "Use it anyway" does on the web, and a line says that it doesn't exist.
//   - Not here: the places at the side and "New folder" (both are in the web Hub).
import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, type Ref } from 'react';
import { useFocusControl, type BoxRenderable } from '@term/kit';
import { Box } from '../../term/prim';
import { PathField } from '../forms/PathField';
import type { PathReads } from '../forms/pathPick';
import { BrowseNote } from '../forms/termField';
import { fullPathOf } from '../pickers/fileChooser';
import { useStrings } from '../strings';
import type * as Web from './FolderPick';
import strings from './folder.strings.en.json';

export type { FolderBrowseProps, FolderBrowseState, FolderPickPlace, FolderPickProps } from './FolderPick';

const NOTHING: PathReads = { entries: [], want: () => undefined };

/** What was typed as a path under the root: a folder ends in "/", '' is the root. null: nothing typed. */
function pathOf(typed: string, rootLabel: string, home: string | undefined, file: boolean): string | null {
  let text = typed.trim();
  if (!text) return null;
  const root = rootLabel.endsWith('/') ? rootLabel : `${rootLabel}/`;
  if (text === rootLabel) text = '';
  else if (text.startsWith(root)) text = text.slice(root.length);
  else if (home !== undefined && (text === '~' || text.startsWith('~/'))) text = home + text.slice(2);
  const parts: string[] = [];
  for (const part of text.split('/')) {
    if (part === '..') parts.pop();
    else if (part && part !== '.') parts.push(part);
  }
  const path = parts.join('/');
  return path && !(file && !text.endsWith('/')) ? `${path}/` : path;
}

/** Terminal FolderPick — type a folder's or a file's path, with the real folders offered. */
export const FolderPick: typeof Web.FolderPick = (props) => {
  const { label, value: given, onChange, mode = 'folder', absolute, computer = null, computerName, rootLabel = '/', refuse, off, onClear, placeholder, allowMissing = false } = props;
  const t = useStrings(strings);
  const box = useRef<BoxRenderable | null>(null);
  const focus = useFocusControl();
  useImperativeHandle(props.fieldRef as Ref<{ focus: () => void }> | undefined, () => ({ focus: () => void focus.focusFirst(box.current, 'asked') }), [focus]);

  // Inside, a path is always under the root and a folder ends in "/", as in the web's version.
  const value = given === undefined || (absolute && given === '') ? undefined
    : !absolute ? given : given === '/' ? '' : `${given.replace(/^\/+|\/+$/gu, '')}${mode === 'file' ? '' : '/'}`;

  const reads = off ? null : props.reads;
  const chooser = reads && 'folder' in reads ? reads : null;
  const home = props.home ?? chooser?.home ?? undefined;
  const chooserWant = chooser?.want;
  const folder = chooser?.folder;
  const want = useCallback((dir: string | null) => chooserWant?.(dir === null ? null : { computer, dir }), [chooserWant, computer]);
  const read = useMemo<PathReads>(() => {
    if (!reads) return NOTHING;
    if (!folder) return reads as PathReads;
    return {
      entries: folder.entries.filter((e) => !e.off),
      dir: folder.place && folder.place.computer === computer ? folder.place.dir : null,
      reading: !!folder.reading, failed: !!folder.failed || !!folder.blocked, outside: !!folder.outside, want,
    };
  }, [reads, folder, computer, want]);

  /** What stands in the box while it is typed in, and what was chosen as that began. */
  const [draft, setDraft] = useState<string | null>(null);
  const before = useRef<{ value: string | undefined } | null>(null);
  const handed = useRef(value);
  if (!before.current) handed.current = value;
  const [refused, setRefused] = useState<string | null>(null);
  /** The path that was left standing though its folder doesn't list it. */
  const [absent, setAbsent] = useState<{ path: string; words: string } | null>(null);
  const hand = (path: string | undefined) => {
    if (path === undefined || path === handed.current) return;
    handed.current = path;
    onChange(absolute ? `/${path.replace(/\/$/u, '')}` : path);
  };
  const type = (text: string) => {
    before.current ??= { value };
    setDraft(text);
    setRefused(null);
    setAbsent(null);
    const path = pathOf(text, rootLabel, home, mode !== 'folder');
    if (path === null) {
      if (onClear) { handed.current = undefined; onClear(); } else hand(home);
      return;
    }
    const why = mode === 'file' && (path === '' || path.endsWith('/')) ? t('onlyFiles') : refuse?.(path) ?? null;
    if (!why) { hand(path); return; }
    setRefused(`${fullPathOf(rootLabel, path).replace(/(.)\/$/u, '$1')}: ${why}`);
    hand(before.current.value ?? home);
  };

  /** Asked as the box is left, while the host still has the folder that was typed in. Only what a whole listing shows is said as a fact. */
  const lookFor = () => {
    const path = handed.current;
    if (draft === null || refused || allowMissing || !path || path === home || !folder) return;
    const bare = path.replace(/\/$/u, '');
    const cut = bare.lastIndexOf('/') + 1;
    const listed = folder.place?.dir === bare.slice(0, cut) && !folder.reading && !folder.failed && !folder.hidden;
    const missing = listed && !folder.entries.some((e) => e.name === bare.slice(cut));
    const unread = draft.trim().endsWith('/') && !!folder.failed;
    if (missing || unread) setAbsent({ path, words: t(missing ? 'path.missing' : 'path.unsure', { path: fullPathOf(rootLabel, bare), computer: computerName ?? t('computer') }) });
  };

  // Without reads there is no list and no root before the box: the whole path stands in it.
  const shown = value === undefined ? '' : reads ? value : fullPathOf(rootLabel, value);
  const root = reads ? rootLabel : null;
  const inBox = draft === null ? shown : root !== null && rootLabel === '/' ? draft.replace(/^\/+/u, '') : draft;
  return (
    <Box dir="column" shrink={0} boxRef={box}>
      <BrowseNote.Provider value={false}>
      <PathField
        aria-label={label}
        value={inBox}
        onChange={type}
        onCommit={() => { lookFor(); before.current = null; setDraft(null); }}
        read={read}
        mode={mode}
        rootLabel={root}
        placeholder={placeholder ?? t(mode === 'file' ? 'pickFile' : 'pick')}
        isDisabled={!!props.isDisabled}
        {...(refused ? { errorMessage: refused } : {})}
        {...(off ? { description: off } : absent && absent.path === value ? { description: absent.words } : {})}
      />
      </BrowseNote.Provider>
    </Box>
  );
};

/** Terminal FolderBrowse — the same field inside a window: the window's own button takes what is typed. */
export const FolderBrowse: typeof Web.FolderBrowse = ({ start, onChoose, onState, refuse, ...props }) => {
  // The folder it opens in stands chosen from the start, as in the web's list. A refused path never gets here: the field says why.
  const [path, setPath] = useState(start);
  const why = refuse?.(path) ?? null;
  const ready = why === null;
  const take = useRef<() => void>(() => undefined);
  take.current = () => { if (ready) onChoose(path); };
  useEffect(() => { onState({ path, why, ready, choose: () => take.current() }); }, [onState, path, why, ready]);
  return <FolderPick {...props} {...(refuse ? { refuse } : {})} value={path} onChange={setPath} />;
};
