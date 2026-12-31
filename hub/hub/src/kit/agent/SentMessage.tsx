// SentMessage: who wrote a block of a conversation, and a sent message as its sender reads it. A message an "Ask the
// Agent" action sent shows as its one-line request, with what went with it (the action's instructions and the page's
// context) folded under "Context sent"; opened, that is the sent text, whole and as sent, with Copy. A typed message
// shows as typed. The AI tab, the dock and the dock's first frame draw their messages with these two parts; engine-free:
// props only. The text is the person's or a page's, never markup: it is drawn as text.
import { memo, useLayoutEffect, useRef, useState } from 'react';
import { BotMark } from '../BotMark';
import { Face } from '../chat/Face';
import type { ChatProvider } from '../chat/shape';
import { senderWords } from './SentMessage.pure';
import { computerSel } from '@core';
import { Link } from '../controls/Link';
import { useLinkHost } from './linkHost';
import type { Sender } from './messageText';
import type { TalkBy } from './talkParts';
import { timerHref, timerMessage, type TimerMessage, timerWhen } from './timerMessage';
import timerStrings from './timerMessage.strings.en.json';
import { cx } from '../controls/Button';
import { Disclosure } from '../controls/Disclosure';
import { parseAskMessage, splitAskMessages } from '../ask';
import { CodeBlock } from '../data/Ids';
import { formatDateTime, formatTime } from '../format';
import { Icon } from '../icons';
import { MentionText } from '../mention/MentionChip';
import { mentionsUnpacked } from '../mention/mention.pure';
import { useStringParts, useStrings } from '../strings';
import strings from './SentMessage.strings.en.json';
import s from './SentMessage.module.css';

/** Who wrote what follows: "You" at the end edge, the Agent (as the host names it) at the start edge, the time quiet. The time is
 *  when the message was sent for "You" and when the answer was finished for the Agent; its title says which. */
export const Author = memo(function Author({ who, name, at, fallbackTime, by, face, answered = who === 'agent' }: { /** The agent's provider: its mark, as in the chat's head. */ face?: ChatProvider; fallbackTime?: string; who: Sender | 'agent'; name?: string; at?: number; /** Someone else wrote it: their name and door in place of "You". */ by?: TalkBy; /** `at` is when the answer was finished. */ answered?: boolean }) {
  const t = useStrings(strings);
  const said = senderWords(who, name);
  const label = by?.name ?? said.label, hint = by ? undefined : said.hint;
  const d = at !== undefined && at > 0 ? new Date(at) : null;
  const atEnd = by ? by.side !== 'other' : who === 'you' || who === 'viaBot';
  return (
    <p className={cx(s.author, atEnd && s.authorYou, who === 'you' && !by && s.authorSelf)} data-author={who}>
      {who === 'agent' && (face ? <Face kind="agent" provider={face} /> : <Icon name="hoody-ai" className={s.authorMark} />)}
      {who === 'bot' && <BotMark name={label} />}
      <span className={s.authorName}>{label}</span>
      {by?.door && <span className={s.authorDoor}>{by.door.icon && <Icon name={by.door.icon} size="sm" />}{by.door.label}</span>}
      {hint && <span>{hint}</span>}
      {!d && fallbackTime && <span data-visit-time="">{fallbackTime}</span>}
      {d && Number.isFinite(d.getTime()) && (
        <time className={s.authorTime} dateTime={d.toISOString()} title={t(answered ? 'sent.atAnswered' : 'sent.atSent', { when: formatDateTime(d) })}>{formatTime(d)}</time>
      )}
    </p>
  );
});

/** The Agent's name in an author row: the chat's agent when the host names it, on its computer when known. */
export function useAgentName(): (meta: { agent?: string; computer?: string } | undefined) => string {
  const t = useStrings(strings);
  return (meta) => {
    const agent = meta?.agent || t('sent.agent');
    return meta?.computer ? t('sent.agentOn', { agent, computer: meta.computer }) : agent;
  };
}

/** What stays free over a message shown from its start: a log this near its end still goes to the end (SessionView, the dock), and
 *  that move then cuts nothing. */
const START_ROOM = 24;
/** Puts the log at the start of a message whose context was opened: the words and the row that closes it stay in view over what
 *  opened. Under words longer than half the log, the row stands in its middle. */
function showStart(words: HTMLElement, row: HTMLElement): void {
  const log = words.closest<HTMLElement>('[role="log"]');
  if (!log) return;
  const start = (words.closest('[data-copy-host]') ?? words).getBoundingClientRect().top - START_ROOM;
  log.scrollTop += Math.max(start, row.getBoundingClientRect().bottom - log.clientHeight / 2) - log.getBoundingClientRect().top;
}

/** A sent message's words. `fold`: the words are cut to eight lines (a long typed message the host can open whole). */
export function SentText({ text, fold, sender }: { text: string; fold?: boolean; sender?: Sender | undefined }) {
  const timer = sender === 'system' ? timerMessage(text) : null;
  if (timer) return <TimerLine {...timer} />;
  return <>{splitAskMessages(text).map((one, i) => <SentPart key={i} text={one} fold={fold} />)}</>;
}

/** What a schedule wrote, in words, with the way to it on the chat's own computer (where its agent keeps its schedules). */
function TimerLine({ name, at }: TimerMessage) {
  const t = useStringParts(timerStrings);
  const lives = useLinkHost()?.lives;
  return <div>{t('said', { name: <Link href={timerHref(name, lives ? computerSel(lives) : undefined)}>{name}</Link>, at: timerWhen(at) })}</div>;
}

/** One message of the text: a Retry joins several, each with what went with it. */
function SentPart({ text, fold }: { text: string; fold?: boolean }) {
  const className = fold ? s.fold : undefined;
  const mark = fold ? { 'data-fold': '' } : {};
  const t = useStrings(strings);
  const said = useRef<HTMLDivElement>(null);
  const row = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  // Before the log sees that it grew: a log at its end goes to its new end then.
  useLayoutEffect(() => {
    if (open && said.current && row.current) showStart(said.current, row.current);
  }, [open]);
  const m = parseAskMessage(text);
  // What the message mentions stands in its words, as chips; the list that went with it for the agent is not shown.
  const own = m.title === null ? mentionsUnpacked(m.text) : null;
  const words = own && own.list.length > 0 ? <><MentionText words={own.words} list={own.list} />{own.rest}</> : m.text;
  if (m.title === null && m.context === null) return <div className={className} {...mark}>{words}</div>;
  const label = m.contextLabel ? t('sent.context', { what: m.contextLabel }) : t('sent.contextPlain');
  // With a title the fold holds the message as sent (instructions and context); without one the words above are the
  // message's own and the fold holds the context alone. Either way nothing that was sent is left out.
  const sent = m.title === null ? (m.context ?? '') : text;
  const went = (
    <Disclosure heading={false} title={label} className={s.context} triggerRef={row} onExpandedChange={setOpen}>
      <CodeBlock
        code={sent}
        label={m.title === null ? t('sent.contextExact') : t('sent.exact')}
        lang="plain" // reason: English text for the Agent, not a command
        wrap
        wholeWords
        maxHeight="md"
      />
    </Disclosure>
  );
  return (
    <>
      <div ref={said} className={cx(className, m.title !== null && s.request)} {...mark}>{m.title ?? words}</div>
      {/* What was open beside the chat is a line under the person's own words: by this mark the host's bubble keeps their colours. */}
      {m.title === null && m.contextLabel !== null ? <div className={s.page} data-sent-page="">{went}</div> : went}
    </>
  );
}
