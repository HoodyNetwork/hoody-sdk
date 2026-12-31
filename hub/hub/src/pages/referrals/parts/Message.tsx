// A message that is ready to send, and the Agent for one of your own. Both carry the main link.
import { AskAgentDrawer, Button, CopyButton, SegmentedControl, useAskAgent, useStrings } from '@kit';
import chatNames from '@kit/widgets/ChatNames.strings.en.json';
import { useState } from 'react';
import s from './look.module.css';
import type { T } from './types';

type Channel = 'post' | 'chat' | 'email';

const TASK = [
  'Write three short posts that invite people to Hoody: one for X (under 280 characters), one for Discord, one as an email.',
  'Put the referral link from the context into each one, exactly as it is.',
  'Say in each that I may earn credit if they pay for a server through it.',
  'Use only facts about Hoody that you can check in its docs. Promise no discount and no price.',
  'Show me the texts. Do not publish or send anything.',
].join('\n');

export function Message({ t, link }: { t: T; link: string }) {
  const [channel, setChannel] = useState<Channel>('post');
  const chat = useStrings(chatNames);
  const message = t(`message.${channel}`);
  const question = (text: string) => ({ text, title: t('write.title'), context: `My Hoody referral link: ${link}`, contextLabel: t('write.context') });
  const ask = useAskAgent({
    askKey: `referrals:${link}`,
    subject: t('write.subject'),
    source: t('title'),
    request: { title: t('write.title'), summary: t('write.summary'), text: TASK, textKind: 'prose' },
    reads: link,
    explain: { run: (send) => send(question(TASK)) },
    tell: { label: t('write.want'), check: (want) => ({ q: question(`${TASK}\nWho it is for, and what else matters: ${want.trim()}`) }) },
  });
  return (
    <div className={s.block}>
      <div className={s.blockHead}>
        <h3 className={s.sub}>{t('message.title')}</h3>
        <SegmentedControl<Channel>
          label={t('message.choose')}
          items={[
            { id: 'post', label: t('message.x') },
            { id: 'chat', label: chat('chat.discord') },
            { id: 'email', label: t('message.mail') },
          ]}
          value={channel}
          onChange={setChannel}
          fit="content"
        />
      </div>
      <p className={s.message} aria-live="polite">{message}</p>
      <div className={s.row}>
        <CopyButton key={channel} variant="secondary" size="md" text={t('message.full', { message, link })} label={t('message.copy')} />
        <Button variant="secondary" icon="sparkle" onPress={ask.open}>{t('write.action')}</Button>
      </div>
      <AskAgentDrawer ask={ask} />
    </div>
  );
}
