// The Files tab's second form ("By task"): the same files, under the task that made them, each as a tile with a larger picture.
// Newest task first. A way that leads to one task's files (`ftask`, as the rows' own filter) shows that task alone, with the way
// back to all of them.
import { AnatomySection, Link, PictureTile, PictureTiles, StatusPill, SubSection, TextButton, formatRelative, useSearchParam, useStrings, type SectionState } from '@kit';
import { useState, type ReactNode } from 'react';
import type { BotView, Computer } from '../data';
import { hostOf } from '../made.data';
import { KIND_ICON, canSave, newestFirst, placeWay, reachOf, type BotFile } from '../made.logic';
import { FileFailure, FileName, OpenedPicture, taskHref, taskName, useFileWindow, useWhyNot, wayOf, type FileActs } from './FileRow';
import { useFilePicture } from './filePicture';
import strings from './Files.strings.en.json';

/** Tasks shown at first, and with each press more. */
const FIRST = 6;
const READY: SectionState = { kind: 'ready' };

interface Props {
  bot: BotView;
  botKey: string;
  /** The list also holds what was made and not shared (FilesHere.whole). */
  whole: boolean;
  made: readonly BotFile[];
  computers: readonly Computer[];
  own: Computer | undefined;
  state: SectionState;
  notices?: ReactNode;
  description?: string | undefined;
  note?: string | undefined;
}

export function FilesByTask({ bot, botKey, whole, made, computers, own, state, notices, description, note }: Props) {
  const t = useStrings(strings);
  const { acts, error, dismiss, open, close } = useFileWindow(botKey, 'made', made, computers, own);
  const [many, setMany] = useState(FIRST);
  const [only, setOnly] = useSearchParam('ftask');
  const groups = new Map<string, BotFile[]>();
  for (const f of newestFirst(made)) {
    const id = f.task?.id ?? '';
    const has = groups.get(id);
    if (has) has.push(f); else groups.set(id, [f]);
  }
  const picked = only !== undefined && groups.has(only);
  const all = picked ? [...groups].filter(([id]) => id === only) : [...groups];
  return (
    <AnatomySection
      id="bot-files"
      title={t(whole ? 'made.title' : 'made.shared', { bot: bot.name })}
      state={state}
      notices={notices || error ? <>{notices}<FileFailure error={error} dismiss={dismiss} /></> : undefined}
      {...(description ? { description } : {})}
      {...(note ? { note } : {})}
      {...(picked ? { actions: { secondary: [{ id: 'all-tasks', label: t('tasks.all'), onPress: () => setOnly(undefined, { replace: true }) }] as const } } : {})}
    >
      {all.slice(0, many).map(([id, files]) => {
        const first = files[0]!;
        const where = computers.find((c) => c.id === first.computerId);
        const name = id === '' ? t('tasks.chat') : taskName(first) || t('tasks.unnamed');
        return (
          <SubSection
            key={id}
            title={name}
            state={READY}
            description={[formatRelative(first.at), where?.name].filter(Boolean).join(' · ')}
            {...(id ? { actions: { secondary: [{ id: `task-${id}`, label: t('task'), href: taskHref(botKey, id) }] as const } } : {})}
          >
            <PictureTiles label={name}>
              {files.map((f) => <Tile key={f.id} file={f} botKey={botKey} computers={computers} own={own} acts={acts} />)}
            </PictureTiles>
          </SubSection>
        );
      })}
      {all.length > many && <TextButton onPress={() => setMany(many + FIRST)}>{t('tasks.more', { count: all.length - many })}</TextButton>}
      <OpenedPicture open={open} close={close} />
    </AnatomySection>
  );
}

function Tile({ file, botKey, computers, own, acts }: { file: BotFile; botKey: string; computers: readonly Computer[]; own: Computer | undefined; acts: FileActs }) {
  const t = useStrings(strings);
  const why = useWhyNot(file, computers, own);
  const { url, watch } = useFilePicture<HTMLLIElement>(botKey, file, own?.state === 'running');
  const place = reachOf(file.computerId, computers) === 'here' ? placeWay(hostOf(file.computerId, computers), file) : null;
  return (
    <PictureTile ref={watch} icon={KIND_ICON[file.kind]} picture={url} name={<FileName file={file} computers={computers} own={own} acts={acts} />}>
      {place ? <Link variant="nav" href={place} aria-label={t('folderOne', { name: file.name })}>{t('folderShort')}</Link>
        : why ? <StatusPill dot>{why}</StatusPill>
        // Every copy that can be saved says so; the name of a picture opens it here.
        : wayOf(file, computers, own) !== null && canSave(file, own?.state === 'running') && <TextButton aria-label={t('saveOne', { name: file.name })} onPress={() => acts.save(file)}>{t('saveShort')}</TextButton>}
    </PictureTile>
  );
}
