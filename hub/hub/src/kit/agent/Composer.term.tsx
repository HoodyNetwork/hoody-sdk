// Composer.term: the message box of a chat in a terminal. Same props and host rules as the web composer (the host says
// whether the draft can go, every note and label are the host's; nothing sends itself; the "/" and "@" menus; Stop; the
// approval switch; the send menu; Talk's slots), with the key rule a terminal can keep (prim/Compose.ts):
//
//   Enter sends · Alt+Enter or Ctrl+J is a new line · Shift+Enter is a new line only where the terminal reports it
//   (kitty keyboard protocol); a plain xterm sends Shift+Enter as Enter, so the hint names Alt+Enter.
//   Esc closes a menu, then (with onEmptyEscape) leaves an empty draft. PgUp / PgDn scroll the conversation, or an open
//   menu that has rows.
//
// Files: a terminal has no file dialog and no clipboard images. A file is attached by its path: paste or type it into the
// "Attach a file" line (+). Images attach the same way (by path). Pasting an image itself is not possible: a terminal
// pastes text. Every paste goes in the box whole as text, however long, as on the web (the box scrolls past maxLines; the
// host's counter applies), a path or a dropped file's path too: a paste never attaches or reads a file. A path pasted to ask
// about it (~/.ssh/id_ed25519) must never send that file's contents on the next Enter, and a host may refuse files (New
// chat, an agent that takes none, a full list).
import { isValidElement, useCallback, useEffect, useMemo, useRef, useState, type ReactElement, type RefObject } from 'react';
import type * as Web from './Composer';
import type { ComposerProps, ComposerNote } from './Composer';
import { Box, Text } from '@term/prim';
import { Compose, Pressable, focusInk, gutterText, rowGround, useKeyScope, useFocusControl, openCommands, registerCommands, useSearchFieldPresent, type BoxRenderable, type ComposeHandle } from '@term/kit';
import { usePageShortcuts } from '../../shell/pageShortcuts';
import { addMessageBox, messageBoxChanged } from './waitingCard.pure';
import { askPlain } from '../ask';
import { TextButton } from '../controls/Link';
import { Switch } from '../forms/fields';
import { ErrorDetails } from '../states/ErrorDetails';
import { formatNumber } from '../format';
import { ActionMenu } from '../overlays/Menu';
import { useStrings } from '../strings';
import { GATE_SEND, useGateSend } from './gateSend';
import { PickComputer } from './PickComputer';
import { MentionChips } from '../mention/MentionChip';
import { mentionsIn, mentionsPacked } from '../mention/mention.pure';
import { useMentionBox, useMentionLost } from '../mention/useMentionBox';
import mentionStrings from '../mention/strings.en.json';
import { SentBefore } from '../chat/before/SentBefore';
import { useWalk } from '../chat/before/useWalk';
import { mentionAt, mentionInsert, mentionMatches, mentionSplit } from './mention';
import { slashActive, slashMatches, slashNewName, slashRunOf, slashTyped, slashWith, SLASH_BACK_MS, type SlashBack, type SlashCommand } from './slash';
import { KeyLine } from './termKeyLine';
import { pastedPaths, readLocalFile } from './localFiles';
import strings from './Conversation.strings.en.json';
import termStrings from './Composer.term.strings.en.json';

export type { ComposerAttachment, ComposerNote, ComposerProps, ComposerScreenshot } from './Composer';

const COUNTER_SHARE = 0.9;
/** Terminal composerPlain — extract the plain text of a composer draft. */
export const composerPlain: typeof Web.composerPlain = askPlain;
/** Terminal composerCount — count the text that contributes to the message limit. */
export const composerCount: typeof Web.composerCount = (plain) => [...plain].length;
/** The longest a "/" draft waits for the host's command list before it sends as typed. */
export const SLASH_HOLD_MS: typeof Web.SLASH_HOLD_MS = 4000;

/** Rows of a menu shown above the box. */
const MENU_ROWS = 8;

interface MenuRow { key: string; label: string; mark?: string | null; description?: string; hint?: string; opens?: string; why?: string }
/** A menu above the box ("/" commands, "@" files): rows, the active one inverse, an optional note. Mouse picks too. `end`: the last
 *  line's entries, a row each, always drawn; their indexes go on after the rows'. */
