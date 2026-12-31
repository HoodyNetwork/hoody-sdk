// The folder choice of New chat's Options, "Work in a folder", New TODO and the folder rules: the Hub's one folder chooser
// (kit/pick/FolderPick) over the whole computer, with the home folder and the folders chats ran in at its side. It reads with the "@"
// picker's reads and fence. A computer that cannot be read (none, or stopped) leaves a path to type. The terminal's is FolderField.term.tsx.
import { Band, StatusLine, TextButton, useStrings } from '@kit';
import { FolderPick, PickField } from '@kit/pick';
import { usePathReads } from '../parts/mentionFiles';
import type { FoldersRead } from './data';
import { folderChoices, folderName, typedFolder } from './logic';
import strings from './NewChat.strings.en.json';
import s from './NewChat.module.css';

export interface FolderFieldProps {
  computer: string;
  folders: FoldersRead;
  /** '' = the home folder; null = nothing valid is chosen. */
  value: string | null;
  /** Called with '' (home) or a valid absolute path; null: what was typed names no folder. */
  onChange: (path: string | null) => void;
  description?: string;
  /** No '' home choice (a folder's page and a TODO need a path): the home folder is chosen by its path. */
  noHome?: boolean;
  /** The page's refusal of the choice (a required folder still empty). */
  errorMessage?: string;
  isDisabled?: boolean;
  /** Only the terminal's field needs it: there a typed path is chosen on Enter or on leaving. The chooser always waits for its button. */
  commitTyped?: boolean;
  /** The host shows the field's name itself (a setting row): the name is only spoken. */
  bare?: boolean;
}

/** The chooser's own form of a full path: under "/", ending in "/". */
const dirOf = (path: string) => path.replace(/^\/+|\/+$/gu, '') + '/';

export function FolderField({ computer, folders, value, onChange, description, noHome = false, errorMessage, isDisabled, bare = false }: FolderFieldProps) {
  const t = useStrings(strings);
  const { home } = folders;
  const listed = usePathReads(folders.target ? { target: folders.target, folder: '/' } : null);
  // A folder behind a link is never listed here, but the agent may well work in it: its path can be used like one that could not be read.
  const reads = listed?.outside ? { ...listed, outside: false, failed: true } : listed;
  const past = folderChoices(folders.folders).filter((f) => f !== home);
  // The home folder is shown by its path once the agent has said it.
  const shown = value || (noHome ? null : home);
  const help = description ?? (reads ? undefined : t('folder.pathHelpOff', { computer }));
  return (
    <div className={s.folder}>
      <PickField label={t('folder.legend')} labelHidden={bare} description={help} errorMessage={errorMessage}>
        {(field) => (
          <FolderPick
            {...field}
            absolute
            // A folder the agent is to make: its path may be used before it is there.
            allowMissing
            value={shown ?? undefined}
            onChange={(path) => onChange(!noHome && path === home ? '' : typedFolder(path, home))}
            reads={reads}
            computerName={computer}
            {...(home && home !== '/' ? { home: dirOf(home) } : {})}
            {...(past.length ? { places: past.map((f) => ({ id: f, label: folderName(f), dir: f === '/' ? '' : dirOf(f) })) } : {})}
            {...(noHome ? {} : { placeholder: t('folder.home') })}
            {...(isDisabled ? { isDisabled } : {})}
          />
        )}
      </PickField>
      <StatusLine>{folders.state === 'loading' ? t('folder.loading') : null}</StatusLine>
      {folders.state === 'failed' && (
        <Band tone="warn" size="table" /* noDetails: a list the person can read again or skip by typing a path */ {...(folders.retry ? { actions: <TextButton onPress={folders.retry}>{t('folder.retry')}</TextButton> } : {})}>
          {t('folder.failed')}
        </Band>
      )}
    </div>
  );
}
