// One note beside the table (or over it on a phone): its title and computer, then the note itself in a frame. Open in a new tab,
// Download and Open computer are the same actions the row menu has; a note the frame cannot address (no https address for the
// computer's Notes) says so and keeps the new-tab fallback. A note the list does not hold (`unlisted`: a copied link to an
// older note) is addressed by its id alone: it reads "Note" until Notes shows its own title in the frame.
// The frame may read this device's clipboard only when the platform says the note's computer's project (`projectId`,
// the one `base` is built on) is the signed-in account's own (core useOwnProject); until that read answers no frame is drawn.
import { hostEnv, useOwnProject } from '@core';
import { Button, Drawer, IconButton, SignText, DetailHeader, EmptyState, Skeleton, StateBody, formatRelative, useContainerNarrow, useStrings, useWindow, type MenuEntry } from '@kit';
import { useCallback, useState, type ReactNode } from 'react';
import type { Api } from '../api';
import { viewLabel } from '../aware';
import { noteUrl } from '../logic';
import strings from '../strings.en.json';
import type { Computer, Loaded, Row } from '../types';
import { GroupNote } from './GroupNote';
import { NoteAsk } from './NoteAsk';
import { NoteFrame } from './NoteFrame';
import { headOutside, type NoteDoor, type NoteHead } from './noteHead';
import { NoteAbout, useHands } from './NoteHands';
import { NoteSide } from './NoteSide';
import s from './desk.module.css';

