// The one field to start something. The words go to New chat or into the Bot's message box, where the model, the computer and what
// may be done stand in sight, and where the person sends them: nothing is started from a line that shows none of this.
import { BotMark, Button, LinkButton, PixelSign, TextField, useGo, useStrings } from '@kit';
import { PageLead } from '@kit/look';
import { useState } from 'react';
import { Pick, type PickRow } from '../../../kit/pick';
import { links as aiLinks } from '../../ai/links';
import { putDraft } from '../../ai/new/draftKeep';
import { botLinks } from '../links';
import { useJoinDraft } from '../sayDrafts';
import type { Work } from './useWork';
import strings from './start.strings.en.json';
import s from './start.module.css';

const AGENT = 'agent';

export function StartHead({ work }: { work: Work }) {
  const t = useStrings(strings);
  const go = useGo();
  const [words, setWords] = useState('');
  const [who, setWho] = useState(AGENT);
  const bot = work.bots.find((b) => b.key === who);
  const join = useJoinDraft(bot?.key ?? '', bot?.uid ?? '');
  const rows: PickRow[] = [
    { id: AGENT, name: t('field.agent'), mark: <PixelSign name="terminal" size={20} />, sign: 'terminal', note: t('field.agentNote') },
    ...work.bots.map((b): PickRow => ({
      id: b.key, name: b.name, mark: <BotMark name={b.name} size="rail" />, sign: 'bot', note: t('field.botNote'),
      ...(work.computerName(b.computerId) ? { bits: [{ text: work.computerName(b.computerId) }], flat: true } : {}),
    })),
  ];
  const start = () => {
    const text = words.trim();
    setWords('');
    if (bot) {
      if (text) join(text);
      go(botLinks.item(bot.key));
      return;
    }
    if (text) putDraft(text);
    go(aiLinks.newChat);
  };
  const waits = work.waits.length > 0;
  return (
    <PageLead
      title={t('title')}
      sign="bot"
      // "Nothing waits" only where every running computer was read.
      why={work.reading || (work.unsure && !waits) ? undefined : t(waits ? 'why.waits' : work.runs.length > 0 ? 'why.runs' : 'why.quiet')}
      action={<LinkButton href={botLinks.newBot()} variant="secondary" iconEnd="plus" chip={false}>{t('newBot')}</LinkButton>}
    >
      <div className={s.field}>
        <TextField aria-label={t('field.label')} placeholder={t('field.label')} value={words} onChange={setWords} onEnter={start} className={s.words} />
        <Pick label={t('field.who')} rows={rows} value={bot ? who : AGENT} onChange={setWho} className={s.who} />
        {/* A card that waits has the yellow button; this one stands back then. */}
        <Button variant={waits ? 'secondary' : 'primary'} onPress={start}>{t('field.go')}</Button>
      </div>
    </PageLead>
  );
}
