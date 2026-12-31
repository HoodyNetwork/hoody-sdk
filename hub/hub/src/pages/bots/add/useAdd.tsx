// "+" in a Bot's message box, as a part of its own: the menu both chats share (pages/attach) under the Bot's own rules. The box puts the
// menu in and takes what comes out of it, through the one door of this folder (useFiles.tsx).
//   - "+" never goes away. When no file can be added, the menu opens all the same, says why once, and its first item is the one thing
//     that cures it (whyOff.ts): the owner switch is turned on here, by a save of its own; a conversation from before the Bot had file
//     tools is started new; an agent that is too old is brought up to date by the kit's restart; a read that failed is asked again.
//   - Every file goes as a copy: its bytes and its name. Which computer it came from is said on its chip and is in no message, since
//     others may read the conversation and an answer to an approval is looked for in it.
//   - Only computers the Bot can use are offered; the others stand in the list, greyed, with the reason (reach.ts). Right and state are
//     asked again as a file is taken, and before it is sent.
//   - A file belongs to the conversation it was chosen in, from the choice to the send (conversation.ts, DraftFile `session`).
//   - A message never goes without a file that was chosen for it. One that could not be added stands above the box, with why, until the
//     person goes on without it or chooses it again; Send waits. When the box is closed too, a notice names it as well.
//   - How many files there is room for is asked before anything is read.
import { onBump } from '@core';
import { Band, Button, ConfirmDialog, OutcomeBanner, formatBytes, showToast, useShellData, useStrings, type MenuAction } from '@kit';
import { attach, picture } from '@ask/io';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { attachStrings, useAttachSources, type AttachDialogsShown, type AttachHost } from '../../attach/links';
import { FILE_READ_MAX } from '../../files/links';
import { botReach, rereadFileCap, restartTarget, type BotView, type Computer } from '../data';
import { FILE_COUNT, FILE_MAX, allowedFile, kindCap, type LeadFiles } from '../files.logic';
import type { DraftFile, FileRefusal } from '../files.read';
import { parseBotKey } from '../logic';
import { TooOldLine } from '../parts/AgentTooOld';
import { LevelNote, type LevelSave } from '../parts/HelperThink';
import strings from '../strings.en.json';
import own from './Add.strings.en.json';
import { namesOf, nextChoice, type KeptFiles, type OpenChoice } from './boxFiles';
import { readingsOf, useConversation } from './conversation';
import { forBox, type BoxItem } from './forBox';
import { newPress, pickNamed, pickOf, placeOn, settles, type Pick } from './pick';
import { outOfReach } from './reach';
import { addOffOf, messageRoom, noteOf, readCap, rulesOf, type AddOff, type FileCap } from './whyOff';

/** What only the Bot's page knows (BotPane). */
export interface AddPage {
  /** The folder the Bot works in (useBotFolder): the windows open there. '' while not known: they open at the top. */
  folder: string;
  /** The computers as last read, with the realms each is in. */
  computers?: readonly Computer[];
  /** Asks to restart the Bot's conversation; absent where that is not possible. */
  onRestart?: () => void;
  /** The save that turns the owner switch on, its own (data.ts useSaveSettings, slot "files"), kept by the page; absent where the Bot
   *  can't be changed (its agent is too old for a checked change). */
  save?: LevelSave;
  /** Opens the Bot's Settings at a section: its file rules, or its list of computers. */
  onSettings?: (section: 'files' | 'guardrails') => void;
}

export interface AddInput {
  bot: BotView;
  botKey: string;
  /** Whether the computer's agent takes files (useFileCap), and the Bot's current conversation (useLeadFiles). */
  cap: FileCap;
  lead: LeadFiles | null;
  /** Nobody knows whether the last message arrived. */
  held: boolean;
  /** What the box holds (boxFiles useKeptFiles). */
  box: KeptFiles;
  page?: AddPage;
  /** The box takes the chosen files. It is handed them at the press, so that Send can wait; none come when their conversation was left
   *  meanwhile. What it answers ends when each of them stands in the box or was settled (`settle`). */
  onFiles: (items: Promise<readonly BoxItem[]>) => Promise<void> | void;
}

