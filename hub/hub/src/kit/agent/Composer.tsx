// Composer: the composer is the review.
// Enter sends, Shift+Enter is a new line, ⌘↵ sends too. Text that arrives from elsewhere (prefill, suggestions) only
// fills it; nothing sends itself. The counter shows from 90 % of `max` and Send stops past it. Drafts live in memory
// only. Images and text files come by the add button, paste or drop, all through `onAddFiles`; each shows as a chip
// with a remove button. What the person may do now (`canSend`), every note and every label come from the host: this
// file knows no engine, session or send rule. Hosts: ask/Composer.tsx (the dock) now; the AI page's conversation and
// New chat (pages/ai/new: its agent, model and Options chips in `tools`).
// Talk has three slots, each holding its one kit voice part: `mic` sits just
// before Send while Talk is off; while Talk is on (`talk` is an element), it takes the action row (the draft box stays,
// Enter still sends when the host allows it; the counter, Send's waiting reason and the armed approval mark stay beside
// it) and `captions` show above the box. When the row swaps and focus was on a control it removed, focus goes to the new
// row's first control (Talk on) or to the draft box (Talk off). Absent, null or false, nothing of Talk is drawn and the
// composer is the plain one.
// The "/" menu: with `slash`, typing "/" into an EMPTY draft (or the "/" button beside add, on an empty draft) shows
// the host's commands above the box while the whole draft is one command being typed; the box keeps focus and the keys (arrows,
// Enter or Tab picks, Escape closes, a space or any other text ends it). Picking writes "/name " into the draft and sends nothing.
// A "/" anywhere else in a draft is plain text. The menu's last line (`slash.end`: "New skill") and a command that is looked at first
// (`look`) open something beside the message: the draft stays, and what they opened hands back a command for it or goes one step back.
// The "@" menu: with `mention`, while the caret is in an "@" token that starts the draft or follows whitespace, the
// entries of the folder it names (relative to the chat's folder, which it never leaves) show in the same menu; a folder goes one
// level down, a file writes "@path ". An "@" inside a word or a path is plain text.
import { isValidElement, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ClipboardEvent, type KeyboardEvent, type ReactElement, type ReactNode, type RefObject } from 'react';
import { Button, IconButton, cx } from '../controls/Button';
import { Shortcut } from '../controls/Kbd';
import { TextButton } from '../controls/Link';
import { askPlain } from '../ask';
import { Switch } from '../forms/fields';
import { OWN_WORDS, framePress } from '../forms/framePress';
import { ErrorDetails } from '../states/ErrorDetails';
import { Icon, type IconName } from '../icons';
import { Spinner } from '../states/Spinner';
import { formatNumber } from '../format';
import { ActionMenu, type MenuAction } from '../overlays/Menu';
import { useStrings } from '../strings';
import kitStrings from '../strings.en.json';
import { useContainerNarrow } from '../media';
import { useIsPhone } from '../overlays/shared';
import { AttachChip, AttachList } from './AttachChips';
import { ChatDrop } from '../drop/ChatDrop';
import { BoxEdge } from './BoxEdge';
import { useBoxHeight, type BoxSide } from './boxHeight';
import { useDisplayShot, type ComposerScreenshot } from './DisplayShot';
import { useShow, type ShowPlace } from '../show/Show';
import { useGateSend } from './gateSend';
import { useGrowBox } from './growBox';
import { PickComputer } from './PickComputer';
export type { ComposerScreenshot } from './DisplayShot';
import { SlashMenu, slashRowId } from './SlashMenu';
import { mentionAt, mentionInsert, mentionMatches, mentionSplit, type ComposerMention } from './mention';
import { slashActive, slashMatches, slashNewName, slashRunOf, slashTyped, slashWith, SLASH_BACK_MS, type ComposerSlash, type SlashBack, type SlashCommand } from './slash';
import { windowLeft } from './takesText';
import { MentionChips } from '../mention/MentionChip';
import { MentionMenu, mentionRowId } from '../mention/MentionMenu';
import { mentionsIn, mentionsPacked } from '../mention/mention.pure';
import { useMentionBox, useMentionLost, type MentionHost } from '../mention/useMentionBox';
import mentionStrings from '../mention/strings.en.json';
import { SentBefore, type SentHost } from '../chat/before/SentBefore';
import { useWalk } from '../chat/before/useWalk';
import beforeStrings from '../chat/before/strings.en.json';
import before from '../chat/before/before.module.css';
import strings from './Conversation.strings.en.json';
import s from './Conversation.module.css';

/** The counter shows from this share of `max`. */
const COUNTER_SHARE = 0.9;
/** What is sent, counted and compared: the draft without the context marker's invisible character. */
export const composerPlain = askPlain;
/** Count the text that contributes to the message limit. */
export const composerCount = (plain: string): number => [...plain].length;

export interface ComposerAttachment {
  id: string;
  kind: 'image' | 'text';
  name: string;
  /** An image's thumbnail, when it has one. */
  url?: string | null;
  /** The second line of the chip (size, lines), already in words. */
  meta: string;
}
/** A line above the box. `text` as an array is one block of lines. `end` is a button the host builds (Dismiss, Send anyway). */
export interface ComposerNote {
  key: string;
  text: string | readonly string[];
  warn?: boolean;
  /** Explains a consequence of sending. */
  consequence?: boolean;
  /** Announced politely when it appears. */
  status?: boolean;
  /** The note waits on something: the kit spinner is drawn before its words. */
  busy?: boolean;
  end?: ReactNode;
  /** The note asks for this computer (its id) to be picked in the top bar: the button that does it stands before `sends`. */
  pick?: string;
  /** The note's action sends the draft again (Send it now), drawn after `end`: it waits while Send does for the "/" list,
   *  and says why. */
  sends?: { label: string; onPress: () => void; isDisabled?: boolean };
  /** The rejection behind a failure note: its Details (and Copy details for support) show after the sentence. */
  error?: unknown;
  /** The note is about the draft itself (the Bots page: "Sending declines the waiting approval."): the box is described by it. */
  describes?: boolean;
  /** Drawn inside the box, as its first line, in the quiet colour (a `warn` note keeps a small warning mark), instead of
   *  loose above it: a note that holds only while something waits (the Bots page's decline). */
  attached?: boolean;
  /** Its sign, before the words; in the deck the note is then a strip of its own on the box's upper edge (a message that waits). */
  mark?: IconName;
}

