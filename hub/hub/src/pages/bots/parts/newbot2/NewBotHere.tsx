// New Bot on the page "New" (pages/ai/new): the same form as in the window, with the same checks, sign-ins and steps of the creation
// (FromNothing), only without the window. The ready-made Bots open as they do there: the shelf, then the form of the one that was picked,
// over the page. What is typed belongs to the page: an agent's chat and a Bot begin with the same words.
import { useCore } from '@core';
import { Button, useGo, useSearchParam, useStrings } from '@kit';
import { type RefObject, useMemo, useRef, useState } from 'react';
import { links as aiLinks } from '../../../ai/links';
import { useBots, useComputers, useLinkOffer, useModels, useRealms, useShownComputer } from '../../data';
import { botLinks } from '../../links';
import { BotFigure } from '../../ready/BotFigure';
import { FromNothing, type OwnForm } from './FromNothing';
import { FromReady, type ReadyKept } from './FromReady';
import { Choose, CHOOSE } from './NewBotWindow';
import { offeredBot, onShelf } from './offered';
import strings from './strings.en.json';
import w from './window.module.css';

export interface NewBotHereProps {
  words: string;
  onWords: (words: string) => void;
  /** A Bot is being made, or a key stands there that is shown once: the page keeps this part. */
  onHold: (on: boolean) => void;
  /** What else the form held when the page showed the agent instead, for the account and realm it was filled in for. */
  form: RefObject<{ of: string; form: OwnForm } | null>;
  /** The example put into the text last, for both. */
  taken: RefObject<string>;
}

export function NewBotHere({ words, onWords, onHold, form, taken }: NewBotHereProps) {
  const t = useStrings(strings);
  const go = useGo();
  const { realm, account } = useCore();
  const of = `${account ?? ''}|${realm}`;
  const [initial] = useSearchParam('initial');
  const computersQ = useComputers();
  const botsQ = useBots();
  const realmsQ = useRealms();
  const modelsQ = useModels();
  const offerQ = useLinkOffer();
  const computers = useMemo(() => computersQ.data ?? [], [computersQ.data]);
  const shown = useShownComputer(computers);
  const [ready, setReady] = useState<string | undefined>(undefined);
  // What was answered to each of them while another one is looked at, until the window closes; and whether it stands there already.
  const answers = useRef(new Map<string, ReadyKept>());
  const [still, setStill] = useState(false);
  const close = () => {
    answers.current.clear();
    setStill(false);
    setReady(undefined);
  };
  const bot = ready === undefined ? undefined : offeredBot(ready);
  const count = onShelf().length;
  const open = (key: string, giveLink: boolean) => go(giveLink ? `${botLinks.tab(key, 'link')}&drawer=link` : botLinks.item(key));
  return (
    <>
      <FromNothing
        // Another realm is another form, as the window closes then.
        key={of}
        open onClose={() => undefined} onOpenBot={open}
        computers={computers} computersLoading={computersQ.isPending} realms={realmsQ.data ?? []} bots={botsQ.data ?? []} models={modelsQ.data ?? []}
        offer={offerQ.data} renewOffer={offerQ.refetch} {...(initial === undefined ? {} : { initialComputer: String(initial) })} {...(shown === undefined ? {} : { currentComputer: shown })}
        onWay={() => undefined} kept={form.current?.of === of ? form.current.form : null} keep={(left) => { form.current = { of, form: left }; }} still
        onPage={{
          words, onWords, onHold, taken, at: aiLinks.startBot,
          after: count > 0 ? (
            <div className={w.ready}>
              <BotFigure slug="site-guard" /><BotFigure slug="morning-brief" />
              <Button shrink wrap variant="ghost" size="sm" iconEnd="chevron-right" onPress={() => setReady(CHOOSE)}>{t('here.ready', { count })}</Button>
            </div>
          ) : null,
        }}
      />
      {bot ? <FromReady key={bot.id} bot={bot} still onClose={close} onOpenBot={(key) => open(key, false)} onOther={() => { setStill(true); setReady(CHOOSE); }} onOwn={close} kept={answers.current.get(bot.id)} keep={(form) => { answers.current.set(bot.id, form); }} />
        : ready !== undefined && <Choose still={still} onClose={close} onPick={setReady} onOwn={close} />}
    </>
  );
}
