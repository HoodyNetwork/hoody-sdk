// The message box of AI & Bots, in a browser: what is written goes to one of the person's Bots, and that Bot's chat opens with it.
// It is the chats' own box (kit/chat), alone on the page and as wide as there: no card, no heading, no picture around it.
// Who gets it stands in the box, with its face; its arrow opens the list of Bots, the latest chats and a new chat. The choice stays
// for the next visit.
//
//   - Nothing is ever sent to somebody else than the one named. A Bot that is gone, or whose computer is off, says so with the way on,
//     and Send waits.
//   - The words are handed to the chat that opens (bots/leave.ts, the chat's own draft and queue): that one box sends them, once, and
//     keeps them until they are known to have arrived.
//   - No Bot yet: the same press opens New Bot with the words in it; they are its first message.
//   - An example fills the box, it sends nothing.
//   - "@" names a computer the chosen one may use, or a thing on it: from the first one on the whole message box stands here (kit/chat/AtBox).
//   - What stands in the box is there again after a reload of the tab (core/words.ts), until it was handed over, and still for the one
//     it was written to. It never goes by itself.
import { computerHandle, useCore, words as kept } from '@core';
import {
  attemptsOf, attemptTarget, Button, cx, IconButton, LinkButton, mentionsIn, mentionsKept, mentionsPacked, mentionsUnpacked, PixelSign, setQueued, takeBackToDraft,
  TextButton, useGo, useStrings, type MentionHost, type ShellComputer,
} from '@kit';
import { AtBox, Face } from '@kit/chat';
import nameStrings from '@kit/data/UnreadComputers.strings.en.json';
import { useShellData } from '@kit/hooks';
import { Pick, type PickRow } from '@kit/pick';
import mentionStrings from '@kit/mention/strings.en.json';
import heardStrings from '@kit/states/Heard.strings.en.json';
import { useComputerPlaces } from '@kit/thing';
import { lazy, Suspense, useEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import { links as ai, putDraft } from '../../ai/links';
import { leaveForBot, links as botLinks } from '../../bots/links';
import { links as computers } from '../../computers/links';
import { NEW_CHAT } from '../logic';
import strings from '../strings.en.json';
import { computerOfChoice, firstBot, useAnswerers, type BotAnswerer } from './answerers';
import type { AskMentionsProps, WritesTo } from './AskMentions';
import h from './home.module.css';
import s from './parts.module.css';
import { useWidgetPrefs, useWriteTo } from './useWidgetPrefs';

const EXAMPLES = ['running', 'backup', 'online'] as const;
const FIRST_MESSAGE = 4000;
/** This box among those whose words are kept over a reload: one for the account, whoever is chosen in it. */
const PLACE = 'home';

/** What "@" may name, loaded with the first "@". Its code does not arrive: there is no list, and the words go as they are. */
const AskMentions = lazy((): Promise<{ default: ComponentType<AskMentionsProps> }> => import('./AskMentions').then((m) => ({ default: m.AskMentions }), () => ({ default: NoMentions })));
function NoMentions({ onHost }: AskMentionsProps): null {
  useEffect(() => { onHost(null); }, [onHost]);
  return null;
}

/** Start, or Resume, of the computer the words wait for: the same press as in the row of computers. One that can't be started from here
 *  (it failed, or it runs and does not answer) is opened. */
function StartIt({ c }: { c: ShellComputer }) {
  const t = useStrings(strings);
  const n = useStrings(nameStrings);
  const start = useComputerPlaces()(c).find((x) => x.id === 'start');
  return start
    ? <Button size="sm" variant="ghost" aria-label={n('on', { action: start.label, name: c.name })} onPress={() => start.onPress?.()}>{start.label}</Button>
    : <LinkButton size="sm" variant="ghost" href={computers.item(computerHandle(c))}>{t('to.start', { computer: c.name })}</LinkButton>;
}

/** What a reload left: the words, and what they mention goes to this box's own. */
function wordsBack(account: string | null | undefined) {
  // What another sign-in named in this box goes first.
  mentionsKept.signIn(account ?? '');
  const back = kept.wordsKept(account, PLACE);
  if (!back) return null;
  const { words, rest } = mentionsUnpacked(back.words);
  return { ...back, words: mentionsKept.takenBack(PLACE, back.words, words + rest, '') };
}

export function AskBox({ quiet = false }: { quiet?: boolean }) {
  const t = useStrings(strings);
  const mt = useStrings(mentionStrings);
  const ht = useStrings(heardStrings);
  const go = useGo();
  const { account, realm: shown } = useCore();
  const data = useShellData();
  const { bots, chats, reading: listsRead, told, partial, unread, awaited } = useAnswerers();
  const { to, ready, keep } = useWriteTo();
  // Until the kept choice and every list are read, whoever is first now may not be the one.
  const reading = listsRead || !ready;
  const { setFlag } = useWidgetPrefs();
  const input = useRef<HTMLTextAreaElement>(null);
  const [back] = useState(() => wordsBack(account));
  const [text, setText] = useState(back?.words ?? '');
  const [whole, setWhole] = useState(text.includes('@'));
  /** What the chosen one may use of what was picked. undefined: not known yet. null: it can't be, and nothing goes but the words. */
  const [mentions, setMentions] = useState<MentionHost | null | undefined>(undefined);
  /** Who the words in the box were written to: that one gets them, whoever would be first by now, until the person chooses. */
  const [whose, setWhose] = useState(back?.to ?? null);
  const [note, setNote] = useState<'before' | 'failed' | null>(null);
  const busy = useRef(false);
  const [open, setOpen] = useState(false);
  const chosen = useRef(false);

  const first = firstBot(bots, data.computerId);
  // What the person chose counts as long as it is there, or may still come. Without a choice it is the first of those that answered: a
  // computer that takes too long, or failed, holds nobody back.
  const id = whose?.id ?? (ready ? to?.id : undefined) ?? (reading || (partial && !told) ? '' : first?.id ?? '');
  // A Bot made later under the same name is another one: the words were not written to it.
  const bot = bots.find((b) => b.id === id && !(whose?.uid && b.uid && b.uid !== whose.uid));
  const chat = chats.find((c) => c.id === id);
  const fresh = id === NEW_CHAT;
  const host = data.computers.find((c) => c.id === computerOfChoice(id));
  const off = !!host && host.running === false;
  const missing = id !== '' && !bot && !chat && !fresh;
  const waits = missing && !off && (reading || unread(id));
  // A chat is listed among the latest only: one that is not there any more may just be older, so it is chosen again.
  const gone = missing && !off && !waits;
  // The chosen one's computer does not answer: that stands in the place of its name, nobody else gets the words, and the person may choose.
  const mutely = waits && !reading && !awaited(id) && host ? ht('missing', { names: host.name }) : '';
  // Which computers there are is not known: whoever is first among these Bots may not be the first one, so the person says who.
  const asks = id === '' && !reading && partial && bots.length > 0 && whose === null;
  const none = id === '' && !reading && !asks;
  // Every computer is off or still starts: its Bots are not known, so nothing says that there are none.
  const asleep = none && data.computers.length > 0 && data.computers.every((c) => c.running === false) ? data.computers.find((c) => c.id === data.computerId) ?? data.computers[0] : undefined;
  // The computer the first Bot would come to runs and gave no answer: whether it has Bots is not known, and nothing can be made there.
  const mute = none && !asleep && bots.length === 0 ? data.computers.find((c) => c.running !== false && c.id === (data.computerId ?? data.botHosts?.[0]?.id) && data.botHosts?.some((h) => h.id === c.id) && unread(`bot:${c.id}~`)) : undefined;
  const waitsFor = off ? host : asleep ?? mute;
  const starts = waitsFor?.state === 'starting';
  const name = bot?.name ?? chat?.name ?? (fresh ? t('to.new') : whose?.name ?? to?.name ?? '');
  const put = (v: string, who: kept.WordsTo | null) => {
    const of = v.trim() === '' ? null : who;
    if (v.includes('@')) setWhole(true);
    setText(v);
    setWhose(of);
    kept.keepWords(account, PLACE, mentionsKept.leaving(PLACE, v), { to: of });
  };
  // An empty id: there was no Bot, so they are the first message of a new one. Only where every list says so.
  const uid = bot?.uid;
  const firstMessage = none && !partial;
  const named = useMemo((): kept.WordsTo | null => (id !== '' ? { id, name, uid } : firstMessage ? { id: '', name: '' } : null), [id, name, uid, firstMessage]);
  const write = (v: string) => { put(v, whose ?? named); };
  // Written while nobody was named yet: they belong to the first one the box names. Named before its list was read: its uid comes later.
  useEffect(() => {
    if ((whose && (whose.uid || !named?.uid)) || !named || text.trim() === '') return;
    setWhose(named);
    kept.keepWords(account, PLACE, mentionsKept.leaving(PLACE, text), { to: named });
  }, [whose, named, text, account]);

  const rows: PickRow[] = [
    ...bots.map((b): PickRow => ({
      id: b.id, name: b.name, mark: <Face kind="bot" name={b.name} />, sign: 'bot', group: 'bots', groupLabel: t('to.bots'),
      bits: [...(b.asks ? [{ text: t('to.asks'), tone: 'wait' as const }] : b.working ? [{ text: t('to.working'), tone: 'ok' as const }] : []), ...(b.computerName ? [{ text: b.computerName }] : [])],
    })),
    ...chats.map((c): PickRow => ({
      id: c.id, name: c.name, mark: <Face kind="agent" provider={c.provider} />, sign: 'ai', group: 'chats', groupLabel: t('to.chats'), ...(c.computerName ? { bits: [{ text: c.computerName }] } : {}),
    })),
    { id: NEW_CHAT, name: t('to.new'), mark: <PixelSign name="ai" size={20} />, sign: 'ai', group: 'new', groupLabel: t('to.other'), line: t('to.newLine') },
  ];
  const choose = (next: string) => {
    const row = rows.find((r) => r.id === next);
    if (!row) return;
    setNote(null);
    keep({ id: next, name: row.name });
    put(text, { id: next, name: row.name, uid: bots.find((b) => b.id === next)?.uid });
    chosen.current = true;
    // From the line under the box there is no list to close.
    if (!open) input.current?.focus();
  };
  // The list gives the keyboard back to its field as it closes; after a choice the words come next, so it goes on to them. A list
  // closed without one leaves it there.
  useEffect(() => {
    if (open || !chosen.current) return;
    chosen.current = false;
    const timer = setTimeout(() => input.current?.focus(), 60);
    return () => clearTimeout(timer);
  }, [open]);

  const hrefOf = (b: BotAnswerer): string =>
    shown === 'all' || shown === b.realm ? botLinks.item(b.key) : `${botLinks.item(b.key)}&open_realm=${b.realm === 'global' ? 'all' : b.realm}`;
  const words = text.trim();
  /** They go with the list of what they mention, of what the chosen one can have. */
  const out = mentions ? mentionsPacked(words, mentionsIn(words, mentions.known)) : words;
  const settles = mentions === undefined && mentionsIn(words, mentionsKept.of(PLACE)).length > 0;
  const why = off ? (starts ? t('ask.state.starting', { name: host.name }) : t('to.off', { name, computer: host.name })) : mutely ? mutely : waits || settles || (id === '' && reading) ? t('to.reading') : asks ? t('to.label') : asleep ? t(starts ? 'ask.state.starting' : 'ask.state.stopped', { name: asleep.name }) : mute ? t('ask.state.silent', { name: mute.name }) : gone ? t('to.gone', { name }) : [...out].length > FIRST_MESSAGE ? t('to.long') : '';
  /** Another box holds the words now: a reload finds them there, not here too, and neither does the way back to this page, which may
   *  have stayed loaded. */
  const handed = () => { kept.dropWords(account, PLACE); setText(''); setWhose(null); setFlag('asked'); };
  // (New Bot has limits of its own for what they name.)
  const makeBot = () => { if (words !== '') { putDraft(mentionsKept.leaving(PLACE, words)); handed(); } go(ai.startBot(data.computerId)); };
  const send = async () => {
    if (busy.current || why !== '') return;
    if (words === '') { input.current?.focus(); return; }
    if (none || fresh) {
      putDraft(out);
      handed();
      go(none ? ai.startBot(data.computerId) : ai.newChat);
      return;
    }
    if (chat) {
      const target = attemptTarget(account ?? '', chat.computer, chat.realm, chat.sid);
      // Words that stand in that chat already are the person's to finish: these join them, and nothing goes by itself.
      const alone = attemptsOf(target).draft.trim() === '';
      takeBackToDraft(target, out);
      if (alone) setQueued(target, 'on');
      handed();
      go(chat.href);
      return;
    }
    if (!bot) return;
    busy.current = true;
    try {
      const left = await leaveForBot({ account, botKey: bot.key, uid: bot.uid, asks: bot.asks, words: out });
      if (left === 'before') { setNote('before'); return; }
      handed();
      go(hrefOf(bot));
    } catch {
      setNote('failed');
    } finally {
      busy.current = false;
    }
  };

  /** An "@" where the caret stands: the list of computers and what is on them opens, as when it is typed. */
  const nameThing = () => {
    const el = input.current;
    if (!el) return;
    const at = el.selectionStart, before = text.slice(0, at);
    const sign = before === '' || /\s$/.test(before) ? '@' : ' @';
    el.focus();
    write(before + sign + text.slice(el.selectionEnd));
    setNote(null);
    requestAnimationFrame(() => { input.current?.setSelectionRange(at + sign.length, at + sign.length); });
  };

  const say = note === 'before' ? <>{t('to.before', { name })} <TextButton onPress={() => { if (bot) go(hrefOf(bot)); }}>{t('to.openChat')}</TextButton></>
    : note === 'failed' ? t('ask.startNotSent')
      : waitsFor ? <>{why}{!starts && <> <StartIt c={waitsFor} /></>}</>
        : gone ? <>{t('to.gone', { name })}{first ? <> <TextButton onPress={() => choose(first.id)}>{t('to.instead', { name: first.name })}</TextButton></> : <> <TextButton onPress={makeBot}>{t('to.goneMake')}</TextButton></>}</>
          : null;
  // (Not every list was read, or a computer is off or restarts and has no list to read: a Bot may be there after all.)
  const hint = none ? t(partial || data.computers.some((c) => c.running === false) ? 'to.hintAny' : 'to.hintNone') : fresh ? t('to.hintNew') : name && !mutely ? t('to.hint', { name }) : t('to.hintAny');
  const goes = t(none ? 'to.goNone' : fresh ? 'to.goNew' : 'to.send');
  const at = bot?.computer ?? chat?.computer ?? data.computerId ?? '';
  const place = data.chatHosts?.find((c) => c.id === at);
  // A new chat has its computer's realm where that is in one alone, else none until New chat has asked.
  const fits = shown === 'all' && place?.realms?.length === 1 ? place.realms[0] : undefined;
  const who: WritesTo = {
    ...(bot ? { bot: { key: bot.key, allowed: bot.allowed } } : {}), realm: bot?.realm ?? chat?.realm ?? fits ?? shown,
    computer: at === '' ? null : { id: at, name: place?.name ?? '', project: place?.project ?? '', server: place?.node ?? '' },
  };
  return (
    <div className={s.ask} data-ask-box="">
      <div className={s.askAlone}>
        <div>
          {/* Not MessageBox: this page's first view would load the whole chat box with it (kit/chat/PlainBox.tsx). */}
          <AtBox
            whole={whole} mentions={mentions} onFailed={() => { setMentions(null); }}
            draft={text} setDraft={(v) => { write(v); setNote(null); }} inputRef={input} placeholder={hint} label={hint} max={FIRST_MESSAGE}
            canSend={why === '' && words !== ''} onSend={() => { void send(); }} sendWhy={why} sendQuiet={quiet || why !== ''}
            sendLabel={goes} {...(none || fresh ? { sendWord: goes } : {})}
            lead={(
              <>
                <IconButton icon="at" size="sm" label={mt('at')} onPress={nameThing} />
                {(!none || bots.length > 0) && (
                  <Pick
                    label={t('to.label')} size="toolbar" className={h.to} rows={rows} recent={[]} value={missing ? undefined : id || undefined} onChange={choose} onOpenChange={setOpen}
                    placeholder={mutely || name || t(none ? 'to.goneMake' : asks ? 'to.label' : 'to.reading')} searchPlaceholder={t('to.search')}
                  />
                )}
              </>
            )}
          />
          {whole && <Suspense fallback={null}><AskMentions who={who} place={PLACE} onHost={setMentions} /></Suspense>}
        </div>
        {/* Nobody could answer them while the computer is off or silent. */}
        {!waitsFor && (
          <ul className={cx(s.chips, s.heroIdeas)} aria-label={t('ask.chips')} data-ask-ideas="">
            {EXAMPLES.map((x) => (
              <li key={x}>
                <Button variant="ghost" size="sm" wrap className={s.ideaButton} onPress={() => { write(t(`ask.chip.${x}.p`)); input.current?.focus(); }}>{t(`to.example.${x}`)}</Button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <p className={cx(s.askNote, say === null && s.askNoteEmpty)} role="status">{say}</p>{/* reason: an always-mounted live region for what became of the press */}
    </div>
  );
}
