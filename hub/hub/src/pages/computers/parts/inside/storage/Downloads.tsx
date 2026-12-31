// Folders to take along: each comes as one .zip straight from the computer's files program. The browser shows the progress,
// the Hub never holds the archive. A folder is said to be too big only when its count says so.
import { Band, Button, IconButton, LinkButton, PixelSign, StartBehind, formatDateTime, useStrings } from '@kit';
import { Area } from '@kit/look';
import { useState } from 'react';
import { FolderPick } from '../../../../../kit/pick/FolderPick';
import { chooserAbs, useFileChooserHost } from '../../../../files/links';
import { withoutKit } from '../../../logic';
import { useFolderCount } from '../../../snapshots/files';
import zipStrings from '../../../snapshots/strings.en.json';
import { MAX_FOLDERS, START_FOLDERS, zipPath, zipUrl } from '../../../snapshots/zip';
import type { Computer } from '../../../types';
import { programUrl } from '../../../urls';
import strings from './strings.en.json';
import s from './storage.module.css';

/** The closed chooser says "Loading" for a folder it has not been asked for yet (told to its maker); until then, its own name. */
const CLOSED = (loadingText: string) => ({ loadingText });

export function Downloads({ c }: { c: Computer }) {
  const t = useStrings(strings);
  const tz = useStrings(zipStrings);
  const [folders, setFolders] = useState<readonly string[]>(START_FOLDERS);
  const [note, setNote] = useState<string | null>(null);
  const host = useFileChooserHost();
  const base = programUrl(c, 'files');
  const off = withoutKit(c) ? tz('zip.noKit') : c.status !== 'running' ? tz('zip.notRunning') : !base ? tz('zip.noAddress') : null;
  const full = folders.length >= MAX_FOLDERS;
  const add = (picked: string) => {
    const path = zipPath(chooserAbs(picked));
    if (!path) return setNote(t('zip.top'));
    setNote(full ? tz('zip.full', { max: MAX_FOLDERS }) : null);
    if (!full) setFolders((was) => (was.includes(path) ? was : [...was, path]));
  };
  return (
    <Area
      id="zip"
      {...(off ? {} : { className: s.tall ?? '' })}
      title={tz('zip.title')}
      note={off && !withoutKit(c) && c.status !== 'running' ? <StartBehind computer={c}>{off}</StartBehind> : off ?? t('zip.note')}
      action={off ? undefined : <FolderPick className={s.pick} label={tz('zip.add')} placeholder={tz('zip.add')} {...CLOSED(tz('zip.add'))} value={undefined} onChange={add} reads={host.reads} computer={c.id} computerName={c.name} />}
    >
      {note ? <Band size="table" onDismiss={() => setNote(null)}>{note}</Band> : null}
      <ul className={s.folders}>
        {folders.map((path) => <Folder key={path} c={c} path={path} base={off ? '' : base ?? ''} why={off} onRemove={() => { setNote(null); setFolders((was) => was.filter((x) => x !== path)); }} />)}
      </ul>
    </Area>
  );
}

function Folder({ c, path, base, why, onRemove }: { c: Computer; path: string; base: string; why: string | null; onRemove: () => void }) {
  const tz = useStrings(zipStrings);
  const { count } = useFolderCount(c, path, base !== '');
  const [at, setAt] = useState<string | null>(null);
  const said = at ? tz('zip.started', { when: formatDateTime(at) }) : count === 'over' ? tz('zip.over') : null;
  const name = tz(at ? 'zip.againName' : 'zip.goName', { path });
  return (
    <li className={s.folder}>
      <PixelSign name="folder" size={20} />
      <span className={s.path} dir="ltr">{path}</span>
      <span className={s.remove}><IconButton icon="x" size="sm" label={`${tz('zip.removeShort')}: ${path}`} onPress={onRemove} /></span>
      {base && count !== undefined
        ? <LinkButton size="sm" variant="secondary" href={zipUrl(base, path)} icon="download" onPress={() => setAt(new Date().toISOString())} aria-label={name}>{tz(at ? 'zip.again' : 'zip.go')}</LinkButton>
        : <Button size="sm" variant="secondary" icon="download" isDisabled disabledReason={why ?? tz('zip.checking')} aria-label={name}>{tz('zip.go')}</Button>}
      {said ? <span className={s.said}>{said}</span> : null}
    </li>
  );
}
