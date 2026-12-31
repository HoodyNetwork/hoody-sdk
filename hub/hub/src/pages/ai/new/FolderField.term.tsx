// The folder choice in the terminal: a list, or a path typed or browsed (PathField). The web's is FolderField.tsx, with the Hub's
// folder chooser, which the terminal cannot draw.
import { Band, PathField, Select, StatusLine, TextButton, useStrings, type Option } from '@kit';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { NO_PATH_READS, usePathReads } from '../parts/mentionFiles';
import type { FolderFieldProps } from './FolderField';
import { folderChoices, folderOk, typedFolder } from './logic';
import strings from './NewChat.strings.en.json';
import s from './NewChat.module.css';

// Not a folder: every folder offered is an absolute path.
const ANOTHER = 'another';

/** The folder choice: the home folder, the folders chats ran in, or another folder, typed or browsed (PathField):
 *  relative to the agent's home folder, or an absolute path, each listed as it is typed with the "@" picker's reads and fence
 *  (an absolute one from the computer's top folder). Browse shows the whole computer from "/" (opening on the home folder when
 *  the agent reports it) and writes the folder chosen as its absolute path: the value is always an absolute folder
 *  (typedFolder), wherever it is. Only a computer that cannot be read (none, or stopped) leaves a plain typed path, and the
 *  field says so. Also New TODO's (AI > TODOs) and the folder rules' (AI > Settings > Rules). */
