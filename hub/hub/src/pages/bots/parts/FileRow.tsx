// One file of the Files tab: its name as the way to open it, and its row (kit StateRow): a small picture or its kind, the task it
// came from, when, and the computer. A file that cannot be opened keeps its name as text and says why as its state.
import { hostEnv } from '@core';
import { ComputerLink, Link, OutcomeBanner, PictureDialog, StateRow, StatusPill, TextButton, When, useDrawerParam, useStrings, useWipeOn } from '@kit';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { readFilePreview, saveBotFile, type Computer } from '../data';
import { botLinks } from '../links';
import { plainLine, scrubSecrets } from '../logic';
import { hostOf } from '../made.data';
import { KIND_ICON, isOff, openWay, reachOf, type BotFile, type OpenWay } from '../made.logic';
import botStrings from '../strings.en.json';
import { useFilePicture } from './filePicture';
import strings from './Files.strings.en.json';

/** A file's name as shown: outside text, on one line. */
export const fileTitle = (f: Pick<BotFile, 'name'>): string => plainLine(f.name, 120);
/** The title of the task a file came from, as shown; '' for none, or one whose title is not known. */
export const taskName = (f: Pick<BotFile, 'task'>): string => (f.task ? plainLine(scrubSecrets(f.task.title), 80) : '');
/** The task's own view on the Tasks tab, where a finished task is found too. */
export const taskHref = (botKey: string, id: string): string => `${botLinks.tab(botKey, 'work')}&finished=1&wsel=${encodeURIComponent(id)}`;

/** What a press on a file does on this page: `save` puts the Bot's copy on the person's device, `view` shows a picture large. */
export interface FileActs { save: (f: BotFile) => void; view: (f: BotFile) => void }

/** What did not work: the read of the copy for the device, or of the large picture. */
interface ActFailure { what: 'save' | 'view'; cause: unknown }
/** The picture that is open; `url` null while it is read. */
interface OpenPicture { file: BotFile; url: string | null }
/** What the presses left on the page: a failure to say (FileFailure) and the open picture (OpenedPicture). Mostly neither. */
export interface FileActsState { acts: FileActs; error: ActFailure | null; dismiss: () => void; open: OpenPicture | null; close: () => void }

export function useFileActs(botKey: string): FileActsState {
  const [error, setError] = useState<ActFailure | null>(null);
  const [open, setOpen] = useState<OpenPicture | null>(null);
  // Every download on its way: each runs to its own end, and all of them end with the page and with the lock.
  const [saving] = useState(() => new Set<AbortController>());
  const endSaves = useCallback(() => {
    for (const stop of saving) stop.abort();
    saving.clear();
  }, [saving]);
  const viewing = useRef<{ stop: AbortController; url: string | null } | null>(null);
  const close = useCallback(() => {
    const v = viewing.current;
    viewing.current = null;
    v?.stop.abort();
    if (v?.url) URL.revokeObjectURL(v.url);
    setOpen(null);
  }, []);
  useEffect(() => () => {
    endSaves();
    viewing.current?.stop.abort();
    if (viewing.current?.url) URL.revokeObjectURL(viewing.current.url);
  }, [endSaves]);
  useWipeOn(() => { endSaves(); close(); });

  const acts = useMemo((): FileActs => ({
    save: (file) => {
      const stop = new AbortController();
      saving.add(stop);
      setError(null);
      saveBotFile(botKey, file, stop.signal)
        .catch((cause: unknown) => { if (!stop.signal.aborted) setError({ what: 'save', cause: cause ?? {} }); })
        .finally(() => saving.delete(stop));
    },
    view: (file) => {
      close();
      setError(null);
      if (file.picture !== undefined) { setOpen({ file, url: file.picture }); return; }
      const mine = { stop: new AbortController(), url: null as string | null };
      viewing.current = mine;
      setOpen({ file, url: null });
      const fail = (cause: unknown) => {
        if (mine.stop.signal.aborted) return;
        close();
        setError({ what: 'view', cause: cause ?? {} });
      };
      readFilePreview(botKey, file.id, mine.stop.signal).then((blob) => {
        if (mine.stop.signal.aborted) return;
        if (!blob) { fail(null); return; }
        mine.url = URL.createObjectURL(blob);
        setOpen({ file, url: mine.url });
      }, fail);
    },
  }), [botKey, close, saving]);
  const dismiss = useCallback(() => setError(null), []);
  return { acts, error, dismiss, open, close };
}

// Only a picture from the selected list can open by address. Files links, websites and
// downloads still require their own presses. Keep the preview bytes in useFileActs.
export function useFileWindow(botKey: string, source: 'made' | 'sent', rows: readonly BotFile[], computers: readonly Computer[], own: Computer | undefined): FileActsState {
  const state = useFileActs(botKey);
  const [win, show, hide] = useDrawerParam('win');
  const prefix = `bot-picture-${source}:`;
  const file = win?.startsWith(prefix) ? rows.find((row) => row.id === win.slice(prefix.length)) : undefined;
  const selected = file && wayOf(file, computers, own)?.k === 'view' ? file : undefined;
  const { acts, close } = state;
  const opened = useRef<string | null>(null);
  useEffect(() => () => { opened.current = null; }, []);
  useEffect(() => {
    if (!selected) {
      if (opened.current !== null) close();
      opened.current = null;
      return;
    }
    if (opened.current === selected.id) {
      if (state.error?.what === 'view' && !state.open) hide();
      return;
    }
    opened.current = selected.id;
    acts.view(selected);
  }, [acts, close, selected, state.error, state.open, hide]);
  const buttons = useMemo<FileActs>(() => ({ save: acts.save, view: (row) => show(prefix + row.id) }), [acts, prefix, show]);
  return { ...state, acts: buttons, close: () => { close(); hide(); } };
}