/** What became of one chosen file: it stands in the box, or `reason` says why not. `name`: as it is shown. */
export interface Settled { file: File; name: string; reason?: FileRefusal }

/** A press that gets the person out of a refusal. `asks`: one question first, what it means for the Bot. */
export interface Way { label: string; run: () => void; asks?: true; busy?: boolean }
/** The refusals a setting of the Bot lifts. */
const BY_SETTING: ReadonlySet<FileRefusal> = new Set(['type', 'kind', 'disabled', 'large', 'largeText', 'count']);

/** How long the notice of a file that was left behind stays: it names files, and is read away from the box. */
const LEFT_TOAST_MS = 12_000;

/** `open` without that choice: it stands in the box now, or has a new line of its own. */
const without = (open: readonly OpenChoice[], pick: Pick): readonly OpenChoice[] =>
  open.flatMap((x) => {
    const picks = x.picks.filter((p) => !settles(p, pick));
    return picks.length === x.picks.length ? [x] : picks.length > 0 ? [{ ...x, picks }] : [];
  });
/** `rules`: the ones it was tried under, where those are not today's. */
type NewChoice<X = OpenChoice> = X extends OpenChoice ? Omit<X, 'id' | 'rules'> & { rules?: string | null } : never;
/** The choices that go in by themselves once the Bot takes files again, or takes them under other rules. */
const liftable = (x: OpenChoice): boolean => x.k === 'off' || x.k === 'large' || (x.k === 'refused' && BY_SETTING.has(x.reason));