function InlineMenu({ label, rows, end = [], active, note, onPick }: { label: string; rows: readonly MenuRow[]; end?: readonly { key: string; label: string; quiet?: boolean }[]; active: number; note: string | null; onPick: (i: number) => void }): ReactElement {
  const start = Math.max(0, Math.min(Math.min(active, rows.length - 1) - Math.floor(MENU_ROWS / 2), rows.length - MENU_ROWS));
  const shown = rows.slice(start, start + MENU_ROWS);
  return (
    <Box dir="column" border borderColour="lineStrong" title={' ' + label + ' '} padX={1} shrink={0} sem={{ role: 'listbox', name: label }}>
      {note ? <Text colour="muted">{note}</Text> : null}
      {shown.map((r, j) => {
        const i = start + j;
        const on = i === active;
        return (
          <Box key={r.key} dir="row" gap={1} onPress={() => onPick(i)} {...rowGround({ cursor: on, focused: true })} sem={{ role: 'option', name: r.label, selected: on }}>
            <Text bold={on} shrink={0}><Text colour="focus">{gutterText(on ? 'cursor' : 'none')}</Text>{' ' + r.label + (r.hint ? ' ' + r.hint : '')}</Text>
            {r.mark ? <Text colour="warn" shrink={0}>{r.mark}</Text> : null}
            {/* One line a row: what the mark means goes before what the command does. */}
            {r.why || r.description ? <Text colour="muted" truncate grow={1}>{r.why ?? r.description}</Text> : null}
            {r.opens ? <Text colour="faint" shrink={0}>{r.opens}</Text> : null}
          </Box>
        );
      })}
      {rows.length > MENU_ROWS ? <Text colour="faint">{`${start + 1}-${start + shown.length} / ${rows.length}`}</Text> : null}
      {end.map((e, j) => {
        const i = rows.length + j;
        const on = i === active;
        return (
          <Box key={'end ' + e.key} dir="row" onPress={() => onPick(i)} {...rowGround({ cursor: on, focused: true })} sem={{ role: 'option', name: e.label, selected: on }}>
            <Text bold={on} truncate {...(e.quiet && !on ? { colour: 'muted' as const } : {})}><Text colour="focus">{gutterText(on ? 'cursor' : 'none')}</Text>{(e.quiet ? '   ' : ' + ') + e.label}</Text>
          </Box>
        );
      })}
    </Box>
  );
}

/** A small button of the action row: `[label]`, on the focus plate while focused (focusInk), faint when it cannot act. */
function RowButton({ label, onPress, disabled, busy, primary, why }: { label: string; onPress: () => void; disabled?: boolean; busy?: boolean; primary?: boolean; why?: string }): ReactElement {
  return (
    <Pressable onPress={() => { if (!disabled && !busy) onPress(); }} tabStop={!disabled || !!why} sem={{ role: 'button', name: label, disabled: !!disabled, busy: !!busy, ...(why ? { description: why } : {}) }}>
      {({ focused }) => <Text bold={primary} colour={disabled ? 'faint' : primary ? 'acc' : 'ink'} {...focusInk(focused)}>{'[' + (busy ? '… ' : '') + label + ']'}</Text>}
    </Pressable>
  );
}

/** `ranHost`: the draft named a host command and the host carried it out, so nothing is sent. */
function Notes({ notes, hold, ranHost, maySend }: { notes: readonly ComposerNote[]; hold: string | null; ranHost: () => boolean; maySend: () => boolean }): ReactElement {
  return (
    <>
      {notes.map((x) => (
        <Box key={x.key} dir="row" gapX={1} wrap shrink={0}>
          {typeof x.text === 'string'
            ? <Text colour={x.warn ? 'warn' : 'muted'}>{(x.warn ? '! ' : '') + x.text}</Text>
            : <Box dir="column">{x.text.map((l, i) => <Text key={i} colour={x.warn ? 'warn' : 'muted'}>{l}</Text>)}</Box>}
          {x.error === undefined || x.error === null ? null : <ErrorDetails error={x.error} mode="button" />}
          {x.end}
          {x.pick !== undefined && <PickComputer id={x.pick} />}
          {/* Send it now waits while Send does for the "/" list. */}
          {x.sends ? (
            <TextButton literal isDisabled={!!x.sends.isDisabled || hold !== null} disabledReason={hold ?? undefined}
              onPress={() => { if (hold === null && !x.sends?.isDisabled && !ranHost() && maySend()) x.sends?.onPress(); }}>{x.sends.label}</TextButton>
          ) : null}
        </Box>
      ))}
    </>
  );
}