/** The notice of a press that did not work. */
export function FileFailure({ error, dismiss }: Pick<FileActsState, 'error' | 'dismiss'>) {
  const t = useStrings(botStrings);
  const f = useStrings(strings);
  if (error === null) return null;
  return <OutcomeBanner kind="failed" title={error.what === 'save' ? t('files.downloadFailed') : f('openFailed')} error={error.cause} attempt={error} onDismiss={dismiss} />;
}

/** The picture a press opened, large. */
export function OpenedPicture({ open, close }: Pick<FileActsState, 'open' | 'close'>) {
  if (open === null) return null;
  return <PictureDialog isOpen onClose={close} name={fileTitle(open.file)} url={open.url} />;
}

/** The one way a press opens it here. The terminal shows no picture and saves no file: only Files and an address open there. */
export function wayOf(file: BotFile, computers: readonly Computer[], own: Computer | undefined): OpenWay | null {
  const way = openWay(file, reachOf(file.computerId, computers), hostOf(file.computerId, computers), own?.state === 'running');
  return way !== null && (way.k === 'view' || way.k === 'copy') && hostEnv().browserPage !== true ? null : way;
}

/** Why it cannot be opened, in a few words; null while it can. That the Bot's own computer does not run is said once, over the list. */
export function useWhyNot(file: BotFile, computers: readonly Computer[], own: Computer | undefined): string | null {
  const t = useStrings(strings);
  const bot = useStrings(botStrings);
  const reach = reachOf(file.computerId, computers);
  const host = hostOf(file.computerId, computers);
  if (openWay(file, reach, host, own?.state === 'running') !== null) return null;
  if (file.lost) return file.lost === 'gone' ? t('gone') : bot(`files.state.${file.lost}`);
  // The Bot's copy lies on its own computer, whatever its task ran on.
  if (file.copy && file.path === undefined) return null;
  if (reach === 'away' || (reach === 'here' && host === null)) return t('away');
  if (isOff(reach) && file.computerId !== own?.id) return t(reach, { computer: computers.find((c) => c.id === file.computerId)?.name ?? '' });
  return null;
}

interface Props {
  file: BotFile;
  computers: readonly Computer[];
  /** The Bot's own computer. */
  own: Computer | undefined;
  acts: FileActs;
}

/** The name, as the way to open it. `marked`: with why it cannot be opened beside it, where no row says that. */
export function FileName({ file, computers, own, acts, marked = false }: Props & { marked?: boolean }) {
  const t = useStrings(strings);
  const title = fileTitle(file);
  const why = useWhyNot(file, computers, own);
  const open = wayOf(file, computers, own);
  const name = t('openOne', { name: title });
  const word = open === null ? <bdi>{title}</bdi>
    : open.k === 'files' ? <Link variant="plain" href={open.href} aria-label={name}>{title}</Link>
    : open.k === 'web' ? <Link variant="plain" href={open.url} iconEnd="external">{title}</Link>
    : open.k === 'view' ? <TextButton literal aria-label={name} onPress={() => acts.view(file)}>{title}</TextButton>
    : <TextButton literal aria-label={t('saveOne', { name: title })} onPress={() => acts.save(file)}>{title}</TextButton>;
  return marked && why ? <>{word}{' '}<StatusPill dot>{why}</StatusPill></> : word;
}

export function FileRow({ file, botKey, computers, own, acts }: Props & { botKey: string }) {
  const t = useStrings(strings);
  const why = useWhyNot(file, computers, own);
  const computer = computers.find((c) => c.id === file.computerId);
  const task = taskName(file);
  const { url, watch } = useFilePicture<HTMLSpanElement>(botKey, file, own?.state === 'running');
  return (
    <StateRow
      icon={KIND_ICON[file.kind]}
      picture={url}
      name={<span ref={watch}><FileName file={file} computers={computers} own={own} acts={acts} /></span>}
      {...(why ? { state: why } : {})}
      still={why !== null}
      facts={[
        file.kind === 'site' || file.kind === 'app' ? t(`kind.${file.kind}`) : null,
        file.task && task ? <Link variant="plain" href={taskHref(botKey, file.task.id)}>{task}</Link> : null,
        <When key="at" at={file.at} />,
        computer ? <ComputerLink name={computer.name} id={computer.id} plain />
          // The copy is here; the task that made it ran where this account cannot look.
          : why === null && reachOf(file.computerId, computers) === 'away' ? t('away') : null,
      ]}
    />
  );
}