export interface ComposerProps {
  /** Current unsent text. */
  draft: string;
  /** Replace the unsent text after an edit. */
  setDraft: (v: string) => void;
  /** Reference for focusing the message field. */
  inputRef: RefObject<HTMLTextAreaElement | null>;
  /** Hint shown while the field is empty. */
  placeholder: string;
  /** The box's accessible name when the host names its own addressee (the Bots page: "Message the Bot"); absent: the agent's. */
  label?: string;
  /** The most a message may be, in code points. */
  max: number;
  /** The host's verdict for this draft (text, length, readiness, files). Enter and Send do nothing without it. */
  canSend: boolean;
  /** Enter, ⌘↵ or Send. The host sends and clears the draft. */
  onSend: () => void;
  /** The approval or question that waits and that a send would decline (null: a send declines nothing). One that arrives while the
   *  person is in the box, or while text stands in it, holds the first Enter or Send back (gateSend.ts). */
  gateId?: string | null;
  /** A send was held back for that one: the host says what waits and what sending does, in place of its standing note. */
  onGateHeld?: (gateId: string) => void;
  /** Why Send cannot take the draft now, as the button's label; empty when it can. */
  sendWhy?: string;
  /** Send is a quiet (secondary) button: a gate is waiting, or nothing can be sent. One that cannot be pressed is always drawn
   *  quiet, so it has one look whatever the reason. */
  sendQuiet?: boolean;
  /** Additional context for the current draft. */
  notes: readonly ComposerNote[];
  /** Files queued with the current message. */
  attachments: readonly ComposerAttachment[];
  /** Files from the add button, a paste or a drop, in order. The host reads them. Absent: this composer takes no files (no add
   *  button; a paste of files or a drop does nothing here). A promise (the terminal's files by path) is a read that began with the
   *  press: the host counts it from then on, for the draft of that press. It never rejects; its list is empty when none was read. */
  onAddFiles?: (files: readonly File[] | Promise<readonly File[]>) => void;
  /** Terminal only: a file given by its path is missing, too large or can't be read, with the words for it. The host says it above the box
   *  and holds Send back. Absent: a note under the box, and the words can go alone. */
  onPathRefused?: (name: string, text: string) => void;
  /** Terminal only: the most bytes the host takes of a file by that name, asked of its size before it is read. */
  pathMax?: (name: string) => number;
  /** Remove a queued file before sending. */
  /** The host's attachment button label, when its file rules differ from the chat's. */
  attachLabel?: string;
  onRemoveAttachment: (id: string) => void;
  /** Other ways to send this draft, in a menu beside Send (the AI page: "Auto-approve this reply"). Nothing shows when absent
   *  or empty; each item's own state and reason come from the host, except that every item waits while Send does for the "/" list. */
  sendMenu?: readonly MenuAction[] | null;
  /** Stop beside Send while a turn runs. */
  stop?: { busy: boolean; onPress: () => void } | null;
  /** Terminal only (the web ignores it): the rows of the key line under the box stay, empty, when the focus leaves it, so the box
   *  does not move. For a chat beside a list: Tab goes by drawn row, and a box that moves sends it round between the two. The value
   *  names the chat: another chat's box starts without them. */
  keepPlace?: string;
  /** The approval switch; `shown` null = the mode is not known. */
  auto?: { shown: boolean | null; busy: boolean; onChange: (v: boolean) => void } | null;
  /** The host's own controls after the add button (New chat: the model chip and the Options chip). */
  tools?: ReactNode;
  /** The host's panel inside the box, under the action row (New chat: the open Options). */
  below?: ReactNode;
  /** The draft box flashes (a prefill arrived). */
  flash: boolean;
  /** Notify the host when the person types. */
  onTyping: (v: boolean) => void;
  /** The composer owns Escape while it is editing (a Board tile): an IME composition's Escape is the IME's and
   *  reaches no host; a selection collapses; text keeps focus here; on an empty draft this is called (the host moves focus on).
   *  Each of these stops the key here. Absent: Escape is not handled (it reaches the host as before). */
  onEmptyEscape?: () => void;
  /** Talk's entry beside Send (kit MicButton), drawn while Talk is off. */
  mic?: ReactElement | null | false;
  /** Talk is on exactly when this is an element (kit TalkBar): it takes the action row: add, approval switch, tools, Stop,
   *  Send and the send menu go; the counter, `sendWhy` and the armed approval mark stay. null, false or absent: the
   *  ordinary action row (so `talk={on && <TalkBar …/>}` is safe). */
  talk?: ReactElement | null | false;
  /** Live captions (kit CaptionStrip), after the notes and above the box; drawn only while Talk is on. */
  captions?: ReactElement | null | false;
  /** The "/" menu's commands (skills and built-ins, from the agent). Absent or null: no "/" button and no menu. */
  slash?: ComposerSlash | null;
  /** The "@" menu's folder reads (the chat's folder, from the host). Absent or null: "@" is plain text. */
  mention?: ComposerMention | null;
  /** "@" for files, notes and more of every computer the chat may use (kit/mention). Takes the place of `mention`: its list, its keys, the
   *  chips over the words, and "Mention something" in the add menu. The host sends the draft with mentionsPacked. */
  mentions?: MentionHost | null;
  /** This box takes the place of a smaller one the person is writing in: an "@" at the caret opens its list at once (kit/chat/AtBox.tsx). */
  goesOn?: boolean;
  /** More places to add files from, after Upload files in the add button's menu (the AI chat: a computer, Notes). Each item opens the
   *  host's own picker, whose files come back through the host. Absent or empty: the add button opens the file picker itself. Needs
   *  `onAddFiles`: a composer that takes no files has no add button. */
  addMenu?: readonly MenuAction[] | null;
  /** For a host whose add button never goes away (a Bot's chat), also while Talk is on: why no file can be added now, null while one can.
   *  Its menu opens all the same, and what adds a file is off with `why` (the host's own items carry it themselves). `cure`: the one
   *  action that lifts it, first in the menu. Files that are pasted or dropped still go to `onAddFiles`: the host says why it takes
   *  none. */
  addOff?: { why: string; cure?: MenuAction } | null;
  /** The first item of the add menu in the host's words ("From this device…"); absent: Upload files…. */
  uploadLabel?: string;
  /** "Screenshot of a display" in the add button's menu, after Upload files (DisplayShot.tsx): a picture of a display of the chat's
   *  computer, handed to `onAddFiles` as a file. The composer draws the item, its note above the box and its dialog. Absent or null:
   *  no such item. Needs `onAddFiles`. */
  screenshot?: ComposerScreenshot | null;
  /** "Show my screen" in the add button's menu (kit/show): one picture of the person's own screen, handed to `onAddFiles` as a file.
   *  Offered wherever the composer takes files; the chat and its room come from `screenshot`, or from here for a host without one
   *  (a Bot's chat). `false`: this host cannot take a picture (New chat). */
  show?: ShowPlace | false;
  /** The AI start page has more draft room and a separate layout for the picker chips. */
  plate?: boolean;
  /** Sits flush in its host's column (the AI page's New chat): no inset of its own around the notes, box and actions. */
  flush?: boolean;
  /** One row: the draft and the end controls (Talk, Send) side by side, no action strip under the draft. For a host with
   *  at most one small control before them in `tools` (no add, "/" or approval switch; the Bots page's chat box: ThinkLevel). While Talk is on its
   *  bar takes a slim line of its own under the draft. */
  inline?: boolean;
  /** A card waits for the person. On a phone the box is then one row, as `inline`, so that the card's buttons are on screen: the draft,
   *  "More actions", which opens the box with all its controls until no card waits, and Send. A person who is writing as the card
   *  arrives keeps the open box until they leave it. */
  resting?: boolean;
  /** The chat's one place of control: the words on top over the whole width, and under them one row that never wraps (add, the host's
   *  `tools`, Send at its end; `data-deck-row`). Notes stand inside the box, "/" is in the add menu too. */
  deck?: boolean;
  /** The deck's edge a person drags to make the box higher (BoxEdge.tsx): the side it grows to. Absent: the box only grows with its words.
   *  Never on a phone. */
  edge?: BoxSide | undefined;
  /** What Send does now, where that is not simply sending ("Steer now" while a turn runs). */
  sendLabel?: string;
  /** The deck's Send says this beside its arrow while something is written, where sending has more than one meaning ("Send now"). */
  sendWord?: string;
  /** The other time to send this draft (after the running turn): a button before Send while something is written, and Alt+Enter. */
  later?: { label: string; description?: string; isDisabled?: boolean; onPress: () => void } | null;
  /** The deck's row has no room for every button: `later` stands first among the other ways to send. */
  folded?: boolean;
  /** A next message the host offers: shown in the empty box, Tab writes it there. It is never sent by itself. */
  suggest?: string | null;
  /** The messages sent before: the clock beside the add button, and Up in the empty box (kit/chat/before). Absent or null: neither. */
  before?: SentHost | null;
}

