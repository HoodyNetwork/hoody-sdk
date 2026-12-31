// The same box, for one of the computer's Bots: its chat opens with the words and sends them, once (bots/leave.ts). A Bot has its own
// model and its own realm, so the box asks for neither. The words are the ones of the agent's box: who gets them can change while they stand.
import { useCore } from '@core';
import { TextButton, useGo, useStrings, type MentionHost } from '@kit';
import { MessageBox } from '@kit/chat';
import { AskFrame } from '@kit/chat/AskFrame';
import { Suspense, useEffect, useRef, useState, type RefObject } from 'react';
import { useBoxFiles } from '../attach/links';
import { BotMentions, leaveForBot, links as botLinks } from '../bots/links';
import { mentionsOfDraft, withMentions } from '../mention/links';
import type { AskedThing } from './AskHere';
import { useKept } from './kept';
import strings from './strings.en.json';

const NONE = [] as const;
const STAY = () => undefined;
/** What a Bot's own box takes. */
const FIRST_MESSAGE = 4000;

export interface AskedBot {
  readonly key: string;
  readonly uid: string;
  readonly name: string;
  readonly realm: string;
  readonly asks: boolean;
  readonly allowed: readonly string[] | null;
}

export interface AskBotProps {
  about: AskedThing;
  computer: { readonly id: string; readonly name: string; readonly project: string; readonly server: string };
  examples: readonly string[];
  /** null: it was chosen, and the list of Bots is not read. Its name stands there and nothing goes yet. */
  bot: AskedBot | null;
  name: string;
  grab?: RefObject<number> | undefined;
}

/** A choice counts this long: a box that comes later (after "Run a command") doesn't take the keyboard. */
const LATELY = 2000;

/** After a choice in the title the words come next: `grab` is when it was made. The list gives the keyboard back to its field first. */
export function useGrab(grab: RefObject<number> | undefined, input: RefObject<HTMLTextAreaElement | null>): void {
  useEffect(() => {
    if (!grab || Date.now() - grab.current > LATELY) return;
    setTimeout(() => { if (grab.current !== 0 && input.current) { grab.current = 0; input.current.focus(); } }, 60);
  });
}

export function AskBot({ about, computer, examples, bot, name, grab }: AskBotProps) {
  const t = useStrings(strings);
  const go = useGo();
  const { account, realm: shown } = useCore();
  // The names of the agent's box: what was written, and what "@" named there, stands here too (AskHere).
  const thing = `${about.kind}|${computer.id}|${about.id}`, draft = `askhere|${thing}`;
  const [{ words, said }, put] = useKept(`${account ?? ''}|${thing}`);
  // undefined: not known yet. null: it can't be, and nothing goes but the words: what was picked for the agent may be out of its reach.
  const [host, setHost] = useState<MentionHost | null | undefined>(undefined);
  // What went wrong belongs to the Bot it was said of.
  const [noted, setNote] = useState<{ of: string; is: 'before' | 'notSent' } | null>(null);
  const note = noted && noted.of === bot?.key ? noted.is : null;
  // A Bot takes files in its own chat only: said when one is dropped or pasted here, and while the agent's box holds some for this thing.
  const held = useBoxFiles(`${account ?? ''}|${thing}`, '').attachments.length > 0;
  const [tried, setTried] = useState('');
  const noFiles = held || (bot !== null && tried === bot.key);
  const input = useRef<HTMLTextAreaElement>(null);
  const busy = useRef(false);
  useGrab(grab, input);

  const typed = words.trim();
  const picked = { known: mentionsOfDraft(account, draft) };
  const text = withMentions(typed, host === undefined ? picked : host);
  // What it may use of what was picked for the agent is known with its own list only.
  const reads = host === undefined && text !== typed;
  const tooLong = [...text].length > FIRST_MESSAGE;
  // Words that are on their way to the agent stand here until they arrived: they don't go to the Bot too.
  const why = said === 'out' ? t('sending') : !bot || reads ? t('botReading', { bot: name }) : tooLong ? t('tooLong') : typed === '' ? t('needWords') : '';
  const href = !bot ? '' : shown === 'all' || shown === bot.realm ? botLinks.item(bot.key) : `${botLinks.item(bot.key)}&open_realm=${bot.realm === 'global' ? 'all' : bot.realm}`;
  const write = (v: string) => { setNote(null); put((k) => ({ words: v, said: k.said === 'out' ? 'out' : null })); };
  const send = async () => {
    if (!bot || why !== '' || busy.current) return;
    busy.current = true;
    // On their way: chosen now, the agent's box does not send them too.
    put(() => ({ said: 'out' }));
    try {
      const left = await leaveForBot({ account, botKey: bot.key, uid: bot.uid, asks: bot.asks, words: text });
      if (left === 'before') { put(() => ({ said })); return setNote({ of: bot.key, is: 'before' }); }
      put((k) => ({ said: null, ...(k.words === words ? { words: '' } : {}) }));
      go(href);
    } catch {
      put(() => ({ said }));
      setNote({ of: bot.key, is: 'notSent' });
    } finally {
      busy.current = false;
    }
  };
  return (
    <>
    {bot && <Suspense fallback={null}><BotMentions botKey={bot.key} allowed={bot.allowed} computer={computer} draft={draft} onHost={setHost} /></Suspense>}
    <AskFrame
      box={(
        <MessageBox
          mentions={host ?? null}
          flush draft={words} setDraft={write} inputRef={input} placeholder={t('hintBot', { bot: name })} label={t('boxBot', { bot: name, name: about.name })} max={FIRST_MESSAGE}
          canSend={why === ''} onSend={() => { void send(); }} sendWhy={why}
          notes={noFiles ? [{ key: 'files', text: t('botFiles', { bot: name }), status: true }] : NONE}
          attachments={NONE} onAddFiles={(given) => { if (!('length' in given) || given.length > 0) setTried(bot?.key ?? ''); }} addOff={{ why: t('botFiles', { bot: name }) }} show={false} onRemoveAttachment={STAY} flash={false} onTyping={STAY}
        />
      )}
      news={note === 'before' ? <>{t('botBefore', { bot: name })} <TextButton onPress={() => go(href)}>{t('look')}</TextButton></>
        : note === 'notSent' ? t('notSent') : said === 'unknown' ? t('unknown') : tooLong ? t('tooLong') : undefined}
      say={typed !== '' || examples.length === 0 ? t(bot?.asks ? 'whereAsks' : 'whereBot', { bot: name }) : undefined}
      examples={{ label: t('tries'), list: examples.slice(0, 3), onPick: (x) => { write(x); input.current?.focus(); } }}
    />
    </>
  );
}
