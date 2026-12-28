// The one sentence over a folder Files chose for a pane in place of the one it looked for (homeFolder.ts): which it looked for,
// why it isn't that one, and which this is. And the one over a pane that is still looking.
import { Band, TextButton, useStrings } from '@kit';
import type { Why, WhyKind } from './chosen';
import type { FilesComputer } from './data';
import { useNamedHome } from './homeFolder';
import strings from './HomeNote.strings.en.json';
import { displayName } from './logic';
import filesStrings from './strings.en.json';

const WORDS = { gone: 'gone', refused: 'refused', lastGone: 'last.gone', lastRefused: 'last.refused', silent: 'silent' } as const satisfies Record<WhyKind, keyof typeof strings>;

/** `onOpen`: opens another folder in this pane, as a press of the person's. */
export function HomeNote({ computer, folder, why, onOpen }: { computer: FilesComputer; folder: string; why: Why; onOpen: (path: string) => void }) {
  const t = useStrings(strings);
  // Only a computer that had not answered is asked here: the note then says what it named since.
  const named = useNamedHome(computer, why.kind === 'silent');
  const since = why.kind === 'silent' ? named : null;
  if (since === folder) return null;
  if (since !== null) return (
    <Band tone="neutral" size="table" actions={<TextButton onPress={() => onOpen(since)}>{t('open')}</TextButton>}>
      {t('said', { computer: computer.name, home: displayName(since) })}
    </Band>
  );
  const sought = displayName(why.folder ?? '');
  return (
    <Band tone="warn" size="table" /* noDetails: the folder shown was read; the sentence names what kept the other one out */>
      {t(WORDS[why.kind], { computer: computer.name, home: sought, last: sought, folder: folder === '/' ? t('top') : displayName(folder) })}
    </Band>
  );
}

/** Over the waiting table of a pane that is long in opening: which folder it waits for, and the way to another one. */
export function OpeningNote({ folder, onTop }: { folder: string; onTop: () => void }) {
  const t = useStrings(strings);
  const tt = useStrings(filesStrings);
  return (
    <Band tone="neutral" size="table" actions={folder === '/' ? undefined : <TextButton onPress={onTop}>{tt('action.top')}</TextButton>}>
      {t('waits', { folder: folder === '/' ? t('top') : displayName(folder) })}
    </Band>
  );
}
