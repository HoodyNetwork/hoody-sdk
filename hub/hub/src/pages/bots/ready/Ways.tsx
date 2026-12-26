// The ways from the Bots page and the New Bot drawer to the ready-made Bots. Each draws nothing while there is none to
// show, so no link leads to an empty list.
import { hostEnv } from '@core';
import { AnatomySection, Button, Drawing, PickCard, Row, TablePage, TextButton, artMorningBrief, artSiteGuard, artWebsiteBuilder, useGo, useStrings } from '@kit';
import { links } from '../links';
import { BotMark } from '../parts/BotMark';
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
  return (
    <TablePage header={{ title: t('title') }}>
      <AnatomySection id="ready-wait" title={t('title')} headless state={{ kind: 'loading', variant: 'cards', rows: 6 }} />
    </TablePage>
  );
}

/** The line at the top of New Bot, with the marks of the first few: that there are finished ones is seen, not only read. */
export function OrPickReady() {
  const t = useStrings(strings);
  const go = useGo();
  if (!readyOffered()) return null;
  // A Row, not a RowNote: in the terminal a note is text, and a press inside text cannot be drawn.
  return (
    <Row gap={2}>
      {hostEnv().browserPage === true && firstBots(shownBots()).map((b) => <BotMark key={b.id} name={b.title} size="reply" />)}
      <TextButton onPress={() => go(links.ready)}>{t('orPick')}</TextButton>
    </Row>
  );
}

/** The Bots to begin with (words.ts FIRST) in their working clothes. Only these: the Bots page does not load the other nine,
 *  which a Bot's own page has (workers.ts). */
const FIRST_ART: Readonly<Record<string, typeof artSiteGuard>> = { 'hoody/site-guard': artSiteGuard, 'hoody/morning-brief': artMorningBrief, 'hoody/website-builder': artWebsiteBuilder };

/** The picture of a pick: the Bot in its working clothes, standing still. In the terminal, or without a drawing, its mark. */
function PickMark({ bot }: { bot: ReadyBot }) {
  const art = hostEnv().browserPage === true && Object.hasOwn(FIRST_ART, bot.id) ? FIRST_ART[bot.id] : undefined;
  return art ? <Drawing art={art} /> : <BotMark name={bot.title} />;
}

/** For a person without any Bot: the ones to begin with, each a press to its page. The way to all of them is the main button
 *  right above (ReadyButton first). */
export function ReadyPicks() {
  const own = useStrings(ownStrings);
  const t = useStrings(strings);
  const go = useGo();
  const first = firstBots(shownBots());
  if (first.length === 0) return null;
  return (
    <AnatomySection id="ready-picks" title={own('picks')} state={{ kind: 'ready' }}>
      <div className={s.picks}>
        {first.map((b) => <PickCard key={b.id} title={b.title} mark={<PickMark bot={b} />} line={lineOf(b)} note={quietLine(t, own, b)} onPress={() => go(links.readyBot(b.publisher, b.slug))} />)}
      </div>
    </AnatomySection>
  );
}
