// One note beside the table (or over it on a phone): its title and computer, then the note itself in a frame. Open in a new tab,
// Download and Open computer are the same actions the row menu has; a note the frame cannot address (no https address for the
// computer's Notes) says so and keeps the new-tab fallback. A note the list does not hold (`unlisted`: a copied link to an
// older note) is addressed by its id alone: it reads "Note" until Notes shows its own title in the frame.
// The frame may read this device's clipboard only when the platform says the note's computer's project (`projectId`,
// the one `base` is built on) is the signed-in account's own (core useOwnProject); until that read answers no frame is drawn.
import { useOwnProject } from '@core';
import { Button, Icon, DetailHeader, EmptyState, StateBody, formatRelative, useStrings, type MenuEntry } from '@kit';
import { noteUrl } from '../logic';
import strings from '../strings.en.json';
import type { Computer, Loaded, Row } from '../types';
import { GroupNote } from './GroupNote';
import { NoteFrame } from './NoteFrame';

/** Detail pane for a single note, showing its embedded frame or an unframed empty state when unavailable. */
export function NoteDetail({ row, base, projectId, onOpenTab, menu, unlisted = false, focusFrame = false, onRefresh, onComputers = null }: { row: Row; base: string | null; projectId: string; onOpenTab: () => void; menu: readonly MenuEntry[]; unlisted?: boolean; focusFrame?: boolean; onRefresh?: () => void; onComputers?: (() => void) | null }) {
  const t = useStrings(strings);
  const embed = noteUrl(base, row.userId, row.note.id, true);
  const tab = noteUrl(base, row.userId, row.note.id);
  const own = useOwnProject(projectId);
  // An unlisted note has no title here, except the one made just now (the title it was created with).
  const title = unlisted ? row.title || t('note.title') : row.title || '—';
  return (
    <>
      <DetailHeader
        title={title}
        meta={
          <>
            <Icon name="computer" size="sm" />
            {row.computer}
            {row.section ? ` · ${row.section}` : ''}
            {row.at !== null ? ` · ${t('note.changed', { when: formatRelative(row.at) })}` : ''}
          </>
        }
        actions={
          <Button size="sm" icon="external" onPress={onOpenTab} isDisabled={!base} disabledReason={t('action.noAddress')}>
            {t('action.openNoteTab')}
          </Button>
        }
        menu={menu}
      />
      {embed && tab ? (
        <NoteFrame src={embed} title={title} tabUrl={tab} focus={focusFrame} own={own} />
      ) : (
        // Unframed inside the detail pane: short title without a period, sentence in body.
        <StateBody
          state={{
            kind: 'notHere',
            icon: 'notes',
            title: t(base ? 'note.cantShowTitle' : 'note.noAddressTitle'),
            body: t(base ? 'note.cantShow' : 'note.noAddressBody'),
            // New note, in the page's header, is the decisive one.
            quiet: true,
            action: !base && onRefresh ? { id: 'note-refresh', label: t('action.refresh'), icon: 'reload', onPress: onRefresh } : undefined,
            second: !base && onComputers ? { id: 'note-computers', label: t('action.openComputers'), onPress: onComputers } : undefined,
          }}
        />
      )}
    </>
  );
}

/** Detail pane when a selected note id has no listed row (loading, computer missing/stopped, or gone). */
export function NoteMissing({
  list,
  computer,
  load,
  onRetryList,
  onRetry,
  onComputers = null,
  gone = false,
  onBack,
}: {
  list: { pending: boolean; failed: boolean; error: unknown };
  computer: Computer | undefined;
  load: Loaded | undefined;
  onRetryList: () => void;
  onRetry: () => void;
  /** Opens Computers, where the card says to look (null: no Computers page here). */
  onComputers?: (() => void) | null;
  /** Notes said "not found" for this very note (data.ts useNoteGone). */
  gone?: boolean;
  /** Closes the detail: back to the list. */
  onBack: () => void;
}) {
  const t = useStrings(strings);
  const body = (() => {
    if (list.failed) return <StateBody state={{ kind: 'failed', error: list.error, onRetry: onRetryList }} />;
    if (list.pending) return <StateBody state={{ kind: 'notHere', icon: 'notes', title: t('note.reading') }} />;
    if (!computer) {
      return (
        <StateBody
          state={{
            kind: 'notHere',
            icon: 'kit-notes',
            title: t('note.noComputerTitle'),
            body: t('note.noComputerBody'),
            quiet: true,
            action: { id: 'note-refresh', label: t('action.refresh'), icon: 'reload', onPress: onRetryList },
            second: onComputers ? { id: 'note-computers', label: t('action.openComputers'), onPress: onComputers } : undefined,
          }}
        />
      );
    }
    if (computer.state !== 'running' || !load || load.state !== 'ok') {
      return <EmptyState size="sm" place="center" icon="kit-notes" title={computer.name} action={<GroupNote computer={computer} load={load} count={0} onRetry={onRetry} onNew={null} />} />;
    }
    const back = { id: 'note-back', label: t('note.back'), icon: 'arrow-left', dismiss: true, onPress: onBack } as const;
    if (gone) return <StateBody state={{ kind: 'notHere', icon: 'notes', title: t('note.goneTitle'), body: t('note.goneBody'), quiet: true, action: back }} />;
    return <StateBody state={{ kind: 'notHere', icon: 'notes', title: t('note.gone'), quiet: true, action: back }} />;
  })();
  return (
    <>
      <DetailHeader title={computer ? computer.name : t('note.missingTitle')} />
      {body}
    </>
  );
}
