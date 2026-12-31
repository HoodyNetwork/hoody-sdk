// What the overview does without leaving it, loaded with the first press: the answer to one waiting Bot or chat under its line, and Stop
// for one that works. Both read the work of all Bots and chats themselves (useWork.ts), as this page does.
import { Skeleton, useGo, useStrings } from '@kit';
import { useEffect, useState } from 'react';
import { botLinks } from '../links';
import { Answer } from './Answer';
import { StopAsk } from './Stop';
import { useWork, type WorkItem } from './useWork';
import strings from './start.strings.en.json';
import s from './start.module.css';

/** `who`: a Bot's key, or a chat's realm and number ("realm/number"), as the overview knows them. `on`: the chat's
 *  computer; a copied computer has the chats of the first one under the same ids. */
const isOne = (x: WorkItem, who: string, on?: string): boolean =>
  x.bot?.key === who || (!!x.chat && `${x.chat.realm}/${x.chat.sid}` === who && (!on || !x.chat.computer || x.chat.computer === on));

export function AnswerHere({ who, on }: { who: string; on?: string | undefined }) {
  const t = useStrings(strings);
  const work = useWork();
  const now = work.waits.find((x) => isOne(x, who, on));
  // The answered one stays with what was decided, as long as its line does.
  const [met, setMet] = useState<WorkItem>();
  if (!met && now) setMet(now);
  return (
    <>
      {work.readers}
      <div className={s.answer} data-here="">
        {met ? <Answer item={met} here={!!now} work={work} /> : work.reading ? <Skeleton rows={3} /> : <p className={s.quiet}>{t('waits.chatUnread')}</p>}
      </div>
    </>
  );
}

export function StopHere({ who, on, onClose }: { who: string; on?: string | undefined; onClose: () => void }) {
  const go = useGo();
  const work = useWork();
  const now = work.runs.find((x) => isOne(x, who, on));
  const [met, setMet] = useState<WorkItem>();
  if (!met && now) setMet(now);
  // Only its agents run: each of them has its own Stop, on the Bot's page.
  const agents = met?.bot && met.bot.status !== 'working' ? met.bot.key : undefined;
  const over = !met && !work.reading;
  useEffect(() => {
    if (agents) go(botLinks.tab(agents, 'work'));
    if (agents || over) onClose();
  }, [agents, over, go, onClose]);
  return <>{work.readers}{met && !agents && <StopAsk item={met} work={work} onClose={onClose} />}</>;
}