export function useAdd({ bot, botKey, cap, lead, held, box, page, onFiles }: AddInput) {
  const t = useStrings(strings);
  const to = useStrings(own);
  const ta = useStrings(attachStrings);
  const policy = bot.files;
  const { files, open, filesNow, setOpen } = box;
  const count = files.length;
  const off = addOffOf({ cap, policy, lead, held, count });
  const whyOf = (x: AddOff): string => (x === 'held' ? t('say.whyHeld') : t(`files.add.why.${x}`));
  const why = off === null ? '' : whyOf(off);
  const conversation = useConversation(botKey, bot.uid, bot.sessionId);
  const session = bot.sessionId ?? '';
  const live = useRef({ conversation, session, off, policy, onFiles });
  live.current = { conversation, session, off, policy, onFiles };

  const [opened, show] = useState<AttachDialogsShown | null>(null);
  const [reading, setReading] = useState(false);
  const [oldAsked, setOldAsked] = useState(false);

  const safe = useCallback((name: string): string => attach.safeName(name, t('files.unnamed')), [t]);
  /** How large a file may be once any type is taken, where that lets this one in (as far as its size is known); null where it does not. */
  const raisedBy = (x: Readonly<{ picks: readonly Pick[] }>): number | null => {
    if (!policy || policy.any_type_owner || fitsNow(x)) return null;
    const { name = '', size } = x.picks[0] ?? {};
    const more = Math.min(FILE_READ_MAX, readCap(name, { ...policy, any_type_owner: true }, FILE_READ_MAX));
    return (size ?? 0) <= more && more > readCap(name, policy, FILE_READ_MAX) ? more : null;
  };
  const textOf = (x: OpenChoice): string => {
    const names = namesOf(x);
    switch (x.k) {
      case 'refused': return t(`files.refuse.${x.reason}`, { name: names, max: formatBytes(policy ? kindCap('text', policy) : 0) });
      case 'off': return to('add.left', { names, why: whyOf(x.off) });
      case 'path': return x.text;
      case 'large': {
        // Its size is no reason any more: the box takes none now, its turn to be read is yet to end, or it was tried and could not be read.
        if (fitsNow(x)) {
          if (off !== null) return to('add.left', { names, why: whyOf(off) });
          return reading || stale(x) ? to('add.left', { names, why: t('files.reading') }) : ta('conv.add.computer.why.path', { name: names });
        }
        const words = { name: names, max: formatBytes(policy ? readCap(names, policy, FILE_READ_MAX) : 0), computer: x.computer };
        const more = raisedBy(x);
        return more === null ? to('add.large', words) : to('add.largeAny', { ...words, setting: t('files.any'), more: formatBytes(more) });
      }
      case 'left': return to('add.left', { names, why: to(`add.left.${x.why}`) });
    }
  };
  /** 'signed out': as the drafts, another account is never told what this one chose. */
  const at = useRef<'open' | 'closed' | 'signed out'>('open');
  const keep = useRef<(x: NewChoice) => void>(() => undefined);
  keep.current = (x) => {
    if (at.current === 'signed out' || x.picks.length === 0) return;
    const rules = x.k === 'off' && x.off !== 'full' ? null : x.rules ?? rulesOf(live.current.policy);
    setOpen((now) => [...x.picks.reduce(without, now), { ...x, id: nextChoice(), rules }]);
    if (at.current === 'closed') showToast({ title: to('add.left', { names: namesOf(x), why: to('add.left.gone') }), tone: 'warn' /* noDetails: nothing was sent or refused; the person left before the file was read, and the box says it again */ }, LEFT_TOAST_MS);
  };
  /** `reading` at this moment: a second press comes before anything is drawn again. */
  const readsNow = useRef(false);
  const [readings] = useState(() => readingsOf(
    (picks) => keep.current({ k: 'left', picks, why: at.current === 'open' ? 'moved' : 'gone' }),
    (going) => { readsNow.current = going > 0; setReading(going > 0); },
  ));
  /** Something is chosen here, so this box is open, and the account that is signed in now is the one that is told. */
  const begin = useCallback((picks: readonly Pick[], onLeave?: () => void) => { at.current = 'open'; return readings.begin(picks, onLeave); }, [readings]);
  const seen = useRef(conversation);
  useLayoutEffect(() => {
    if (seen.current === conversation) return;
    seen.current = conversation;
    readings.moved();
  }, [conversation, readings]);
  useLayoutEffect(() => {
    at.current = 'open';
    const stop = onBump((reason) => { if (reason !== 'switch' && reason !== 'fallback') at.current = 'signed out'; });
    return () => {
      stop();
      if (at.current === 'open') at.current = 'closed';
      readings.moved();
    };
  }, [readings]);

  /** The composer's own add path (chosen, pasted, dropped), and the windows'. A promise is a file given by its path (the terminal). */
  const take = useCallback((given: readonly File[] | Promise<readonly File[]>) => {
    const known = 'length' in given ? given : null;
    if (known?.length === 0) return;
    const { conversation: chosenIn, off: none } = live.current;
    const press = newPress();
    const pick = (f: File): Pick => pickOf(f, safe(f.name), press);
    if (none !== null && none !== 'full') {
      void Promise.resolve(given).then((all) => keep.current({ k: 'off', picks: all.map(pick), off: none }), () => undefined);
      return;
    }
    /** As many as there is room for; the rest is said and never read. Of files chosen before that are still being read nobody knows yet
     *  whether they fit: the box asks for the room again before it reads each one. */
    const fitting = (all: readonly File[]): readonly File[] => {
      const { policy: now } = live.current;
      const room = Math.max(0, (now ? messageRoom(now) : 0) - filesNow().length);
      const picks = all.map(pick);
      const over = picks.slice(room);
      keep.current(over.length === 1 ? { k: 'refused', picks: over, reason: 'count' } : { k: 'off', picks: over, off: 'full' });
      return all.slice(0, room);
    };
    const first = known && fitting(known);
    if (first?.length === 0) return;
    let going: ReturnType<typeof begin> | null = null;
    const done = live.current.onFiles(new Promise((give, fail) => {
      // Left behind, they are not waited for, however long the terminal still looks for them.
      const mine = begin(first?.map(pick) ?? [], () => give([]));
      going = mine;
      const items = (all: readonly File[]): BoxItem[] => all.map((f) => forBox(f, chosenIn));
      if (first) { give(items(first)); return; }
      Promise.resolve(given).then((all) => {
        if (!mine.left()) give(items(fitting(all)));
        // Their names were not known when the conversation was left.
        else keep.current({ k: 'left', picks: all.map(pick), why: at.current === 'open' ? 'moved' : 'gone' });
      }).catch(fail);
    }));
    // Until they stand in the box: it reads them, and may make a picture smaller, and the conversation may be left meanwhile.
    const end = (): void => { going?.end(); };
    void Promise.resolve(done).then(end, end);
  }, [begin, filesNow, safe]);
  /** The box is done with these files: each one's line goes, and one that was refused gets a new one. `under`: the rules it read them by,
   *  which may be others by now. */
  const settle = useCallback((ended: readonly Settled[], under: BotView['files']) => {
    const all = ended.map(({ file, name, reason }) => ({ pick: { ...pickOf(file, name, newPress()), name }, reason }));
    setOpen((now) => all.reduce((open, { pick }) => without(open, pick), now));
    for (const { pick, reason } of all) if (reason) keep.current({ k: 'refused', picks: [pick], reason, rules: rulesOf(under) });
  }, [setOpen]);

  const computerId = parseBotKey(botKey)?.computerId ?? '';
  const target = restartTarget(computerId);
  const { realm, own: ownComputer } = botReach(botKey);
  const folder = page?.folder ?? '';
  // By value: the address is a new object after each read of the computers.
  const place = useMemo(() => (target ? { target, cwd: folder } : null), [target?.container.id, target?.container.server_name, target?.project.id, folder]); // eslint-disable-line react-hooks/exhaustive-deps -- the ids name the computer
  const allowed = bot.allowedComputers?.join('\n') ?? null;
  const reaches = useMemo(() => ({ realm, allowed: allowed === null ? null : allowed.split('\n'), own: ownComputer }), [realm, allowed, ownComputer]);
  // The chooser lists the computers of the realm the top bar shows: said, so that one of another realm is not missed without a word.
  const oneRealm = useShellData().realmId !== 'all';
  const host = useMemo<AttachHost>(() => {
    const note = to(noteOf(policy), { max: formatBytes(policy ? readCap('', policy, 0) : 0) });
    return {
      folder: t('files.add.folder'),
      reach: (c) => { const no = c ? outOfReach(c, reaches) : 'unknown'; return no === null ? null : to(`add.reach.${no}`); },
      maxBytes: (name) => (policy ? readCap(name, policy, FILE_READ_MAX) : 0),
      note: oneRealm ? `${note} ${t('files.add.shownRealm')}` : note,
      notTaken: (name, because) => to('add.left', { names: safe(name), why: because }),
      onTooLarge: (all) => {
        for (const x of all) {
          const picks = [{ ...pickNamed(safe(x.name), newPress(), placeOn(x.computer.id, x.path)), read: x.read, size: x.size }];
          // The setting that lifts the size would not help: the Bot gets nothing from such a file.
          const unread = policy?.any_type_owner ? null : picture.unreadNamed(x.name);
          keep.current(unread ? { k: 'refused', picks, reason: unread, rules: rulesOf(policy) } : { k: 'large', picks, computer: x.computer.name, rules: rulesOf(policy) });
        }
      },
      onReading: (names, places) => {
        const press = newPress();
        const picks = names.map((name, i) => pickNamed(safe(name), press, places?.[i]));
        const mine = begin(picks);
        // The window is taken away when the Bot takes no files any more: the reason is the one "+" says now.
        return (gone) => { if (mine.end() && gone) keep.current({ k: 'off', picks, off: live.current.off ?? 'away' }); };
      },
    };
  }, [t, to, safe, reaches, policy, oneRealm, begin]);

  /** Why Send waits for the files, or undefined: one that was chosen is not settled, one belongs to another conversation, or one came from
   *  a computer that the Bot may not use now, or that does not run. */
  const sendWhy = (): string | undefined => {
    if (open.length > 0) return to('add.open');
    const earlier = files.find((f) => f.session !== undefined && f.session !== session);
    if (earlier) return to('add.earlier', { name: earlier.manifest.name });
    const held = heldBack();
    return held ? to(held.why === 'off' ? 'add.off' : 'add.noRight', { name: held.name, computer: held.computer }) : undefined;
  };
  /** The first file whose computer does not run ('off'), is not on the Bot's list ('list'), or is out of its reach for good ('realm'). */
  const heldBack = (): { why: 'off' | 'list' | 'realm'; id: string; name: string; computer: string } | undefined => {
    // Without the Bot's own computer in it the list says nothing of the others: it is not read yet.
    const list = page?.computers?.some((c) => c.id === ownComputer) ? page.computers : undefined;
    for (const { at: from, manifest: { name } } of files) {
      if (!from) continue;
      const { id, name: computer } = from.computer;
      const row = list?.find((c) => c.id === id);
      const no = list ? (row === undefined ? 'realm' : outOfReach({ id, ...(row.realmIds ? { realm_ids: [...row.realmIds] } : {}) }, reaches))
        : outOfReach({ id, realm_ids: [realm] }, reaches);
      if (no !== null) return { why: no === 'list' ? 'list' : 'realm', id, name, computer };
      if (row && row.state !== 'running') return { why: 'off', id, name, computer };
    }
    return undefined;
  };

  const { onRestart, save } = page ?? {};
  const needsUpdate = { isDisabled: true, disabledReason: t('menu.needsUpdate') };
  const cureOf = (x: AddOff): MenuAction | undefined => {
    switch (x) {
      case 'owner':
        return {
          id: 'cure', label: t('files.add.cure.owner'), icon: 'check', ...(save ? {} : needsUpdate),
          onAction: () => { if (save && !save.running) void save.run({ patch: { files: { accept_owner: true } }, uid: bot.uid, revision: bot.guardrailRevision }); },
        };
      case 'lead':
        return { id: 'cure', label: t('files.add.cure.lead'), icon: 'reload', opens: true, description: t('files.add.cure.leadWhat'), ...(onRestart ? {} : needsUpdate), onAction: () => onRestart?.() };
      case 'old':
        return { id: 'cure', label: t('files.add.cure.old'), icon: 'reload', opens: true, onAction: () => setOldAsked(true) };
      case 'unread':
      case 'away':
        return { id: 'cure', label: t('files.add.cure.again'), icon: 'reload', onAction: rereadFileCap };
      default:
        return undefined;
    }
  };

  /** These files once more, as they are: nobody chooses them again. One that was refused again gets its line anew. */
  const again = (xs: readonly OpenChoice[]): void => {
    const picks = xs.flatMap((x) => x.picks);
    const whole = picks.flatMap((p) => (p.file ? [p.file] : []));
    if (whole.length > 0) take(whole);
    const reads = picks.flatMap((p) => (p.file || !p.read || !fits(p) || !policy ? [] : [p.read(readCap(p.name, policy, FILE_READ_MAX))]));
    if (reads.length > 0) take(Promise.all(reads).then((all) => all.filter((f): f is File => f !== null)));
  };
  /** Whether a file on a computer may be read under today's rules, as far as its size is known. */
  const fits = (p: Pick): boolean => policy !== undefined && (p.size ?? 0) <= readCap(p.name, policy, FILE_READ_MAX);
  /** The same where its size is known: it is not too large. */
  const fitsNow = ({ picks: [p] }: Readonly<{ picks: readonly Pick[] }>): boolean => p !== undefined && (p.size ?? 0) > 0 && fits(p);
  // What refused them was lifted (a setting, the switch, the conversation), here or while no box was open: they go in by themselves.
  // Each is tried once under the same rules: the line remembers which ones.
  const rules = rulesOf(policy);
  const stale = (x: OpenChoice): boolean => liftable(x) && x.rules !== rules;
  const lifted = off === null ? open.filter(stale).map((x) => x.id).join() : '';
  const goIn = useRef<() => void>(() => undefined);
  goIn.current = () => {
    const all = open.filter(stale);
    // While anything is being read, a line's file may be on its way into the box already: once that is over, its line says so.
    if (off !== null || readsNow.current || all.length === 0) return;
    setOpen((now) => now.map((x) => (all.some((y) => y.id === x.id) ? { ...x, rules } : x)));
    again(all);
  };
  useEffect(() => {
    if (lifted === '' || reading) return undefined;
    // Not in the effect itself: a box that is taken away again at once has begun nothing.
    let here = true;
    queueMicrotask(() => { if (here) goIn.current(); });
    return () => { here = false; };
  }, [lifted, rules, reading]);

  /** The way out of a refusal, in its own line: what lifts it, or the same file once more. */
  const wayOf = (x: OpenChoice): Way | undefined => {
    const files = { label: to('add.way.settings'), run: () => page?.onSettings?.('files') };
    const any: Way = save ? { label: t('files.any'), asks: true, busy: save.running, run: () => void save.run({ patch: { files: { any_type_owner: true } }, uid: bot.uid, revision: bot.guardrailRevision }) } : files;
    // One press for one try: while anything is being read the file may be on its way into the box already.
    const now: Way | undefined = off === null && x.picks.some((p) => p.file ?? (p.read && fits(p)))
      ? { label: to('add.way.now'), busy: reading, run: () => { if (!readsNow.current) again([x]); } } : undefined;
    // No room: one press once there is some, and until then the setting that gives more, while it can be raised.
    const room = now ?? (off === 'full' && policy && policy.max_files_per_message < FILE_COUNT ? files : undefined);
    const cured = (): Way | undefined => {
      const cure = off === null ? undefined : cureOf(off);
      return cure && !cure.isDisabled ? { label: cure.label, run: () => cure.onAction?.() } : undefined;
    };
    const way = ((): Way | undefined => {
      // The rules are other ones by now, and the file goes in under them as soon as the box takes one: what the old ones lacked is no way out.
      if (x.k !== 'off' && stale(x)) return off === 'full' ? room : cured();
      switch (x.k) {
        case 'refused':
          return x.reason === 'type' || x.reason === 'largeText' ? (policy?.any_type_owner ? now : any) : x.reason === 'count' ? room : x.reason === 'read' ? now : BY_SETTING.has(x.reason) ? files : undefined;
        case 'large': {
          // No setting makes a file go that is over what one read gives, or over the most a Bot takes at all.
          const size = x.picks[0]?.size ?? 0;
          if (!policy || size > Math.min(FILE_READ_MAX, FILE_MAX)) return undefined;
          return raisedBy(x) !== null ? any : fitsNow(x) ? now : files;
        }
        case 'off': return x.off === 'full' ? room : cured() ?? now;
        case 'left': return now;
        case 'path': return undefined;
      }
    })();
    return way === files && !page?.onSettings ? undefined : way;
  };
  /** The way out where Send waits for a file that stands in the box (`sendWhy`): `start`, the computer to start. */
  const sendWay = (): Way | { start: string } | undefined => {
    if (open.length > 0 || files.some((f) => f.session !== undefined && f.session !== session)) return undefined;
    const held = heldBack();
    if (held?.why === 'off') return { start: held.id };
    return held?.why === 'list' && page?.onSettings ? { label: to('add.way.computers'), run: () => page.onSettings?.('guardrails') } : undefined;
  };
  /** The same where the Bot's file rules changed under the files in the box, or it takes none now. */
  const rulesWay = (): Way | undefined => {
    if (off === null || off === 'full') return page?.onSettings ? { label: to('add.way.settings'), run: () => page.onSettings?.('files') } : undefined;
    const cure = cureOf(off);
    return cure && !cure.isDisabled ? { label: cure.label, run: () => cure.onAction?.() } : undefined;
  };

  const { menu } = useAttachSources({
    words: own, chat: conversation, refused: why, notesRefused: policy && !allowedFile('markdown', policy) ? t('files.add.why.notes') : '',
    at: place, textRoom: policy ? messageRoom(policy) - count : 0, imageRoom: 0, onAddFiles: take, show,
  });

  return {
    /** For the composer: the menu's items, why nothing can be added with its cure, the first item's words, and the add path. */
    addMenu: menu, addOff: off === null ? null : { why, cure: cureOf(off) }, uploadLabel: t('files.add.device'), take, settle,
    /** The window an item opened (attach AttachDialogs), with the rules of this moment; none that was opened in another conversation. */
    shown: opened?.chat === conversation ? { ...opened, host } : null,
    /** The conversation the box writes to now, as each item names it. */
    conversation,
    /** The same as a file in the box keeps it (DraftFile `session`), at this moment. */
    sessionNow: (): string => live.current.session,
    /** Something is being read for the box, also in a window: Send waits. */
    reading,
    /** The same, at this moment. */
    readsNow: (): boolean => readsNow.current,
    sendWhy, sendWay, rulesWay,
    /** What a file's chip says under its name: `size`, and the computer it came from. */
    metaOf: (f: DraftFile, size: string): string => (f.at ? to('add.from', { size, computer: f.at.computer.name }) : size),
    /** For the terminal's box: a file given by its path that could not be taken, and the size asked before one is read. */
    pathRefused: (name: string, text: string): void => keep.current({ k: 'path', text, picks: [pickNamed(safe(name), newPress())] }),
    pathMax: host.maxBytes,
    /** The files of a message that is to be written again: other words stand in the box, or the page was loaded since. */
    missing: (names: readonly string[], reason: 'words' | 'reload'): void => keep.current({ k: 'left', picks: names.map((n) => pickNamed(safe(n), newPress())), why: reason }),
    /** For AddBands. */
    off, save, open: open.map((x) => ({ id: x.id, text: textOf(x), way: wayOf(x), goOn: to('add.without', { names: namesOf(x) }), drop: () => setOpen((now) => now.filter((y) => y.id !== x.id)) })),
    /** The person asked for the agent's update, on this computer. */
    updates: off === 'old' && oldAsked ? computerId : null,
  };
}

