// Takes one Bot out of one Feed, asked from the Bot's own page (its chat apps say that a Bot in a Feed answers in no group
// without its owner's yes for it).
// It is a change of the Feed, so its words, its send and its read-back are the Feed's.
import { Band, ConfirmDialog, useStrings } from '@kit';
import { useState } from 'react';
import { changes, feedsNow, useChange } from '../data';
import { useHere } from '../here';
import { refusalWords } from './AboutFields';
import { ChangeOutcome } from './ChangeOutcome';
import pageStrings from '../strings.en.json';
import strings from './TakeOut.strings.en.json';

export function TakeOut({ feed, feedName, bot, botName, onClose }: { feed: string; feedName: string; bot: string; botName: string; onClose: () => void }) {
  const t = useStrings(strings);
  const p = useStrings(pageStrings);
  const here = useHere();
  const update = useChange(changes.update);
  const [reading, setReading] = useState<'now' | 'failed' | null>(null);
  const send = async (): Promise<void> => {
    setReading('now');
    // The Bots of a Feed are sent as one list: with the ones it has now, so one put in from another device meanwhile stays.
    const now = await feedsNow();
    if (!here()) return;
    setReading(now ? null : 'failed');
    if (!now) return;
    const f = now.find((x) => x.id === feed);
    // The Feed is gone, or the Bot is out of it already.
    if (!f?.bots.includes(bot)) return onClose();
    if ((await update.run({ feed, edit: { bots: f.bots.filter((b) => b !== bot) } })) !== null && here()) onClose();
  };
  const check = async (): Promise<boolean> => {
    const proved = await update.check();
    if (proved && here()) onClose();
    return proved;
  };
  return (
    <ConfirmDialog
      sign="feed"
      isOpen
      onOpenChange={(o) => { if (!o) onClose(); }}
      overlayId="feed-take-out"
      title={t('title', { bot: botName, feed: feedName })}
      body={t('body')}
      confirmLabel={t('do')}
      confirmDisabled={update.outcome === 'pending'}
      busy={reading === 'now' || update.running}
      onConfirm={() => void send()}
    >
      {reading === 'failed' ? <Band tone="danger" size="table" /* noDetails: core's fresh read gives no rejection */>{p('read.failed')}</Band>
        : update.outcome ? <ChangeOutcome change={{ ...update, check }} words={refusalWords(update.error, p)} /> : null}
    </ConfirmDialog>
  );
}
