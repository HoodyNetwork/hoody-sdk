// The ways from the Bots page and the New Bot drawer to the ready-made Bots. Each draws nothing while there is none to
// show, so no link leads to an empty list.
import { hostEnv } from '@core';
import { AnatomySection, Button, PickCard, Skeleton, TablePage, useGo, useStrings } from '@kit';
import { LookPage, PageLead } from '@kit/look';
import { Suspense, lazy } from 'react';
import { links } from '../links';
import { BotMark } from '../parts/BotMark';
import { onShelf } from '../parts/newbot2/offered';
import { shownBots, type ReadyBot } from './catalogue';
import ownStrings from './Pages.strings.en.json';
import s from './Ready.module.css';
import strings from './Ready.strings.en.json';
import { lineOf } from './said';
import { firstBots, quietLine } from './words';

/** Whether there is a ready-made Bot to offer. */
export const readyOffered = (): boolean => shownBots().length > 0;

/** The button to the list: quiet beside New Bot, the main offer (`first`) where there is no Bot yet. */
export function ReadyButton({ first = false }: { first?: boolean }) {
  const t = useStrings(strings);
  const go = useGo();
  if (!readyOffered()) return null;
  return <Button variant={first ? 'primary' : 'secondary'} onPress={() => go(links.ready)}>{t('title')}</Button>;
}

/** What stands at the addresses of the ready-made Bots until their code is here. */
export function ReadyWait() {
  const t = useStrings(strings);
  if (hostEnv().browserPage) return <LookPage><PageLead title={t('title')} sign="bot" /><Skeleton rows={6} /></LookPage>;
  return (
    <TablePage header={{ title: t('title') }}>
      <AnatomySection id="ready-wait" title={t('title')} headless state={{ kind: 'loading', variant: 'cards', rows: 6 }} />
    </TablePage>
  );
}

/** The picture of a pick: the Bot's figure, the same as on its card, in New Bot and on its page. In the terminal its mark. The Bots page
 *  loads the figures only where they are drawn: a person with a Bot never sees them there. */
const Figure = lazy(async () => ({ default: (await import('./BotFigure')).BotFigure }));
const PickMark = ({ bot }: { bot: ReadyBot }) => (hostEnv().browserPage === true
  ? <span className={s.figure}><Suspense fallback={null}><Figure slug={bot.slug} size={96} /></Suspense></span>
  : <BotMark name={bot.title} />);

/** For a person without any Bot: the ones to begin with, each a press to its page. The way to all of them is the main button
 *  right above (ReadyButton first). */
export function ReadyPicks() {
  const own = useStrings(ownStrings);
  const t = useStrings(strings);
  const go = useGo();
  const first = firstBots(onShelf());
  if (first.length === 0) return null;
  return (
    <AnatomySection id="ready-picks" title={own('picks')} state={{ kind: 'ready' }}>
      <div className={s.picks}>
        {first.map((b) => <PickCard key={b.id} title={b.title} mark={<PickMark bot={b} />} line={lineOf(b)} note={quietLine(t, own, b)} onPress={() => go(links.readyBot(b.publisher, b.slug))} />)}
      </div>
    </AnatomySection>
  );
}
