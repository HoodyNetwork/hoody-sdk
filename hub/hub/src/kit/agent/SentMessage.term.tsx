// SentMessage.term: who wrote a block of a conversation, and a sent message as its sender reads it, in cells. "You" and
// the Agent's name are one bold line each, the time quiet after the name. A message an "Ask the Agent" action sent
// shows its one-line request, with what went with it under a closed "Context sent" row; opened, that is the sent text,
// whole and as sent, with Copy. A typed message shows as typed. Same words, same parsing (kit/ask parseAskMessage).
import { memo } from 'react';
import { botShape } from '../botShape';
import { senderWords } from './SentMessage.pure';
import type * as Web from './SentMessage';
import { Box, Text } from '@term/prim';
import { Disclosure } from '../controls/Disclosure';
import { parseAskMessage, splitAskMessages } from '../ask';
import { CodeBlock } from '../data/Ids';
import { formatTime } from '../format';
import { mentionsUnpacked } from '../mention/mention.pure';
import { useStrings } from '../strings';
import { computerSel } from '@core';
import { Link } from '../controls/Link';
import { useLinkHost } from './linkHost';
import { timerHref, timerMessage, timerSaid } from './timerMessage';
import timerStrings from './timerMessage.strings.en.json';
import strings from './SentMessage.strings.en.json';

/** The lines a folded message keeps, and the characters (the host's own rule for "long"). */
const FOLD_LINES = 8;
const FOLD_CHARS = 900;

export const Author: typeof Web.Author = memo(function Author({ who, name, at, fallbackTime, by }) {
  const said = senderWords(who, name);
  // Someone else wrote it: their name and where they wrote from, in place of "You".
  const label = by?.name ?? said.label, hint = by ? by.door?.label : said.hint;
  const d = at !== undefined && at > 0 ? new Date(at) : null;
  const time = d && Number.isFinite(d.getTime()) ? formatTime(d) : fallbackTime;
  // The people's side in blue, everyone else's quiet: the two edges of the web column.
  const people = by ? by.side !== 'other' : who === 'you' || who === 'viaBot';
  return (
    <Box dir="row" gap={1} shrink={0}>
      <Text bold colour={people ? 'blueText' : 'muted'}>{(who === 'agent' ? '✦ ' : who === 'bot' ? botShape(label)[2] + ' ' : '') + label}</Text>
      {hint ? <Text colour="muted">{hint}</Text> : null}
      {time ? <Text colour="faint">{time}</Text> : null}
    </Box>
  );
});

export const useAgentName: typeof Web.useAgentName = () => {
  const t = useStrings(strings);
  return (meta) => {
    const agent = meta?.agent || t('sent.agent');
    return meta?.computer ? t('sent.agentOn', { agent, computer: meta.computer }) : agent;
  };
};

/** The words a folded message shows: its first lines, within the character bound, marked when cut. */
function folded(text: string): string {
  const lines = text.split('\n');
  const head = lines.slice(0, FOLD_LINES).join('\n');
  const cut = [...head].slice(0, FOLD_CHARS).join('');
  return cut.length < text.length ? cut + '…' : text;
}

export const SentText: typeof Web.SentText = ({ text, fold, sender }) => {
  const timer = sender === 'system' ? timerMessage(text) : null;
  if (timer) return <TimerLine name={timer.name} text={text} />;
  return <>{splitAskMessages(text).map((one, i) => <SentPart key={i} text={one} fold={fold} />)}</>;
};

/** What a schedule wrote, in words, with the way to it under them. */
function TimerLine({ name, text }: { name: string; text: string }) {
  const t = useStrings(timerStrings);
  const lives = useLinkHost()?.lives;
  return (
    <Box dir="column" shrink={0}>
      <Text>{timerSaid(text, 'system')}</Text>
      <Link href={timerHref(name, lives ? computerSel(lives) : undefined)}>{t('open')}</Link>
    </Box>
  );
}

/** One message of the text: a Retry joins several, each with what went with it. */
const SentPart: typeof Web.SentText = ({ text, fold }) => {
  const t = useStrings(strings);
  const m = parseAskMessage(text);
  // A mention is plain text here, as it was typed; the list that went with it for the agent is not shown.
  const own = mentionsUnpacked(m.text);
  const words = m.title ?? own.words + own.rest;
  const shown = fold ? folded(words) : words;
  if (m.title === null && m.context === null) return <Text>{shown}</Text>;
  const label = m.contextLabel ? t('sent.context', { what: m.contextLabel }) : t('sent.contextPlain');
  // With a title the fold holds the message as sent; without one it holds the context alone. Nothing sent is left out.
  const sent = m.title === null ? (m.context ?? '') : text;
  return (
    <Box dir="column" shrink={0}>
      <Text bold={m.title !== null}>{shown}</Text>
      <Disclosure heading={false} title={label}>
        <CodeBlock
          code={sent}
          label={m.title === null ? t('sent.contextExact') : t('sent.exact')}
          lang="plain" // reason: English text for the Agent, not a command
          wrap
          maxHeight="md"
        />
      </Disclosure>
    </Box>
  );
};