/** How long after the person left the open box it goes down to one row: longer than a tap, so that no button moves away under it. */
const REST_AFTER_MS = 400;

/** The longest a "/" draft waits for the host's command list before it sends as typed. */
export const SLASH_HOLD_MS = 4000;

/** Collect a message and its attachments and expose the available send actions. */
export function Composer(p: ComposerProps) {
  const t = useStrings(strings);
  const { draft, inputRef } = p;
  const kt = useStrings(kitStrings);
  const box = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const narrow = useContainerNarrow(600, frame);
  // `writing`: a card came while the person was in the box; `opened`: they asked for the controls.
  const [tools, setTools] = useState<'full' | 'writing' | 'compact' | 'opened'>('full');
  const rest = useRef<ReturnType<typeof setTimeout>>(undefined);
  useLayoutEffect(() => {
    setTools(!p.resting ? 'full' : box.current?.contains(document.activeElement) ? 'writing' : 'compact');
    return () => clearTimeout(rest.current);
  }, [p.resting]);
  // Left for one of the card's own buttons, the box stays as it is: the person sees what they press.
  const restLater = () => {
    clearTimeout(rest.current);
    rest.current = setTimeout(() => {
      const at = document.activeElement;
      if (!box.current?.contains(at) && !at?.closest('[data-ask-gate] *')) setTools((was) => (was === 'writing' ? 'compact' : was));
    }, REST_AFTER_MS);
  };
  const compact = !p.deck && p.resting && narrow && tools === 'compact';
  const offered = p.suggest && draft === '' ? p.suggest : null;
  const bt = useStrings(beforeStrings);
  const walk = useWalk(p.before, draft, p.setDraft);
  const clock = p.before && <SentBefore host={p.before} onTake={walk.take} box={inputRef} />;
  // A blur while the window loses focus keeps typing (windowLeft); when the window comes back, typing ends unless focus
  // really returned to the field, so the flag never stays set for a field the person did not come back to.
  const onTyping = useRef(p.onTyping);
  onTyping.current = p.onTyping;
  const closeAt = useRef<() => void>(() => undefined);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const back = () => {
      clearTimeout(timer);
      timer = setTimeout(() => { if (document.activeElement !== inputRef.current) { onTyping.current(false); closeAt.current(); } }, 0);
    };
    window.addEventListener('focus', back);
    return () => {
      window.removeEventListener('focus', back);
      clearTimeout(timer);
    };
  }, [inputRef]);
  const maySend = useGateSend({ gateId: p.gateId, onHeld: p.onGateHeld, writing: () => document.activeElement === inputRef.current || draft !== '' || p.attachments.length > 0 || p.notes.some((x) => x.sends !== undefined) });
  const noteId = useId();
  const idOf = (key: string) => `${noteId}-${key}`;
  const describedBy = p.notes.filter((x) => x.describes).map((x) => idOf(x.key)).join(' ') || undefined;
  // What the "@" name goes with the message, so it counts.
  const known = p.mentions?.known;
  const n = composerCount(known && known.size > 0 ? mentionsPacked(composerPlain(draft), mentionsIn(draft, known)) : composerPlain(draft));
  const over = n > p.max;
  const fileRef = useRef<HTMLInputElement>(null);
  const shot = useDisplayShot(p.screenshot, p.onAddFiles);
  const show = useShow(p.show ?? p.screenshot, p.onAddFiles, inputRef);
  const lost: ComposerNote | null = useMentionLost(p.mentions, draft);
  const notes = [...p.notes, ...(lost ? [lost] : []), ...(shot.note ? [shot.note] : []), ...(show.note ? [show.note] : [])].map((x) => (p.deck ? { ...x, attached: true } : x));
  const theirs = p.addMenu ?? [];
  // One order in every chat: files (this device, a computer, notes), the picture's items, a web page. The picture's items stand after the
  // host's item it names (ShowPlace `after`), else after its notes; first where the host has neither.
  const after = (p.show ? p.show.after : undefined) ?? 'notes';
  const showAt = theirs.findIndex((x) => x.id === after) + 1;
  const addMenu = [...theirs.slice(0, showAt), ...show.items, ...(shot.item ? [shot.item] : []), ...theirs.slice(showAt)];
  // The "/" menu: opened only by a "/" into an empty draft (or the button), shown while the draft is one command being typed.
  const [slashOn, setSlashOn] = useState(false);
  // The row the person chose; null while they chose none (slashActive says which one Enter takes then).
  const [slashAt, setSlashAt] = useState<number | null>(null);
  const slashId = useId();
  const query = p.slash && slashOn ? slashTyped(p.slash, composerPlain(draft)) : null;
  // A text the host offers one thing for (a link): that alone is the menu.
  const offer = query ? p.slash?.offer?.(query) ?? null : null;
  const matches = query === null || !p.slash || offer ? [] : slashMatches(p.slash.items, query);
  const slashShown = query !== null;
  const ends = offer ? [offer] : p.slash?.end ?? [];
  const endText = query === null || offer ? query ?? '' : slashNewName(query);
  const slashCount = slashShown ? matches.length + ends.length : 0;
  const active = offer ? 0 : p.slash && query !== null ? slashActive(p.slash, query, matches.length, slashAt) : -1;
  const slashNote = !p.slash || !slashShown || offer ? null
    : p.slash.reading ? t('agent.slashReading')
      : p.slash.failed ? t('agent.slashFailed')
        : matches.length === 0 ? (query === '' ? t('agent.slashNone') : t('agent.slashNoMatch', { query })) : null;
  const slashRows = matches.map((c) => ({
    key: c.name, label: t('agent.slashName', { name: c.name }), mark: c.mark ?? (c.untrusted ? t('agent.slashUntrusted') : null), description: c.description,
    ...(c.hint ? { hint: c.hint } : {}), ...(c.opens ? { opens: c.opens } : {}), ...(c.group ? { group: c.group } : {}), ...(c.why ? { why: c.why } : {}),
  }));
  const slashEnds = query === null ? [] : ends.map((e) => ({ key: e.key, label: e.label(endText), ...(e.icon ? { icon: e.icon } : {}), ...(e.quiet ? { quiet: true } : {}) }));
  // A host command with nothing to type after it runs at the pick (the draft empties); every other pick writes "/name " for the words.
  // A no-hint command the host declines at the pick (run answers false) is sent once as "/name" under the usual rule, never run
  // again: the draft becomes "/name" and, once the host has judged that draft, the effect below sends it or (the chat cannot
  // take it) leaves "/name " for the words.
  const declined = useRef<string | null>(null);
  const pick = (c: SlashCommand) => {
    const name = t('agent.slashName', { name: c.name });
    if (c.run && !c.hint) {
      if (c.run('') !== false) p.setDraft('');
      else { declined.current = name; p.setDraft(name); }
    } else p.setDraft(name + ' ');
    setSlashOn(false);
    inputRef.current?.focus({ preventScroll: true });
  };
  // What a pick opened beside the message ends here, on the draft as it stands then. The panel gives the focus back to the box a
  // moment after it closed: the menu opens again with it (`menuBack`, until when).
  const latest = useRef(p);
  latest.current = p;
  const menuBack = useRef(0);
  const slashBack: SlashBack = (name) => {
    const now = latest.current;
    const plain = composerPlain(now.draft);
    const typed = now.slash ? slashTyped(now.slash, plain) : null;
    if (name !== undefined) { setSlashOn(false); now.setDraft(slashWith(name, typed === null ? plain : '')); }
    else if (typed !== null) { menuBack.current = Date.now() + SLASH_BACK_MS; setSlashOn(true); now.slash?.open?.(); }
    now.inputRef.current?.focus({ preventScroll: true });
  };
  /** The pick of the menu's row `i`: a command, one that is looked at first, or an entry of the last line. */
  const pickAt = (i: number) => {
    menuBack.current = 0;
    const c = matches[i];
    if (c && !c.look) { pick(c); return; }
    setSlashOn(false);
    if (c) c.look?.(slashBack);
    else if (query !== null) ends[i - matches.length]?.onPick(endText, slashBack);
  };
  useEffect(() => {
    const name = declined.current;
    if (name === null || composerPlain(draft) !== name) return;
    declined.current = null;
    if (!p.canSend) p.setDraft(name + ' ');
    else if (maySend()) p.onSend();
  }, [draft, p, maySend]);
  const onDraft = (v: string) => {
    // a paste that is not one command being typed ("/compact now") never arms it: the draft is not empty when it is later edited
    if (p.slash && composerPlain(draft) === '' && slashTyped(p.slash, composerPlain(v)) !== null) { setSlashOn(true); setSlashAt(null); p.slash.open?.(); }
    else if (slashOn && (!p.slash || slashTyped(p.slash, composerPlain(v)) === null)) setSlashOn(false);
    else if (slashOn) setSlashAt(null);
    p.setDraft(v);
  };
  const openSlash = () => {
    if (composerPlain(draft) !== '') return;
    p.setDraft('/');
    setSlashOn(true);
    setSlashAt(null);
    p.slash?.open?.();
    inputRef.current?.focus({ preventScroll: true });
  };
  // The "@" menu: shown while the caret is in an "@" token (not one Escape or a pick closed); the host reads the folder it names.
  const [caret, setCaret] = useState(0);
  const [mentionShut, setMentionShut] = useState<number | null>(null);
  const [mentionIdx, setMentionIdx] = useState(0);
  const mentionId = useId();
  const pendingCaret = useRef<number | null>(null);
  const field = useMemo(() => ({
    focus: () => inputRef.current?.focus({ preventScroll: true }),
    caretTo: (to: number) => inputRef.current?.setSelectionRange(to, to),
    caret: () => inputRef.current?.selectionStart ?? null,
  }), [inputRef]);
  const at = useMentionBox({ host: p.mentions, draft, setDraft: p.setDraft, blocked: slashShown || isValidElement(p.talk), field });
  closeAt.current = at.close;
  useEffect(() => {
    const el = inputRef.current;
    if (p.goesOn && el && el === document.activeElement) at.onCaret(el.value, el.selectionStart);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, where the box begins
  }, []);
  // From the add menu: the page can't take the focus until that menu is gone, and the menu gives it back to its button then. The "@" is
  // written after both.
  const startAt = useRef(at.start);
  startAt.current = at.start;
  const startAfterMenu = () => {
    let frames = 60, clear = 0;
    const go = () => {
      // The page was left meanwhile: nothing is written into a draft nobody sees.
      if (!inputRef.current) return;
      clear = document.querySelector('[role="menu"]') || inputRef.current?.closest('[inert], [aria-hidden="true"]') ? 0 : clear + 1;
      if (frames-- > 0 && clear < 3) requestAnimationFrame(go); else startAt.current();
    };
    requestAnimationFrame(go);
  };
  const mt =useStrings(mentionStrings);
  const token = p.mention && !p.mentions && !slashShown && !isValidElement(p.talk) ? mentionAt(draft, caret) : null;
  const mentionShown = token !== null && token.start !== mentionShut;
  const split = mentionShown ? mentionSplit(token.query) : null;
  const inside = split !== null && split !== 'outside' ? split : null;
  const wantDir = inside ? inside.dir : null;
  const want = p.mention?.want;
  useEffect(() => { want?.(wantDir); }, [want, wantDir]);
  // Only the entries of the folder the token names: right after a pick (or a typed "/") the host still holds the last folder's.
  const fresh = !!inside && !!p.mention && p.mention.dir === inside.dir;
  const entries = fresh && p.mention && inside ? mentionMatches(p.mention.entries, inside.name) : [];
  const mActive = Math.min(mentionIdx, Math.max(0, entries.length - 1));
  const mentionRows = entries.map((e) => ({ key: (e.dir ? 'd:' : 'f:') + e.name, label: e.dir ? t('agent.mentionFolder', { name: e.name }) : e.name }));
  const mentionNote = !mentionShown || !p.mention ? null
    : split === 'outside' || p.mention.outside ? t('agent.mentionOutside')
      : p.mention.failed ? t('agent.mentionFailed')
        : p.mention.reading || !fresh ? t('agent.mentionReading')
          : entries.length > 0 ? null
            : inside && inside.name !== '' ? t('agent.mentionNoMatch', { query: inside.name })
              : p.mention.entries.length === 0 ? t('agent.mentionNone') : t('agent.mentionHidden');
  const pickMention = (i: number) => {
    const e = entries[i];
    if (!e || !token || !inside) return;
    const ins = mentionInsert(inside.dir, e);
    // The pick replaces the whole token, the part after the caret too ("@re|adme" -> "@README.md "), and keeps one space.
    let end = caret + (/^\S*/u.exec(draft.slice(caret))?.[0].length ?? 0);
    if (ins.text.endsWith(' ') && draft[end] === ' ') end += 1;
    const at = token.start + ins.text.length;
    pendingCaret.current = at;
    setCaret(at);
    setMentionIdx(0);
    setMentionShut(ins.open ? null : token.start);
    p.setDraft(draft.slice(0, token.start) + ins.text + draft.slice(end));
    inputRef.current?.focus({ preventScroll: true });
  };
  // A pick sets the caret after what it wrote, in the commit that writes it (the pick's draft and caret are one batch).
  useLayoutEffect(() => {
    const at = pendingCaret.current;
    if (at === null) return;
    pendingCaret.current = null;
    inputRef.current?.setSelectionRange(at, at);
  });
  const onCaret = (v: string, at: number) => {
    // A selection event of the same key press as a pick reads the box before the pick is drawn: the pick's caret stands.
    if (pendingCaret.current !== null) return;
    setCaret(at);
    const tk = mentionAt(v, at);
    if (mentionShut !== null && (!tk || tk.start !== mentionShut)) setMentionShut(null);
  };
  // Send disables itself when the draft clears, so a press on it hands focus to the draft box (never to the page).
  // A draft that names a host command ("/trim 3") is the host's to carry out, never text for the agent; one the host declines (run
  // answers false) is sent as typed, under the usual rule.
  const hostCmd = p.slash ? slashRunOf(p.slash.items, composerPlain(draft)) : null;
  // A draft that starts with "/" waits while the host still reads its list: it may name a command the host carries out,
  // or one the agent runs only in its terminal, and neither is text for the agent. The read starts for any such draft, typed or not
  // (pasted over text, or taken back); a command the host already knows runs, and the hold ends when the list is read.
  // The hold is bounded: a read that does not end holds a "/" draft for SLASH_HOLD_MS at most, then it sends as typed.
  const slashDraft = !!p.slash && composerPlain(draft).startsWith('/');
  const waitList = slashDraft && !hostCmd && !!p.slash?.reading;
  const [holdOver, setHoldOver] = useState(false);
  useEffect(() => {
    if (!waitList) { setHoldOver(false); return; }
    const id = setTimeout(() => setHoldOver(true), SLASH_HOLD_MS);
    return () => clearTimeout(id);
  }, [waitList]);
  const listHold = waitList && !holdOver;
  const openList = p.slash?.open;
  useEffect(() => { if (slashDraft) openList?.(); }, [slashDraft, openList]);
  /** The draft names a host command and the host carried it out: nothing goes to the agent. */
  const ranHost = (): boolean => {
    if (!hostCmd || hostCmd.cmd.run?.(hostCmd.args) === false) return false;
    p.setDraft('');
    setSlashOn(false);
    inputRef.current?.focus({ preventScroll: true });
    return true;
  };
  const send = (repeat = false) => {
    if (ranHost() || listHold) return;
    if (p.canSend) { if (maySend(repeat)) p.onSend(); inputRef.current?.focus({ preventScroll: true }); }
  };
  // The other ways to send (the Send menu, a note's Send it now) go by the same rules as Send: a host command is carried out,
  // never sent as text, and a "/" draft waits for the list.
  const holdWhy = t('agent.slashHold');
  const sendMenu = p.sendMenu?.map((i) => (listHold ? { ...i, isDisabled: true, disabledReason: holdWhy, onAction: () => {} } : { ...i, onAction: () => { if (!ranHost() && maySend()) i.onAction(); } }));
  const later = draft === '' ? null : p.later;
  const onLater = () => { later?.onPress(); inputRef.current?.focus({ preventScroll: true }); };
  const inMenu: MenuAction[] = [...(p.deck && p.folded && later ? [{ id: 'later', label: later.label, icon: 'clock' as const, isDisabled: later.isDisabled, onAction: onLater }] : []), ...(sendMenu ?? [])];
  const ways = inMenu.length > 0 && (!p.deck || draft !== '') && <ActionMenu items={inMenu} icon="chevron-down" placement="top end" label={t('agent.sendMenu')} />;
  const sendsOf = (x: ComposerNote) => x.sends && (
    <TextButton
      literal
      isDisabled={!!x.sends.isDisabled || listHold}
      disabledReason={listHold ? holdWhy : undefined}
      onPress={() => { if (!listHold && !x.sends?.isDisabled && !ranHost() && maySend()) x.sends?.onPress(); }}
    >{x.sends.label}</TextButton>
  );
  const onPaste = (e: ClipboardEvent<HTMLTextAreaElement>) => {
    const files = [...e.clipboardData.files];
    // A copy that carries text as well (an office app's image of a table) pastes as text, as before.
    if (!p.onAddFiles || !files.length || e.clipboardData.types.includes('text/plain')) return;
    e.preventDefault();
    p.onAddFiles(files);
  };
  // Dropped anywhere on the conversation (ChatDrop); the person goes on writing.
  const onDropped = (files: readonly File[]) => { p.onAddFiles?.(files); inputRef.current?.focus({ preventScroll: true }); };
  // The Enter that picked a command or a file, still held down: its repeats neither send what it picked nor pick again.
  const pickHeld = useRef(false);
  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (!e.repeat) pickHeld.current = false;
    else if (pickHeld.current && e.key === 'Enter') { e.preventDefault(); return; }
    if (slashShown && !(e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229)) {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); menuBack.current = 0; setSlashOn(false); return; }
      // plain arrows only: Shift, Alt, Ctrl and Meta arrows keep their text selection and navigation in the box
      if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && !(e.shiftKey || e.altKey || e.ctrlKey || e.metaKey) && slashCount > 0) {
        e.preventDefault();
        // From no row at all: down is the first, up the last.
        setSlashAt(e.key === 'ArrowDown' ? (active + 1) % slashCount : (Math.max(active, 0) + slashCount - 1) % slashCount);
        return;
      }
      // Tab takes a command, or the row the person went to; with nothing chosen on the last line it leaves the box as ever.
      const takes = e.key === 'Enter' || (e.key === 'Tab' && (active < matches.length || slashAt !== null));
      if (takes && !e.shiftKey && !(e.metaKey || e.ctrlKey) && active >= 0) {
        e.preventDefault();
        pickHeld.current = true;
        pickAt(active);
        return;
      }
    }
    if (p.mentions && !(e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229)) {
      const el = e.currentTarget;
      if (at.onKey({ key: e.key, shift: e.shiftKey, mod: e.altKey || e.metaKey || e.ctrlKey, selection: el.selectionStart !== el.selectionEnd })) {
        e.preventDefault();
        if (e.key === 'Escape') e.stopPropagation();
        if (e.key === 'Enter') pickHeld.current = true;
        return;
      }
    }
    if (mentionShown && token && !(e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229)) {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setMentionShut(token.start); return; }
      if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && !(e.shiftKey || e.altKey || e.ctrlKey || e.metaKey) && entries.length > 0) {
        e.preventDefault();
        setMentionIdx((mActive + (e.key === 'ArrowDown' ? 1 : entries.length - 1)) % entries.length);
        return;
      }
      if ((e.key === 'Enter' || e.key === 'Tab') && !(e.shiftKey || e.altKey || e.metaKey || e.ctrlKey) && entries.length > 0) {
        e.preventDefault();
        pickHeld.current = true;
        pickMention(mActive);
        return;
      }
    }
    // In a message of several lines the arrows move through its lines first.
    const { value, selectionStart: from, selectionEnd: to } = e.currentTarget;
    const atEdge = !(e.key === 'ArrowUp' ? value.slice(0, from) : e.key === 'ArrowDown' ? value.slice(to) : '').includes('\n');
    if (p.before && atEdge && from === to &&!(e.shiftKey || e.altKey || e.metaKey || e.ctrlKey) && !(e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) && walk.onKey(e.key)) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    // Tab takes the offered message into the empty box; the next Tab leaves the box as ever.
    if (offered && e.key === 'Tab' && !(e.shiftKey || e.altKey || e.metaKey || e.ctrlKey)) { e.preventDefault(); p.setDraft(offered); return; }
    if (p.later && e.key === 'Enter' && e.altKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      if (!e.repeat && draft !== '' && !p.later.isDisabled) p.later.onPress();
      return;
    }
    if (e.key === 'Escape' && p.onEmptyEscape) {
      // Composing (Safari reports keyCode 229): the IME cancels its own composition; nothing above hears this Escape.
      if (e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) { e.stopPropagation(); return; }
      const el = e.currentTarget;
      e.preventDefault();
      e.stopPropagation();
      if (el.selectionStart !== el.selectionEnd) { el.setSelectionRange(el.selectionEnd, el.selectionEnd); return; }
      if (el.value === '') p.onEmptyEscape();
      return;
    }
    if (e.key !== 'Enter' || e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) return;
    if (e.shiftKey && !(e.metaKey || e.ctrlKey)) return;
    e.preventDefault();
    send(e.repeat);
  };
  // Grows with its text, 1-8 rows (the CSS caps it at 40 % of the dock), until a person gives it a height of its own.
  const phone = useIsPhone();
  const edge = p.deck && !phone ? p.edge : undefined;
  const own = useBoxHeight(inputRef, edge);
  useGrowBox(inputRef, draft, own);
  const armed = p.auto?.shown === true;
  const live = isValidElement(p.talk);
  const rowRef = useRef<HTMLDivElement>(null);
  const wasLive = useRef(live);
  // Whether the action row holds focus, from committed focus events only (never read while rendering): a focus inside
  // sets it, any blur clears it (a move inside the row blurs, then focuses, so it ends set). The swap's own removal of the
  // focused control reaches no handler (React holds events back during a commit), so a row whose focused control the
  // swap removed still reads as holding it.
  const rowFocus = useRef(false);
  const onRowFocus = () => { rowFocus.current = true; };
  const onRowBlur = () => { rowFocus.current = false; };
  // The row swap removes the control that was pressed (Mic in, End out). Only when the row held focus and focus fell to
  // the page is it moved: to the new row's first control when Talk comes on (the draft box when that row has none yet,
  // or only a control that must not catch a second press of the key that started Talk: TalkBar's End while starting,
  // data-no-first-focus), to the draft box when Talk goes off.
  useLayoutEffect(() => {
    if (wasLive.current === live) return;
    wasLive.current = live;
    const a = document.activeElement;
    if (rowFocus.current && !(a && a !== document.body && a.isConnected)) {
      const first = live ? rowRef.current?.querySelector<HTMLElement>('button:not([disabled]):not([data-no-first-focus]), [href], input:not([type="hidden"]), select, textarea, [tabindex]:not([tabindex="-1"]):not([data-no-first-focus])') : null;
      (first ?? inputRef.current)?.focus({ preventScroll: true });
    }
    rowFocus.current = !!rowRef.current?.contains(document.activeElement);
  }, [live, inputRef]);
  const counter = n >= Math.floor(p.max * COUNTER_SHARE) && <span className={cx(s.counter, over && s.bad)}>{t('agent.counter', { n: formatNumber(n), max: formatNumber(p.max) })}</span>;
  const sendOff = (!p.canSend && !hostCmd) || listHold;
  const sendProps = {
    icon: 'arrow-up',
    variant: p.sendQuiet || sendOff ? 'secondary' : 'primary',
    // The reason the button waits is its description (reachable while it is disabled), never its name.
    label: p.sendLabel ?? t('agent.send'),
    description: (listHold ? t('agent.slashHold') : p.sendWhy) || undefined,
    shortcut: p.sendWhy || listHold ? undefined : t('agent.sendKey'),
    isDisabled: sendOff,
    onPress: () => send(),
  } as const;
  const noteOf = (x: ComposerNote) => {
    const cls = cx(s.composerNote, x.warn && s.warnText, (x.busy || x.consequence) && s.composerNoteLead, x.attached && s.noteAttached);
    const role = x.status ? 'status' : undefined;
    // In the box its words are its own: they can be selected (framePress.ts).
    const words = x.attached ? OWN_WORDS : undefined;
    const details = x.error === undefined || x.error === null ? null : <ErrorDetails error={x.error} mode="button" />;
    if (typeof x.text !== 'string') {
      return (
        <div key={x.key} className={cls} role={role}>
          {/* A space between lines: read as one description, the lines stay apart ("…sent. The reply…"). */}
          <span id={x.describes ? idOf(x.key) : undefined} {...words}>{x.text.map((l, i) => <span key={i} className={s.attNote}>{i > 0 ? ' ' : ''}{l}</span>)}</span>
          {details}
          {x.end}
          {x.pick !== undefined && <PickComputer id={x.pick} />}
          {sendsOf(x)}
        </div>
      );
    }
    return (
      // A note that describes the box gives it its words only: its action ("Don't send") is a control of its own, never run on
      // into the description.
      <p key={x.key} id={x.describes && !(x.end || x.sends || details || x.busy || x.attached) ? idOf(x.key) : undefined} className={cls} role={role} data-strip={x.mark && p.deck ? '' : undefined}>
        {x.busy && <Spinner />}
        {x.mark && <Icon name={x.mark} size="sm" className={s.noteMark} />}
        {x.attached && (x.warn || x.consequence) && !x.busy
          ? <Icon name="warn" size="sm" tone="warn" className={s.noteMark} />
          : x.consequence && <Icon name="warn" size="sm" />}
        {x.end || x.sends || details || x.busy || x.attached ? <span id={x.describes ? idOf(x.key) : undefined} {...words}>{x.text}</span> : x.text}
        {details}
        {x.end}
        {x.pick !== undefined && <PickComputer id={x.pick} />}
        {sendsOf(x)}
      </p>
    );
  };
  // The deck has no "/" button: the add menu names it.
  const slashItem: MenuAction[] = p.deck && p.slash ? [{ id: 'slash', label: t('agent.slash'), icon: 'slash', ...(composerPlain(draft) !== '' ? { isDisabled: true, disabledReason: t('agent.slashEmptyOnly') } : {}), onAction: openSlash }] : [];
  const mentionItem: MenuAction[] = p.mentions && !live ? [{ id: 'mention', label: mt('at'), icon: 'computer', onAction: startAfterMenu }] : [];
  const plus = p.onAddFiles && (addMenu.length > 0 || slashItem.length > 0 || mentionItem.length > 0 || p.addOff
    ? <ActionMenu
        items={[
          ...(p.addOff?.cure ? [p.addOff.cure] : []),
          { id: 'upload', label: p.uploadLabel ?? t('agent.addUpload'), icon: 'upload', description: p.attachLabel ? undefined : t('agent.attach'), ...(p.addOff ? { isDisabled: true, disabledReason: p.addOff.why } : {}), onAction: () => fileRef.current?.click() },
          ...addMenu,
          ...mentionItem,
          ...slashItem,
        ]}
        icon="plus" size="sm" placement="top start" label={p.attachLabel ?? t('agent.add')}
      />
    : <IconButton icon="plus" size="sm" label={p.attachLabel ?? t('agent.attach')} onPress={() => fileRef.current?.click()} />);
  return (
    <div ref={box} className={cx(s.composerWrap, p.flush && s.composerFlush)}
      onBlur={(e) => { if (tools === 'writing' && !e.currentTarget.contains(e.relatedTarget)) restLater(); }}>
      <ChatDrop box={box} {...(p.onAddFiles ? { onFiles: onDropped } : {})} {...(p.addOff ? { why: p.addOff.why } : {})} hasUsualLimits={p.addOff === undefined} />
      {notes.filter((x) => !x.attached).map(noteOf)}
      {live && p.captions}
      {/* `data-box` is how kit/agent/slim draws the full form in a narrow chat; `deck` has a narrow form of its own. */}
      <div ref={frame} {...framePress(inputRef)} data-box={p.deck ? undefined : p.inline || compact ? 'row' : p.plate ? 'plate' : 'full'} className={cx(s.composer, p.plate && s.plate, (p.inline || compact) && s.inline, compact && s.resting,
        p.deck && s.deck, p.flash && s.flash)} data-fit={p.deck ? 'stacked' : undefined} data-choice={p.deck && draft !== '' && (p.later || p.sendWord) ? '' : undefined} data-written={p.deck && draft !== '' ? '' : undefined}>
        {edge && <BoxEdge input={inputRef} at={edge} own={own} />}
        {notes.filter((x) => x.attached).map(noteOf)}
        {compact && counter}
        {slashShown && <SlashMenu id={slashId} label={t('agent.slashList')} rows={slashRows} end={slashEnds} active={active} note={slashNote} onPick={pickAt} onActive={setSlashAt} />}
        {mentionShown && <SlashMenu id={mentionId} label={t('agent.mentionList')} rows={mentionRows} active={mActive} note={mentionNote} onPick={pickMention} onActive={setMentionIdx} />}
        {at.shown && <MentionMenu id={at.id} trail={at.list.trail} rows={at.list.entries} active={at.active} note={at.list.note} busy={at.list.busy} onPick={at.pick} onActive={(i) => at.setActive(i)} onBack={at.back} />}
        <MentionChips list={at.chips} onRemove={at.remove} />
        {p.attachments.length > 0 && (
          <AttachList label={t('agent.attList')}>
            {p.attachments.map((a) => (
              <AttachChip
                key={a.id}
                kind={a.kind}
                url={a.url}
                name={a.name}
                meta={a.meta}
                // Removed from the keyboard, the chip's button goes with it: the focus goes to the message box, never lost.
                action={<IconButton icon="x" size="sm" label={t('agent.attRemove', { name: a.name })} onPress={(e) => { p.onRemoveAttachment(a.id); if (e?.pointerType === 'keyboard' || e?.pointerType === 'virtual') inputRef.current?.focus({ preventScroll: true }); }} />}
              />
            ))}
          </AttachList>
        )}
        <textarea
          ref={inputRef}
          className={s.input}
          data-own-height={own > 0 ? '' : undefined}
          rows={1}
          value={draft}
          placeholder={offered ?? p.placeholder}
          aria-label={p.label ?? t('agent.composer')}
          aria-describedby={describedBy}
          // Said only while the "@" list stands: a plain box is no list box.
          {...(at.shown && at.list.entries.length > 0 ? { role: 'combobox', 'aria-expanded': true, 'aria-autocomplete': 'list' as const } : {})}
          aria-controls={slashCount > 0 ? slashId : at.shown && at.list.entries.length > 0 ? at.id : mentionShown && entries.length > 0 ? mentionId : undefined}
          aria-activedescendant={slashShown && active >= 0 ? slashRowId(slashId, active) : at.shown && at.list.entries.length > 0 ? mentionRowId(at.id, at.active) : mentionShown && entries.length > 0 ? slashRowId(mentionId, mActive) : undefined}
          onChange={(e) => { const to = e.target.selectionStart ?? e.target.value.length; onCaret(e.target.value, to); at.onCaret(e.target.value, to); setMentionIdx(0); onDraft(e.target.value); }}
          onSelect={(e) => { onCaret(e.currentTarget.value, e.currentTarget.selectionStart); at.onCaret(e.currentTarget.value, e.currentTarget.selectionStart); }}
          onKeyDown={onKey}
          onFocus={() => { p.onTyping(!!draft); if (Date.now() < menuBack.current) setSlashOn(true); }}
          onBlur={() => { if (!windowLeft()) { p.onTyping(false); setSlashOn(false); if (token) setMentionShut(token.start); at.close(); } }}
          onInput={() => p.onTyping(true)}
          onPaste={onPaste}
        />
        {p.onAddFiles && <input
          ref={fileRef}
          className={s.attFile}
          type="file"
          multiple
          tabIndex={-1}
          aria-hidden="true"
          onChange={(e) => {
            const files = [...(e.target.files ?? [])];
            // Cleared so the same file can be picked again after it is removed.
            e.target.value = '';
            p.onAddFiles?.(files);
          }}
        />}
        {show.inputs}
        {live ? (
          <div ref={rowRef} className={cx(s.actionRow, s.actionLive)} onFocus={onRowFocus} onBlur={onRowBlur}>
            {p.talk}
            {/* After Talk's own controls, which take the keyboard as it begins. */}
            {p.addOff !== undefined && plus}
            {(counter || p.sendWhy || armed) && (
              <span className={s.actionEnd}>
                {armed && (
                  <span className={cx(s.autoWrap, s.autoArmed)}>
                    {t('agent.auto')}
                    <span className={s.autoOn}>{t('agent.autoOn')}</span>
                  </span>
                )}
                {p.sendWhy && <span className={s.counter}>{p.sendWhy}</span>}
                {counter}
              </span>
            )}
          </div>
        ) : <div ref={rowRef} className={s.actionRow} data-box-row={p.deck ? undefined : ''} data-deck-row={p.deck ? '' : undefined} onFocus={onRowFocus} onBlur={onRowBlur}>
          {!compact && <span data-box-start={p.deck ? undefined : ''} className={cx(s.actionStart, p.tools !== undefined && !p.auto && s.actionFit)}>
            {p.deck ? <span className={s.deckAdd}>{plus}{clock && <span className={s.deckBefore} data-box-before="">{clock}</span>}</span> : <>{plus}{clock}</>}
            {p.slash && !p.deck && (
              <IconButton
                icon="slash"
                data-slash=""
                size="sm"
                label={t('agent.slash')}
                description={composerPlain(draft) === '' ? undefined : t('agent.slashEmptyOnly')}
                isDisabled={composerPlain(draft) !== ''}
                onPress={openSlash}
              />
            )}
            {p.auto && (
              <span className={cx(s.autoWrap, armed && s.autoArmed)}>
                <Switch className={s.autoChip} label={t('agent.auto')} isSelected={armed} isDisabled={p.auto.busy} onChange={(v) => p.auto?.onChange(v)} />
                {armed && <span className={s.autoOn}>{t('agent.autoOn')}</span>}
                {p.auto.shown === null && <span className={s.autoOn}>{t('agent.autoNotKnown')}</span>}
              </span>
            )}
            {p.deck
              ? <span className={s.deckTools} data-deck-tools="">{offered && <button type="button" className={s.deckTab} tabIndex={-1} aria-label={offered} onClick={() => { p.setDraft(offered); inputRef.current?.focus({ preventScroll: true }); }}><span className={s.deckKey}>{t('agent.tab')}</span><span className={s.deckTap}>{t('agent.use')}</span></button>}{p.tools}</span>
              : p.tools}
          </span>}
          <span className={s.actionEnd} data-box-end="">
            {compact && <IconButton icon="dots" more label={kt('action.more')} aria-expanded={false} onPress={() => setTools('opened')} />}
            {!compact && counter}
            {!compact && p.stop && <Button variant="secondary" chip={false} icon="stop" busy={p.stop.busy} onPress={p.stop.onPress}>{t('agent.stop')}</Button>}
            {later && !(p.deck && p.folded) && (
              <Button variant="secondary" chip={false} {...(p.deck ? { icon: 'clock' as const } : {})} isDisabled={later.isDisabled} aria-keyshortcuts="Alt+Enter" onPress={onLater}>{later.label}</Button>
            )}
            {!compact && !p.deck && p.slash && !slashShown && !mentionShown && !counter && !sendProps.isDisabled && sendProps.shortcut && (
              <Shortcut keys={sendProps.shortcut} className={s.sendHint} aria-hidden />
            )}
            {!compact && p.mic}
            {/* In the deck the other ways to send stand before Send, so that it does not move as they come. */}
            {p.deck && ways}
            {p.deck && p.sendWord && draft !== ''
              ? <Button variant={sendProps.variant} chip={false} icon="arrow-up" literal aria-label={sendProps.label} aria-keyshortcuts="Enter" isDisabled={sendOff} disabledReason={sendProps.description} onPress={sendProps.onPress}>{p.sendWord}</Button>
              : <IconButton {...sendProps} />}
            {!p.deck && ways}
          </span>
        </div>}
        {p.below}
        {p.before && <span aria-live="polite" className={before.spoken}>{walk.on ? bt('walk') : ''}</span>}
      </div>
      {shot.dialog}
      {show.dialog}
    </div>
  );
}
