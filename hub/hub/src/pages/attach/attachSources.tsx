// The composers' other file sources, one part for the AI chat and a Bot's chat: the host items of the add menu (after the kit's own
// Upload files…) and the dialogs they open. From a computer… reads files through the Files page's read (any computer of the shown
// realm); Notes… reads a note's Markdown text; From a URL… reads a web page through the chat's own computer (attachUrl.ts). All three
// hand Files to the composer's own add path, so its rules, chips, refusal notes and send path apply: there is no second attach flow,
// and attaching sends nothing. Mention a file… (only with `onInsert`) reads nothing: it writes a file's path into the draft. The
// dialogs are drawn by the page beside the conversation (`AttachDialogs`), never inside the composer's slot.
import { useEffect, useMemo, useRef } from 'react';
import { useStrings, type MenuAction } from '@kit';
import { attach as A } from '@ask/io';
import { useAttachComputers, type AttachPlace } from './attachComputers';
import { AttachComputerDialog, type AttachHost } from './AttachComputerDialog';
import { AttachNotesDialog } from './AttachNotesDialog';
import { AttachUrlDialog } from './AttachUrlDialog';
import { MentionDialog } from './MentionDialog';

/** The menu's words: the host page's own, under these names in its table (its limits are in them); the dialogs' are this folder's
 *  (Attach.strings.en.json). The last two are for a mention. */
export type AttachMenuWords = Readonly<Record<
  'conv.add.computer' | 'conv.add.computer.desc' | 'conv.add.notes' | 'conv.add.notes.desc' | 'conv.add.url' | 'conv.add.url.desc' | 'conv.add.url.noComputer', string>>
  & Readonly<Partial<Record<'conv.add.mention' | 'conv.add.mention.desc', string>>>;

export interface AttachSourcesInput {
  /** The menu's words, from the host page's own table. The same object on every draw. */
  words: AttachMenuWords;
  /** The chat this composer writes to: another chat closes an open dialog, and a read still out for the old one adds nothing. */
  chat: string;
  /** Why the chat takes no files now, in the composer's own words; '' when it does. Every source stays in the menu, disabled with it. */
  refused: string;
  /** Why no note can be added now although files can (no room for a text file); '' when one can. */
  notesRefused?: string;
  /** The chat's computer and folder while it is the computer shown (From a computer… opens there); null otherwise. */
  at: AttachPlace;
  /** How many more text files the next message takes. */
  textRoom: number;
  /** How many more images the next message takes; without it, the composer's own limit. */
  imageRoom?: number;
  /** Writes text at the end of the draft (Mention a file…). Without it the menu has no such item. */
  onInsert?: (text: string) => void;
  /** The composer's own add path; its promise answers the files it kept. */
  onAddFiles: (files: readonly File[]) => void | Promise<readonly File[]>;
  /** Draws a dialog beside the conversation (`AttachDialogs`), or takes it away (null). Stable, as a state setter is. */
  show: (dialog: AttachDialogsShown | null) => void;
}

/** The dialog an item of the add menu opened, as `AttachDialogs` draws it: null while none is open. */
export interface AttachDialogsShown {
  what: 'computer' | 'notes' | 'mention' | 'url';
  chat: string;
  at: AttachPlace;
  room: number;
  /** From a computer…: how many more files (images and text files together) the message takes. */
  fileRoom: number;
  /** Hands the files to the composer; answers the ones it kept (none when the dialog belongs to another chat). */
  onAdd: (files: readonly File[]) => Promise<readonly File[]>;
  onInsert?: (text: string) => void;
  /** A host with rules of its own (a Bot's chat): which computers it can use and how large a file may be. The host gives it anew with
   *  each draw, so an open dialog has the rules of the moment. Without it, the AI chat's. */
  host?: AttachHost;
  onClose: () => void;
}

const nothing = () => undefined;
/** A note is attached as a Markdown file. */
const NOTE = 'note.md';

/** Notes… for a host with rules of its own: it is asked of a note's computer what it is asked of a file's, before the note is read, after it
 *  and, by the note's origin, before it is sent. */
function HostNotes({ at, host, ...rest }: { at: AttachPlace; room: number; host: AttachHost; onAdd: AttachDialogsShown['onAdd']; onClose: () => void }) {
  const { refusedNow } = useAttachComputers(at, host);
  return <AttachNotesDialog {...rest} maxBytes={host.maxBytes(NOTE)} onReading={host.onReading} rules={{ refusedNow, notTaken: host.notTaken }} />;
}