type AddBandsOf = { [K in 'off' | 'save' | 'updates' | 'open']: ReturnType<typeof useAdd>[K] };

/** Above the box: what a cure that was pressed says until it is over, and the files that are not settled yet, each for itself. */
export function AddBands({ of: { off, save, updates, open }, bot }: { of: AddBandsOf; bot: BotView }) {
  const t = useStrings(strings);
  const to = useStrings(own);
  const works = bot.turnRunning ? bot.name : undefined;
  const [asking, setAsking] = useState<number | null>(null);
  const [asked, setAsked] = useState(false);
  const ask = open.find((x) => x.id === asking)?.way;
  return (
    <>
      {/* Only while it is asked: a closed one would be drawn again with every row of the conversation. */}
      {ask?.asks === true && (
        <ConfirmDialog
          overlayId="bots-files-any"
          isOpen
          onOpenChange={(o) => { if (!o) setAsking(null); }}
          title={t('files.any')}
          body={t('files.anyWarning')}
          consequences={[to('add.any.stays')]}
          confirmLabel={t('files.any')}
          onConfirm={() => { setAsking(null); setAsked(true); ask.run(); }}
        />
      )}
      {asked && off !== 'owner' && save && (save.outcome === 'failed' || save.outcome === 'not_sent' || save.outcome === 'stale') && (
        <OutcomeBanner kind="failed" title={to('add.way.failed')} error={{ code: save.code, details: save.details }} />
      )}
      {updates !== null && <Band size="table"><TooOldLine computerId={updates} needs="bot_files" onReady={rereadFileCap} works={works}>{t('files.add.why.old')}</TooOldLine></Band>}
      {save && <LevelNote save={save} />}
      {save && (save.outcome === 'failed' || save.outcome === 'not_sent' || save.outcome === 'stale') && off === 'owner' && (
        <OutcomeBanner kind="failed" title={t('files.add.failed')} error={{ code: save.code, details: save.details }} />
      )}
      {open.map((x) => (
        <Band key={x.id} size="table" tone="warn" /* noDetails: nothing was sent; the words name the file and say why */ onDismiss={x.drop} closeLabel={x.goOn}
          actions={x.way ? <Button literal size="sm" variant="secondary" busy={x.way.busy} onPress={() => (x.way?.asks ? setAsking(x.id) : x.way?.run())}>{x.way.label}</Button> : undefined}>{x.text}</Band>
      ))}
    </>
  );
}