/** Detail pane for a single note, showing its embedded frame or an unframed empty state when unavailable. */
export function NoteDetail({ row, computer, nb, api, onOpenNote, base, projectId, onOpenTab, menu, unlisted = false, focusFrame = false, onRefresh, onComputers = null, onAll, add, agent, agentOpen = false, role, views, older, elsewhere = false }: { /** Whether this Notes is from before the shared head (Loaded `writers`); undefined while it has not said. */ older?: boolean | undefined; /** The note is in another notebook than the computer has now: nothing is asked or told about it with that one. */ elsewhere?: boolean; /** The person's role in the notebook. */ role?: string | undefined; /** This Notes tells what is open in it; undefined while it has not answered. */ views?: boolean | undefined; /** New note, only while the menu's head has no place for it. */ add?: ReactNode; row: Row; computer: Computer; nb: string | undefined; api: Api; onOpenNote: (nodeId: string) => void; base: string | null; projectId: string; onOpenTab: () => void; menu: readonly MenuEntry[]; unlisted?: boolean; focusFrame?: boolean; onRefresh?: () => void; onComputers?: (() => void) | null; /** The way to all notes, where the menu's panel does not list them. */ onAll?: () => void; /** The page's own line for agents, at the end of Details. */ agent?: ReactNode; /** Its window was opened from the menu. */ agentOpen?: boolean }) {
  const t = useStrings(strings);
  const narrow = useContainerNarrow(600);
  // Between a phone and this width the whole row of buttons left the title one letter: the rarer ones go into the menu first.
  const tight = useContainerNarrow(860);
  const web = hostEnv().browserPage;
  // The label belongs to the frame: changing it later would load the editor again.
  const [label] = useState(() => (web && views !== false ? viewLabel(crypto.getRandomValues(new Uint8Array(8))) : null));
  const plain = noteUrl(base, row.userId, row.note.id, true, label);
  const embed = plain && web ? headOutside(plain) : plain;
  const tab = noteUrl(base, row.userId, row.note.id);
  const own = useOwnProject(projectId);
  // An unlisted note has no title here, except the one made just now (the title it was created with).
  const title = unlisted ? row.title || t('note.title') : row.title || '—';
  const [told, setTold] = useState<{ head: NoteHead | null; open: (door: NoteDoor) => void } | null>(null);
  const onHead = useCallback((head: NoteHead | null, open: (door: NoteDoor) => void) => setTold({ head, open }), []);
  const [bare, setBare] = useState(false);
  const [silent, setSilent] = useState(false);
  const frame = embed && tab ? <NoteFrame src={embed} title={title} tabUrl={tab} focus={focusFrame} own={own} nodeId={row.note.id} onHead={onHead} onBare={setBare} onSilent={setSilent} onMoved={onOpenNote} /> : null;
  // One head, never two. A Notes that shares its head leaves its own bar out: the Hub's line stands above the note with the title from
  // the Hub's own list. An older one keeps its bar, with the title and its gear in it: then the Hub's controls stand IN that bar and
  // take no height. `older` is right from the first moment (what this Notes says it can do). Where that is not known, the frame's silence
  // after it has loaded decides; a head that comes after all wins over both.
  const ownBar = web && !!frame && !told?.head && !bare && (older ?? silent);
  const hands = useHands(api, computer, nb, row.note.id);
  const [sideOpen, setSideOpen] = useWindow('note-side');
  const content = frame ?? (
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
  );
  const openTab = (
    <Button size="sm" chip={false} icon="external" nameTooltip aria-label={t('action.openNoteTab')} onPress={onOpenTab} isDisabled={!base} disabledReason={t('action.noAddress')}>
      {t('action.openNoteTab')}
    </Button>
  );
  if (!web) {
    return (
      <>
        <DetailHeader
          ruled
          title={title}
          meta={
            <SignText sign={{ icon: 'computer' }} cut={narrow}>
              {row.computer}
              {row.section ? ` · ${row.section}` : ''}
              {row.at !== null ? ` · ${t('note.changed', { when: formatRelative(row.at) })}` : ''}
            </SignText>
          }
          actions={openTab}
          menu={menu}
        />
        {content}
      </>
    );
  }
  // What Notes itself opens for this note: the daily ones stand in the line, the rare ones lead the menu.
  const doors = told?.head?.doors ?? [];
  const can = (door: NoteDoor) => doors.includes(door);
  const press = (door: NoteDoor) => () => told?.open(door);
  const rare: MenuEntry[] = [
    ...(narrow ? [{ id: 'details', label: t('side.details'), icon: 'info' as const, onAction: () => setSideOpen(true) }] : []),
    ...(tight ? [{ id: 'tab', label: t('action.openNoteTab'), icon: 'external' as const, isDisabled: !base, disabledReason: t('action.noAddress'), onAction: onOpenTab }] : []),
    ...(narrow && can('comments') ? [{ id: 'comments', label: t('door.comments'), icon: 'message' as const, onAction: press('comments') }] : []),
    ...(tight && can('versions') ? [{ id: 'versions', label: t('door.versions'), icon: 'history' as const, onAction: press('versions') }] : []),
    ...(tight && can('share') ? [{ id: 'share', label: t('door.share'), icon: 'share' as const, onAction: press('share') }] : []),
    ...(can('export') ? [{ id: 'export', label: t('door.export'), icon: 'download' as const, onAction: press('export') }] : []),
    ...(can('settings') ? [{ id: 'settings', label: t('door.settings'), icon: 'settings' as const, onAction: press('settings') }] : []),
  ];
  return (
    <div className={s.note} data-own-bar={ownBar ? '' : undefined}>
      <DetailHeader
        title={title}
        titleUnseen={ownBar}
        status={<NoteAbout row={row} computer={computer} hands={hands} onHands={() => setSideOpen(true)} />}
        leading={can('back') ? <IconButton icon="arrow-left" label={t('door.back')} onPress={press('back')} /> : onAll && !narrow ? <IconButton icon="notes" label={t('list.all')} onPress={onAll} /> : undefined}
        tools={
          <>
            {!elsewhere && <NoteAsk row={row} computer={computer} nb={nb} api={api} narrow={narrow} label={views ? label : null} head={told?.head ?? null} {...(role ? { role } : {})} />}
            {!narrow && can('comments') && <Button size="sm" variant="ghost" icon="message" aria-label={t('door.comments')} nameTooltip onPress={press('comments')}>{told?.head?.comments ? String(told.head.comments) : t('door.comments')}</Button>}
            {!tight && can('versions') && <Button size="sm" variant="ghost" icon="history" onPress={press('versions')}>{t('door.versions')}</Button>}
            {!tight && can('share') && <Button size="sm" variant="ghost" icon="share" onPress={press('share')}>{t('door.share')}</Button>}
            {!tight && <IconButton icon="external" label={t('action.openNoteTab')} onPress={onOpenTab} isDisabled={!base} disabledReason={t('action.noAddress')} />}
            {!narrow && <IconButton icon="info" label={t('side.details')} onPress={() => setSideOpen(true)} />}
            {add}
          </>
        }
        menu={rare.length ? [...rare, '-', ...menu] : menu}
        menuAbout={{ sign: 'book', name: title, ...(row.at !== null ? { fact: t('note.changed', { when: formatRelative(row.at) }) } : {}) }}
      />
      <div className={s.sheet}>{content}</div>
      <Drawer resizeKey="note-side" isOpen={sideOpen} onOpenChange={setSideOpen} title={title} size="sm">
        <NoteSide row={row} computer={computer} nb={nb} api={api} hands={hands} onOpenNote={(id) => { setSideOpen(false); onOpenNote(id); }} />
        {agent}
      </Drawer>
      {/* Opened from the menu it stands alone: never two windows on each other. Its own line is not wanted here. */}
      {agentOpen && !sideOpen ? <div hidden>{agent}</div> : null}
    </div>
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
    if (hostEnv().browserPage && computer.state === 'running' && (!load || load.state === 'loading')) return <div className={s.wait}><Skeleton variant="text" rows={7} /></div>;
    if (computer.state !== 'running' || !load || load.state !== 'ok') {
      return <EmptyState size="sm" place="center" icon="kit-notes" title={computer.name} action={<GroupNote computer={computer} load={load} count={0} onRetry={onRetry} onNew={null} />} />;
    }
    const back = { id: 'note-back', label: t('note.back'), icon: 'arrow-left', dismiss: true, onPress: onBack } as const;
    if (gone) return <StateBody state={{ kind: 'notHere', icon: 'notes', title: t('note.goneTitle'), body: t('note.goneBody'), quiet: true, action: back }} />;
    return <StateBody state={{ kind: 'notHere', icon: 'notes', title: t('note.gone'), quiet: true, action: back }} />;
  })();
  return (
    <>
      <DetailHeader title={computer ? computer.name : list.pending ? t('note.title') : t('note.missingTitle')} />
      {body}
    </>
  );
}
