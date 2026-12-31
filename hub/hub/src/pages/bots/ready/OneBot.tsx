// One ready-made Bot, opened from its card: what it does, one message as it would write it, and what it needs. The foot has Add, which
// opens New Bot at this Bot's form (without a server, the way to one), and the way to its own page, where everything else about it stands.
import { Button, Drawer, Tag, ThreadItem, useGo, useStrings } from '@kit';
import { ShortBase, ShortFacts, ShortForm } from '../../../kit/shortform';
import { links } from '../links';
import { AddReady } from './AddReady';
import { questionText } from './asks';
import { BotFigure } from './BotFigure';
import type { ReadyBot } from './catalogue';
import s from './Everyone.module.css';
import ownStrings from './Pages.strings.en.json';
import strings from './Ready.strings.en.json';
import { exampleOf, lineOf } from './said';
import { FIRST, messageLines, needsOthers, wayOf } from './words';

export function OneBot({ bot, onClose }: { bot: ReadyBot; onClose: () => void }) {
  const t = useStrings(strings);
  const own = useStrings(ownStrings);
  const go = useGo();
  const first = FIRST.has(bot.id);
  const untested = !bot.measured?.passed;
  const questions = bot.ask.map((q) => (q.required ? questionText(t, bot.slug, q) : `${questionText(t, bot.slug, q)} (${t('asks.optional')})`));
  return (
    <Drawer
      overlayId="bots-ready-one" resizeKey="bots-ready-one" isOpen onOpenChange={(open) => { if (!open) onClose(); }} size="sm"
      title={bot.title} figure={<BotFigure slug={bot.slug} size={64} />}
      footer={
        <ShortBase start={<Button variant="secondary" onPress={() => go(links.readyBot(bot.publisher, bot.slug))} aria-label={own('how.name', { name: bot.title })}>{own('how')}</Button>}>
          <AddReady bot={bot} short />
        </ShortBase>
      }
    >
      <ShortForm>
        <p className={s.what}>{lineOf(bot)}</p>
        {first || untested ? <div className={s.tags}>{first && <Tag>{own('first')}</Tag>}{untested && <Tag>{t('untested')}</Tag>}</div> : null}
        <ol className={s.chat}>
          <ThreadItem label={t('example')} author={bot.title} time={t('example.mark')}>{messageLines(exampleOf(bot))}</ThreadItem>
        </ol>
        <ShortFacts facts={[
          { label: own('fact.ai'), value: own(wayOf(bot) === 'asked' ? 'fact.ai.asked' : `fact.ai.${bot.aiWhenQuiet}`) },
          { label: own('fact.asks'), value: questions.length === 0 ? own('fact.asks.none') : questions },
          { label: own('fact.needs'), value: [needsOthers(bot) ? own('fact.others') : own('fact.computers', { count: bot.computers }), ...bot.signIns.map((name) => t('touch.signIn', { name }))] },
        ]} />
      </ShortForm>
    </Drawer>
  );
}