export function FolderField({ computer, folders, value, onChange, description, noHome = false, errorMessage, isDisabled, commitTyped = false, bare = false }: FolderFieldProps) {
  const t = useStrings(strings);
  // Where a path is needed, the home folder is offered by its own path, and only when the agent reports it (an unknown home is
  // never ''); it is listed once, ahead of the folders chats ran in.
  const home = noHome ? folders.home : null;
  const known = folderChoices(folders.folders).filter((f) => f !== home);
  // The typed path's root: the home folder the agent reports (unknown: only an absolute path names a folder).
  const root = folders.home;
  const reads = usePathReads(folders.target && root ? { target: folders.target, folder: root } : null) ?? NO_PATH_READS;
  // The whole computer's reads (Browse, and a typed absolute path): the same reads and fence, from the computer's top folder,
  // whether or not the home folder is known (Browse opens on it when it is, else on "/").
  const whole = usePathReads(folders.target ? { target: folders.target, folder: '/' } : null);
  const [typing, setTyping] = useState(() => value === null || (value !== '' && value !== home && !known.includes(value)));
  // A folder already chosen shows as its absolute path (as typed): it keeps naming that folder whatever the root does.
  const [typed, setTyped] = useState(typing ? (value ?? '') : '');
  // What was last chosen, so a blur after a pick (or an unchanged Enter) sends nothing again.
  const sent = useRef<string | null | undefined>(undefined);
  const latest = useRef({ typed, root, onChange });
  useLayoutEffect(() => { latest.current = { typed, root, onChange }; });
  const send = useCallback((path: string | null) => {
    sent.current = path;
    onChange(path);
  }, [onChange]);
  // commitTyped: the text the last choice was made from. A root change re-reads only that text: an edit not yet committed is
  // chosen on its own Enter or blur, against the root then.
  const said = useRef(typed);
  // commitTyped: the deferred Enter/blur commit not yet run. A pick from the Select drops it; leaving the field (the place
  // switched to Realm, the field unmounted) runs it at once, so a path typed and left is never lost.
  const pending = useRef<{ timer: ReturnType<typeof setTimeout>; run: () => void } | null>(null);
  const dropPending = () => {
    if (pending.current) clearTimeout(pending.current.timer);
    pending.current = null;
  };
  // The same text names another folder once the root changes (the home folder arrives, or another computer's): the choice
  // follows what the field shows.
  const rootSeen = useRef(root);
  useEffect(() => {
    if (rootSeen.current === root) return;
    rootSeen.current = root;
    if (typing && (!commitTyped || typed === said.current)) send(typedFolder(typed, root));
  }, [root, typing, typed, send, commitTyped]);
  // commitTyped: the text typed so far is chosen on Enter or blur (the field's onCommit), once per change (a blur after a pick
  // sends nothing again). Run after the list has had the event: an Enter or a blur that picked a row has chosen it already,
  // so the text is that pick.
  const commit = () => {
    const run = () => {
      pending.current = null;
      const { typed: text, root: at, onChange: tell } = latest.current;
      said.current = text;
      const path = typedFolder(text, at);
      if (sent.current === path) return;
      sent.current = path;
      tell(path);
    };
    if (pending.current) clearTimeout(pending.current.timer);
    pending.current = { timer: setTimeout(run, 0), run };
  };
  // Leaving the typed path (the folder field unmounted: the place switched to Realm) runs a commit still waiting, at once.
  useEffect(() => {
    if (!commitTyped || !typing) return;
    return () => {
      const left = pending.current;
      if (!left) return;
      clearTimeout(left.timer);
      left.run();
    };
  }, [commitTyped, typing]);
  const options: Option[] = [
    ...(noHome ? (home ? [{ value: home, label: t('folder.homeAt', { path: home }) }] : []) : [{ value: '', label: t('folder.home') }]),
    ...known.map((f) => ({ value: f, label: f })),
    // A chosen folder the read no longer lists (the computer stopped, a read failed) is still shown as what would be used.
    ...(!typing && value && value !== home && !known.includes(value) && folderOk(value) ? [{ value, label: value }] : []),
    { value: ANOTHER, label: t('folder.another') },
  ];
  const bad = typing && typed !== '' && typedFolder(typed, root) === null;
  return (
    <div className={s.folder}>
      <Select
        {...(bare ? { 'aria-label': t('folder.legend') } : { label: t('folder.legend') })}
        options={options}
        value={typing ? ANOTHER : value === null || (noHome && value === '') ? undefined : value}
        onChange={(v) => {
          dropPending();
          if (v === ANOTHER) {
            setTyping(true);
            said.current = typed;
            send(typedFolder(typed, root));
            return;
          }
          setTyping(false);
          send(v);
        }}
        {...(description ? { description } : {})}
        {...(!typing && errorMessage ? { errorMessage } : {})}
        {...(isDisabled ? { isDisabled } : {})}
      />
      {typing && (
        <PathField
          label={t('folder.path')}
          mode="folder"
          rootLabel={root}
          read={reads}
          {...(whole ? { browseComputer: whole } : {})}
          computerName={computer}
          value={typed}
          {...(commitTyped ? { onCommit: commit } : {})}
          description={root ? t('folder.pathHelpHome', { home: root }) : whole ? t('folder.pathHelp', { computer }) : t('folder.pathHelpOff', { computer })}
          {...(bad ? { errorMessage: root ? t('folder.pathBadHome', { home: root }) : t('folder.pathBad') } : errorMessage ? { errorMessage } : {})}
          {...(isDisabled ? { isDisabled } : {})}
          onChange={(v, how) => {
            // Browse's "Use this folder" at the root is the home folder: written as its own path, so the box shows what is chosen
            // (an emptied box chooses nothing).
            const text = v === '' && how === 'browsed' && root ? root : v;
            setTyped(text);
            if (!commitTyped || how !== 'typed') {
              dropPending();
              said.current = text;
              send(typedFolder(text, root));
            }
          }}
        />
      )}
      <StatusLine>{folders.state === 'loading' ? t('folder.loading') : null}</StatusLine>
      {folders.state === 'failed' && (
        <Band tone="warn" size="table" /* noDetails: a list the person can read again or skip by typing a path */ {...(folders.retry ? { actions: <TextButton onPress={folders.retry}>{t('folder.retry')}</TextButton> } : {})}>
          {t('folder.failed')}
        </Band>
      )}
    </div>
  );
}