/** Terminal Composer — collect a message and its attachments and expose the available send actions. */
export const Composer: typeof Web.Composer = (p: ComposerProps) => {
  const t = useStrings(strings);
  const tt = useStrings(termStrings);
  const { draft } = p;
  const walk = useWalk(p.before, draft, p.setDraft);
  const ed =useRef<ComposeHandle | null>(null);
  const [focused, setFocused] = useState(false);
  /** The rows the key line took when it was last drawn, and in which chat (`keepPlace`); null before the box ever had the focus. */
  const [kept, setKept] = useState<{ of: string; rows: number } | null>(null);
  const place = p.keepPlace;
  /** Reads of files by path still out: nothing is sent meanwhile, or the message would go without its file. */
  const readsOut = useRef(0);
  /** The same, as drawn: Send is off meanwhile and says why. */
  const [readingFiles, setReadingFiles] = useState(false);
  /** The chat this composer writes to, as the host's pictures know it: a file asked for in another chat adds nothing here. */
  const chat = p.screenshot?.chat ?? (p.show ? p.show.chat : undefined);
  const chatNow = useRef(chat);
  chatNow.current = chat;
  const gateSend = useGateSend({ gateId: p.gateId, onHeld: p.onGateHeld, writing: () => ed.current?.focused === true || focused || draft !== '' || p.attachments.length > 0 || p.notes.some((x) => x.sends !== undefined), separateMs: GATE_SEND.heldKeyMs });
  const maySend = useCallback((repeat?: boolean): boolean => readsOut.current === 0 && gateSend(repeat), [gateSend]);
  /** The key before this send came from a key held down, where the terminal says so. */
  const repeated = useRef(false);
  // 'input' listeners a host put on the handle (the dock's draft claim): told on every edit the person makes here
  // (typing, deleting, a paste into the text), never on a value the host writes, as a textarea's input event.
  const inputs = useRef(new Set<() => void>());
  const edited = (): void => { for (const fn of [...inputs.current]) fn(); };
  // The host's ref: a textarea-shaped handle (focus, blur, caret, input listeners), so hosts that focus, place the caret
  // or listen for edits keep working.
  useEffect(() => {
    const shim = {
      focus: () => ed.current?.focus(),
      blur: () => ed.current?.blur(),
      setSelectionRange: (a: number) => ed.current?.setCaret(a),
      get selectionStart() { return ed.current?.caret() ?? 0; },
      get selectionEnd() { return ed.current?.caret() ?? 0; },
      get value() { return draft; },
      scrollIntoView: () => {},
      addEventListener: (type: string, fn: () => void) => { if (type === 'input') inputs.current.add(fn); },
      removeEventListener: (type: string, fn: () => void) => { if (type === 'input') inputs.current.delete(fn); },
    };
    (p.inputRef as RefObject<unknown> as { current: unknown }).current = shim;
  });
  // A waiting card in this chat sends the keyboard here and takes it back from the empty box (GateCard.term.tsx).
  const { scope: boxScope } = useKeyScope();
  const boxNode = useRef<BoxRenderable | null>(null);
  const boxText = useRef('');
  boxText.current = draft !== '' ? draft : p.attachments.length > 0 || p.notes.length > 0 ? '+' : '';
  useEffect(() => addMessageBox({
    scope: boxScope, node: () => boxNode.current, focused: () => ed.current?.focused === true, focus: () => ed.current?.focus(), text: () => boxText.current,
  }), [boxScope]);
  useEffect(messageBoxChanged, [focused, draft, p.attachments.length, p.notes.length]);
  // What "@" names goes with the message, and counts.
  const named = p.mentions?.known;
  const n = composerCount(named && named.size > 0 ? mentionsPacked(composerPlain(draft), mentionsIn(draft, named)) : composerPlain(draft));
  const over = n > p.max;
  // "/" menu
  const [slashOn, setSlashOn] = useState(false);
  // The row the person chose; null while they chose none (slashActive says which one Enter takes then).
  const [slashAt, setSlashAt] = useState<number | null>(null);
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
  const slashRows = matches.map((c) => ({ key: c.name, label: t('agent.slashName', { name: c.name }), mark: c.mark ?? (c.untrusted ? t('agent.slashUntrusted') : null), description: c.description, ...(c.hint ? { hint: c.hint } : {}), ...(c.opens ? { opens: c.opens } : {}), ...(c.why ? { why: c.why } : {}) }));
  const slashEnds = query === null ? [] : ends.map((e) => ({ key: e.key, label: e.label(endText), ...(e.quiet ? { quiet: true } : {}) }));
  const declined = useRef<string | null>(null);
  const pick = (c: SlashCommand) => {
    const name = t('agent.slashName', { name: c.name });
    if (c.run && !c.hint) {
      if (c.run('') !== false) p.setDraft('');
      else { declined.current = name; p.setDraft(name); }
    } else p.setDraft(name + ' ');
    setSlashOn(false);
    ed.current?.focus();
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
    ed.current?.focus();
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
  // "@" menu
  const [caret, setCaret] = useState(draft.length);
  const [mentionShut, setMentionShut] = useState<number | null>(null);
  const [mentionIdx, setMentionIdx] = useState(0);
  const pendingCaret = useRef<number | null>(null);
  // The effect below puts the caret there, once the editor holds the new draft.
  const field = useMemo(() => ({ focus: () => ed.current?.focus(), caretTo: (to: number) => { pendingCaret.current = to; }, caret: () => ed.current?.caret() ?? null }), []);
  const across = useMentionBox({ host: p.mentions, draft, setDraft: p.setDraft, blocked: slashShown || isValidElement(p.talk), field });
  const token = p.mention && !p.mentions && !slashShown && !isValidElement(p.talk) ? mentionAt(draft, Math.min(caret, draft.length)) : null;
  const mentionShown = token !== null && token.start !== mentionShut;
  const split = mentionShown ? mentionSplit(token.query) : null;
  const inside = split !== null && split !== 'outside' ? split : null;
  const wantDir = inside ? inside.dir : null;
  const want = p.mention?.want;
  useEffect(() => { want?.(wantDir); }, [want, wantDir]);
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
    let end = caret + (/^\S*/u.exec(draft.slice(caret))?.[0].length ?? 0);
    if (ins.text.endsWith(' ') && draft[end] === ' ') end += 1;
    const at = token.start + ins.text.length;
    pendingCaret.current = at;
    setCaret(at);
    setMentionIdx(0);
    setMentionShut(ins.open ? null : token.start);
    p.setDraft(draft.slice(0, token.start) + ins.text + draft.slice(end));
    ed.current?.focus();
  };
  // A pick places the caret after what it wrote, once the editor holds the new draft.
  useEffect(() => {
    const at = pendingCaret.current;
    if (at === null) return;
    pendingCaret.current = null;
    ed.current?.setCaret(at);
  });
  // `text`: what the editor holds then, which can be ahead of the last drawn draft.
  const onCaret = (at: number, text: string) => {
    if (pendingCaret.current !== null) return;
    setCaret(at);
    across.onCaret(text, at);
    const tk = mentionAt(text, at);
    if (mentionShut !== null && (!tk || tk.start !== mentionShut)) setMentionShut(null);
  };
  const onDraft = (v: string) => {
    if (p.slash && composerPlain(draft) === '' && slashTyped(p.slash, composerPlain(v)) !== null) { setSlashOn(true); setSlashAt(null); p.slash.open?.(); }
    else if (slashOn && (!p.slash || slashTyped(p.slash, composerPlain(v)) === null)) setSlashOn(false);
    else if (slashOn) setSlashAt(null);
    setMentionIdx(0);
    p.onTyping(true);
    p.setDraft(v);
    edited();
  };
  const openSlash = () => {
    if (composerPlain(draft) !== '') return;
    p.setDraft('/');
    setSlashOn(true);
    setSlashAt(null);
    p.slash?.open?.();
    ed.current?.focus();
  };
  // `/` pressed outside a field, with no search field on the screen: the button's own list (term/prim/searchPresence). With words in
  // the box the list cannot open (the button says so): the keyboard goes to them.
  const fc = useFocusControl();
  const slashKey = useRef(openSlash);
  slashKey.current = openSlash;
  const hasSlash = !!p.slash;
  useEffect(() => {
    if (!hasSlash) return undefined;
    return registerCommands({ open: () => {
      ed.current?.focus();
      if (!fc.inField()) return false;
      slashKey.current();
      return true;
    } });
  }, [hasSlash, fc]);
  // While "/ Search" stands on the screen `/` is the search's, so the button names a key of its own: one key never promises two things.
  // With the keyboard in the box `:` is text, so no key is named then; its two cells stay, and nothing beside it moves.
  const searchShown = useSearchFieldPresent();
  const slashSign = !searchShown ? '/ ' : focused ? '' : ': ';
  usePageShortcuts([{ key: ':', label: t('agent.slash'), enabled: hasSlash && searchShown, run: () => { openCommands(); } }]);
  const hostCmd = p.slash ? slashRunOf(p.slash.items, composerPlain(draft)) : null;
  // A draft that starts with "/" waits while the host still reads its list (it may name a command that is not text for
  // the agent), for SLASH_HOLD_MS at most; then it sends as typed. The read starts for any such draft, typed or not.
  const slashDraft = !!p.slash && composerPlain(draft).startsWith('/');
  const waitList = slashDraft && !hostCmd && !!p.slash?.reading;
  const [holdOver, setHoldOver] = useState(false);
  useEffect(() => {
    if (!waitList) { setHoldOver(false); return; }
    const id = setTimeout(() => setHoldOver(true), SLASH_HOLD_MS);
    return () => clearTimeout(id);
  }, [waitList]);
  const listHold = waitList && !holdOver;
  // A command the host carries out needs no file, so it never waits for one.
  const fileHold = readingFiles && !hostCmd;
  const holdWhy = listHold ? t('agent.slashHold') : fileHold ? tt('file.reading') : null;
  const openList = p.slash?.open;
  useEffect(() => { if (slashDraft) openList?.(); }, [slashDraft, openList]);
  /** The draft names a host command and the host carried it out: nothing goes to the agent. */
  const ranHost = (): boolean => {
    if (!hostCmd || hostCmd.cmd.run?.(hostCmd.args) === false) return false;
    p.setDraft('');
    setSlashOn(false);
    ed.current?.focus();
    return true;
  };
  // The other ways to send (the Send menu, a note's Send it now) go by the same rules as Send: a host command is carried out,
  // never sent as text, and a "/" draft waits for the list.
  const sendMenu = p.sendMenu?.map((i) => (holdWhy !== null ? { ...i, isDisabled: true, disabledReason: holdWhy, onAction: () => {} } : { ...i, onAction: () => { if (!ranHost() && maySend()) i.onAction(); } }));
  const send = (repeat = false) => {
    if (ranHost() || listHold) return;
    if (p.canSend) { if (maySend(repeat)) p.onSend(); ed.current?.focus(); }
  };
  // Files by path.
  const [attachOpen, setAttachOpen] = useState(false);
  const [path, setPath] = useState('');
  // Opening the row moves the focus into it (the Attach button keeps it otherwise, so typing and Esc never reached the
  // field and the row stayed open); leaving it empty closes it, as Esc does.
  const pathEd = useRef<ComposeHandle | null>(null);
  useEffect(() => { if (attachOpen) pathEd.current?.focus(); }, [attachOpen]);
  const [fileNote, setFileNote] = useState<string | null>(null);
  /** Never rejects (readLocalFile answers a failed read as refused): the files that could be read. */
  const readPaths = async (paths: readonly string[]): Promise<readonly File[]> => {
    const files: File[] = [];
    const refused: string[] = [];
    const from = chat;
    readsOut.current++;
    setReadingFiles(true);
    try {
      for (const x of paths) {
        const r = await readLocalFile(x, p.pathMax);
        if (r.k === 'file') files.push(r.file);
        // A host that holds Send back for a file that is missing says it above the box; it is told before this read ends, so that
        // nothing goes in between.
        else if (p.onPathRefused) p.onPathRefused(x.split('/').pop() || x, tt(`file.${r.why}`, { path: x }));
        else refused.push(tt(`file.${r.why}`, { path: x }));
      }
      if (chatNow.current === from) setFileNote(refused.length ? refused.join(' ') : null);
      return files;
    } finally {
      readsOut.current--;
      if (readsOut.current === 0) setReadingFiles(false);
    }
  };
  // The host gets the read itself, at the press: the files belong to that draft, also when this box is gone before the disk answers.
  const attachPaths = (paths: readonly string[]) => { if (p.onAddFiles && paths.length > 0) p.onAddFiles(readPaths(paths)); };
  /** PgUp / PgDn in an open menu: a menu's height up or down, held at its ends; null: another key. */
  const paged = (k: { name: string; shift?: boolean; ctrl?: boolean; meta?: boolean }, at: number, n: number): number | null => {
    if ((k.name !== 'pagedown' && k.name !== 'pageup') || k.shift || k.ctrl || k.meta || n === 0) return null;
    return Math.min(n - 1, Math.max(0, at + (k.name === 'pagedown' ? MENU_ROWS : -MENU_ROWS)));
  };
  const keys = (k: { name: string; shift?: boolean; ctrl?: boolean; meta?: boolean; repeated?: boolean }): boolean => {
    repeated.current = k.repeated === true;
    // Takes the open list's row. The keypad's Enter is a key of its own in some terminals, and it sends as Enter does (Compose).
    const takes = (k.name === 'return' || k.name === 'kpenter' || k.name === 'tab') && !k.shift && !k.ctrl && !k.meta;
    if (slashShown) {
      if (k.name === 'escape') { menuBack.current = 0; setSlashOn(false); return true; }
      const to = paged(k, Math.max(active, 0), slashCount);
      if (to !== null) { setSlashAt(to); return true; }
      if ((k.name === 'down' || k.name === 'up') && !k.shift && !k.ctrl && !k.meta && slashCount > 0) {
        // From no row at all: down is the first, up the last.
        setSlashAt(k.name === 'down' ? (active + 1) % slashCount : (Math.max(active, 0) + slashCount - 1) % slashCount);
        return true;
      }
      // Tab takes a command, or the row the person went to; with nothing chosen on the last line it leaves the box as ever.
      if (takes && active >= 0 && (k.name !== 'tab' || active < matches.length || slashAt !== null)) { pickAt(active); return true; }
    }
    if (p.mentions) {
      const to = across.shown ? paged(k, across.active, across.list.entries.length) : null;
      if (to !== null) { across.setActive(to, true); return true; }
      const key = ({ return: 'Enter', kpenter: 'Enter', tab: 'Tab', escape: 'Escape', up: 'ArrowUp', down: 'ArrowDown', backspace: 'Backspace' } as Record<string, string>)[k.name];
      if (key && across.onKey({ key, shift: k.shift === true, mod: k.ctrl === true || k.meta === true, selection: false })) return true;
    }
    if (mentionShown && token) {
      if (k.name === 'escape') { setMentionShut(token.start); return true; }
      const to = paged(k, mActive, entries.length);
      if (to !== null) { setMentionIdx(to); return true; }
      if ((k.name === 'down' || k.name === 'up') && !k.shift && !k.ctrl && !k.meta && entries.length > 0) {
        setMentionIdx((mActive + (k.name === 'down' ? 1 : entries.length - 1)) % entries.length);
        return true;
      }
      if (takes && entries.length > 0) { pickMention(mActive); return true; }
    }
    const step = ({ up: 'ArrowUp', down: 'ArrowDown', escape: 'Escape' } as Record<string, string>)[k.name];
    // In a message of several lines the arrows move through its lines first.
    const at = ed.current?.caret() ?? draft.length;
    const atEdge = !(step === 'ArrowUp' ? draft.slice(0, at) : step === 'ArrowDown' ? draft.slice(at) : '').includes('\n');
    if (step && atEdge && !k.shift && !k.ctrl && !k.meta && walk.onKey(step)) return true;
    if (k.name === 'escape' && p.onEmptyEscape) {
      if (draft === '') p.onEmptyEscape();
      return true;
    }
    return false;
  };
  const armed = p.auto?.shown === true;
  const live = isValidElement(p.talk);
  const counter = n >= Math.floor(p.max * COUNTER_SHARE) ? <Text colour={over ? 'danger' : 'muted'}>{(over ? '! ' : '') + t('agent.counter', { n: formatNumber(n), max: formatNumber(p.max) })}</Text> : null;
  // More places to add files from (the host's own pickers) follow the file-by-path item in one menu.
  const plus = p.onAddFiles ? ((p.addMenu && p.addMenu.length > 0) || p.addOff
    ? <ActionMenu
        items={[
          ...(p.addOff?.cure ? [p.addOff.cure] : []),
          { id: 'upload', label: p.uploadLabel ?? tt('attach'), description: p.attachLabel ?? t('agent.attach'), ...(p.addOff ? { isDisabled: true, disabledReason: p.addOff.why } : {}), onAction: () => setAttachOpen((v) => !v) },
          ...(p.addMenu ?? []),
        ]}
        icon="plus" size="sm" placement="top start" label={t('agent.add')}
      />
    : <RowButton label={'+ ' + (p.attachLabel ?? tt('attach'))} onPress={() => setAttachOpen((v) => !v)} />) : null;
  const sendOff = (!p.canSend && !hostCmd) || listHold || fileHold;
  // "/" and "@" are named only while they open a list (an agent's pane or a Bot's chat may have neither): "/" in an empty box, "@"
  // while the "/" list is not open. The Page keys scroll what is behind only while neither list is open.
  const mt = useStrings(mentionStrings);
  const acrossRows = across.list.entries.map((e) => ({ key: e.key, label: e.name + (e.on ? ` (${e.on})` : ''), ...(e.off ? { why: e.off.way && !e.off.way.busy ? `${e.off.why} · ${mt('key.way', { label: e.off.way.label })}` : e.off.why } : e.line ? { description: e.line } : {}), ...(e.opens && !e.off ? { opens: '›' } : {}) }));
  const keyLine = <KeyLine line={[tt('keys.send'), tt('keys.newLine'), ...(p.slash && !searchShown && composerPlain(draft) === '' ? [tt('keys.commands')] : []), ...((p.mention || p.mentions) && !slashShown && !live ? [tt('keys.files')] : []), ...(slashShown || mentionShown || across.shown ? [] : [tt('keys.scroll')])].join(' · ')} />;
  const lost = useMentionLost(p.mentions, draft);
  return (
    <Box dir="column" shrink={0} {...(p.flush ? {} : { padX: 1 })}>
      <Notes notes={lost ? [...p.notes, lost] : p.notes} hold={holdWhy} ranHost={ranHost} maySend={maySend} />
      {live ? p.captions : null}
      {slashShown ? <InlineMenu label={t('agent.slashList')} rows={slashRows} end={slashEnds} active={active} note={slashNote} onPick={pickAt} /> : null}
      {mentionShown ? <InlineMenu label={t('agent.mentionList')} rows={mentionRows} active={mActive} note={mentionNote} onPick={pickMention} /> : null}
      {across.shown ? <InlineMenu label={across.list.trail.length > 0 ? across.list.trail.join('/') : mt('list')} rows={acrossRows} active={across.active} note={across.list.note} onPick={across.pick} /> : null}
      <MentionChips list={across.chips} onRemove={across.remove} />
      {p.attachments.length > 0 ? (
        <Box dir="row" gapX={2} wrap shrink={0} sem={{ role: 'list', name: t('agent.attList') }}>
          {p.attachments.map((a) => (
            <Box key={a.id} dir="row" gap={1} shrink={0}>
              <Text>{(a.kind === 'image' ? '▣ ' : '▤ ') + a.name}</Text>
              {a.meta ? <Text colour="faint">{a.meta}</Text> : null}
              <RowButton label={'× ' + tt('remove')} onPress={() => p.onRemoveAttachment(a.id)} />
            </Box>
          ))}
        </Box>
      ) : null}
      {fileNote ? <Text colour="muted">{fileNote}</Text> : null}
      <Box dir="row" border borderColour={p.flash ? 'acc' : focused ? 'focus' : 'lineStrong'} shrink={0} padX={1} boxRef={boxNode}>
        <Compose
          value={draft}
          onChange={onDraft}
          onSubmit={() => send(repeated.current)}
          placeholder={p.placeholder}
          minLines={1}
          maxLines={8}
          onKey={keys}
          onCaret={onCaret}
          handle={ed}
          onFocusChange={(f) => {
            setFocused(f);
            if (f) { p.onTyping(!!draft); if (Date.now() < menuBack.current) setSlashOn(true); }
            else { p.onTyping(false); setSlashOn(false); if (token) setMentionShut(token.start); across.close(); }
          }}
          sem={{ name: p.label ?? t('agent.composer') }}
        />
      </Box>
      {attachOpen && p.onAddFiles ? (
        <Box dir="row" gap={1} shrink={0}>
          <Text colour="muted" shrink={0}>{tt('pathLabel')}</Text>
          <Compose
            value={path}
            onChange={(v) => setPath(v.replace(/\n/g, ''))}
            onSubmit={() => { const ps = pastedPaths(path) ?? (path.trim() ? [path.trim()] : []); setPath(''); setAttachOpen(false); attachPaths(ps); ed.current?.focus(); }}
            onKey={(k) => { if (k.name === 'escape') { setAttachOpen(false); ed.current?.focus(); return true; } return false; }}
            onFocusChange={(f) => { if (!f && path.trim() === '') setAttachOpen(false); }}
            handle={pathEd}
            autoFocus
            sem={{ name: tt('pathLabel') }}
            placeholder="~/notes/plan.md"
          />
        </Box>
      ) : null}
      {live ? (
        <Box dir="row" gap={2} shrink={0}>
          {p.talk}
          {p.addOff !== undefined ? plus : null}
          {armed ? <Text colour="warn">{t('agent.auto') + ': ' + t('agent.autoOn')}</Text> : null}
          {p.sendWhy ? <Text colour="muted">{p.sendWhy}</Text> : null}
          {counter}
        </Box>
      ) : (
        // Two groups so a narrow row wraps as whole groups (a grow spacer in a wrapping row takes a line of its own).
        <Box dir="row" gapX={2} gapY={0} shrink={0} wrap justify="between">
          <Box dir="row" gapX={2} wrap shrink={1}>
          {plus}
          {p.before ? <SentBefore host={p.before} onTake={walk.take} /> : null}
          {p.slash ? (
            <Box dir="row" shrink={0}>
              <RowButton label={slashSign + t('agent.slash')} onPress={openSlash} disabled={composerPlain(draft) !== ''} why={composerPlain(draft) === '' ? undefined : t('agent.slashEmptyOnly')} />
              {slashSign === '' ? <Text>{'  '}</Text> : null}
            </Box>
          ) : null}
          {p.auto ? (
            <Box dir="row" gap={1}>
              <Switch label={t('agent.auto')} isSelected={armed} isDisabled={p.auto.busy} onChange={(v) => p.auto?.onChange(v)} />
              {p.auto.shown === null ? <Text colour="muted">{t('agent.autoNotKnown')}</Text> : null}
            </Box>
          ) : null}
          {p.tools}
          </Box>
          <Box dir="row" gapX={2} gapY={0} shrink={0} wrap align="center">
          {counter}
          {p.sendWhy ? <Text colour="muted">{p.sendWhy}</Text> : null}
          {p.stop ? <RowButton label={'■ ' + t('agent.stop')} busy={p.stop.busy} onPress={p.stop.onPress} /> : null}
          {p.mic || null}
          <RowButton label={t('agent.send') + ' ↵'} primary={!p.sendQuiet && !sendOff} disabled={sendOff} why={(holdWhy ?? p.sendWhy) || undefined} onPress={() => send()} />
          {sendMenu && sendMenu.length > 0 ? <ActionMenu items={sendMenu} icon="chevron-down" size="sm" placement="top end" label={t('agent.sendMenu')} /> : null}
          </Box>
        </Box>
      )}
      {/* Drawn while the box has the focus. With `keepPlace` as many rows as it took stay empty when the box is left: the Tab order
          goes by drawn row, so a box that moves sends Tab round between it and what stands beside it. */}
      {focused ? (place === undefined ? keyLine
        : <Box key={`keys ${place}`} dir="column" shrink={1} minWidth={0} onSize={(_, h) => { if (h > 0 && (kept?.of !== place || kept.rows !== h)) setKept({ of: place, rows: h }); }}>{keyLine}</Box>)
        : place !== undefined && kept?.of === place ? <Box key="kept" height={kept.rows} shrink={1} /> : null}
      {p.below}
    </Box>
  );
};
