// The panel beside the list: the chosen Bot at work. It stands in its working clothes beside one message it would write,
// as that message arrives in a chat, and does its one thing once when it is chosen (never with reduced motion: the kit's
// Drawing). Under it the few facts that decide, and in the panel's foot Add and the way to its own page.
// Add keeps its place from one Bot to the next: every Bot has the same three facts, and the longest message sets the
// height of the chat (Choose.module.css).
import { Button, DetailBody, DetailFooter, DetailHeader, Drawing, Facts, InfoTip, Tag, ThreadItem, useGo, useStrings } from '@kit';
import { links } from '../links';
import { BotMark } from '../parts/BotMark';
import { questionText } from './asks';
import { shownBots, type ReadyBot } from './catalogue';
import s from './Choose.module.css';
import ownStrings from './Pages.strings.en.json';
import strings from './Ready.strings.en.json';
import { exampleOf } from './said';
import { FIRST, messageLines, needsOthers, wayOf } from './words';
import { workerArt } from './workers';

export function Chosen({ bot }: { bot: ReadyBot }) {
  const t = useStrings(strings);
  const own = useStrings(ownStrings);
  const art = workerArt(bot);
  const message = (of: ReadyBot) => <ThreadItem label={t('example')} author={of.title} time={t('example.mark')}>{messageLines(exampleOf(of))}</ThreadItem>;
  const asks = own('fact.asks.some', { count: bot.ask.length });
  const first = FIRST.has(bot.id);
  const untested = !bot.measured?.passed;
  return (
    <>
      <DetailHeader
        title={bot.title}
        status={first || untested ? <>{first && <Tag>{own('first')}</Tag>}{untested && <Tag>{t('untested')}</Tag>}</> : undefined}
        ruled
      />
      <DetailBody>
        <div className={s.panel}>
          <div className={s.chat}>
            <div className={s.worker}>{art ? <Drawing key={bot.id} art={art} grain={3} play /> : <BotMark name={bot.title} size="header" />}</div>
            <div className={s.said}>
              <ol>{message(bot)}</ol>
              {shownBots().map((other) => <ol key={other.id} className={s.room} aria-hidden="true">{message(other)}</ol>)}
            </div>
          </div>
        </div>
        <Facts
          layout="spec"
          columns={1}
          label={bot.title}
          items={[
            { label: own('fact.ai'), value: own(wayOf(bot) === 'asked' ? 'fact.ai.asked' : `fact.ai.${bot.aiWhenQuiet}`) },
            {
              label: own('fact.asks'),
              value: bot.ask.length === 0 ? own('fact.asks.none') : (
                <InfoTip subject={asks} text={bot.ask.map((q) => ({ label: t(q.required ? 'asks.required' : 'asks.optional'), value: questionText(t, bot.slug, q) }))}>{asks}</InfoTip>
              ),
            },
            { label: own('fact.needs'), value: needsOthers(bot) ? own('fact.others') : own('fact.computers', { count: bot.computers }) },
          ]}
          className={s.facts}
        />
      </DetailBody>
    </>
  );
}

export function ChosenFooter({ bot }: { bot: ReadyBot }) {
  const t = useStrings(strings);
  const ts = useStrings(ownStrings);
  const go = useGo();
  const href = links.readyBot(bot.publisher, bot.slug);
  return (
    <DetailFooter>
      <Button onPress={() => go(href)} aria-label={ts('how.name', { name: bot.title })}>{ts('how')}</Button>
      <Button variant="primary" icon="plus" onPress={() => go(`${href}?drawer=add`)} aria-label={t('add.title', { name: bot.title })}>{t('add')}</Button>
    </DetailFooter>
  );
}