/** The dialog of the source that is open. Keyed by the chat, so a read still out for another chat's dialog ends with it. */
export function AttachDialogs({ show }: { show: AttachDialogsShown | null }) {
  if (show === null) return null;
  const { chat, at, host, onAdd, onClose } = show;
  switch (show.what) {
    case 'computer':
      return <AttachComputerDialog key={chat} at={at} room={show.fileRoom} onAdd={onAdd} host={host} onClose={onClose} />;
    case 'notes':
      return host ? <HostNotes key={chat} at={at} room={show.room} host={host} onAdd={onAdd} onClose={onClose} />
        : <AttachNotesDialog key={chat} room={show.room} onAdd={onAdd} onClose={onClose} />;
    case 'url':
      // Reads through the chat's own computer only: without it the item is disabled, so `at` is set here.
      return at ? <AttachUrlDialog key={`u:${chat}`} target={at.target} maxBytes={host?.maxBytes(NOTE)} onAdd={onAdd} onReading={host?.onReading} onClose={onClose} /> : null;
    case 'mention':
      return <MentionDialog key={`m:${chat}`} at={at} onInsert={show.onInsert ?? nothing} onClose={onClose} />;
  }
}

/** The newest dialog opening, over every composer: a dialog closes the shown dialog only while it is still the newest
 *  (a late answer of a dialog that was replaced never closes the one in its place). */
let newestOpening = 0;

/** The add menu's host items, in order. One of them asks the page (`show`) to draw its dialog. */
export function useAttachSources({ words, chat, refused, notesRefused = '', at, textRoom, imageRoom = A.IMG_MAX, onAddFiles, onInsert, show }: AttachSourcesInput): { menu: MenuAction[] } {
  const t = useStrings(words);
  // The composer as it is when a dialog hands its files over: a dialog opened for another chat adds nothing.
  const live = useRef({ chat, onAddFiles, onInsert });
  live.current = { chat, onAddFiles, onInsert };
  // The dialog belongs to this chat's composer: it goes when the composer shows another chat, or leaves.
  useEffect(() => () => show(null), [chat, show]);
  // ... and when the chat stops taking files (a turn began): what it would attach would be refused.
  useEffect(() => { if (refused) show(null); }, [refused, show]);
  const room = Math.max(0, textRoom);
  const fileRoom = room + Math.max(0, imageRoom);
  const inserts = onInsert !== undefined;
  const menu = useMemo<MenuAction[]>(() => {
    const off = (why: string) => (why ? { isDisabled: true, disabledReason: why } : {});
    const open = (what: AttachDialogsShown['what']) => {
      const opening = ++newestOpening;
      show({
        what, chat, at, room, fileRoom,
        onAdd: async (files) => (live.current.chat === chat ? (await live.current.onAddFiles(files)) ?? files : []),
        ...(inserts ? { onInsert: (text: string) => { if (live.current.chat === chat) live.current.onInsert?.(text); } } : {}),
        onClose: () => { if (opening === newestOpening) show(null); },
      });
    };
    return [
      { id: 'computer', label: t('conv.add.computer'), icon: 'computer', opens: true, description: t('conv.add.computer.desc'), ...off(refused), onAction: () => open('computer') },
      { id: 'notes', label: t('conv.add.notes'), icon: 'kit-notes', opens: true, description: t('conv.add.notes.desc'), ...off(refused || notesRefused), onAction: () => open('notes') },
      // A web page, read by the chat's own computer (attachUrl.ts): there is none to read it with while that computer is not shown.
      { id: 'url', label: t('conv.add.url'), icon: 'globe', opens: true, description: t('conv.add.url.desc'), ...off(refused || (at ? '' : t('conv.add.url.noComputer'))), onAction: () => open('url') },
      // A mention is text in the message, so it is offered whether or not the chat takes files now.
      ...(inserts ? [{ id: 'mention', label: t('conv.add.mention'), icon: 'link' as const, opens: true, description: t('conv.add.mention.desc'), onAction: () => open('mention') }] : []),
    ];
  }, [t, refused, notesRefused, chat, at, room, fileRoom, inserts, show]);
  return { menu };
}
