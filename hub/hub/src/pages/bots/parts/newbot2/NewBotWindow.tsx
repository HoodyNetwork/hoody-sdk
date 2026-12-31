// New Bot: one window, two ways to begin. Write it yourself (FromNothing), or a ready-made Bot from the shelf (Choose), which then is a
// form (FromReady). Both make the Bot with the same checks and steps as before; only one stands there at a time. Which one is in the
// address (`templateBot`), so a page that was dropped during a sign-in comes back to the same form. What was typed is kept for each of
// them while the person looks at another, until the window closes.
import { Drawer, useSearchParam, useStrings } from '@kit';
import { type ComponentProps, useEffect, useRef, useState } from 'react';
import { ShortForm } from '../../../../kit/shortform';
import { BotFigure } from '../../ready/BotFigure';
import pageStrings from '../../strings.en.json';
import { FromNothing, type OwnForm } from './FromNothing';
import { FromReady, type ReadyKept } from './FromReady';
import { offeredBot, onShelf } from './offered';
import { Shelf, StartFrom } from './parts';
import w from './window.module.css';

/** The address of "a ready-made Bot, none chosen yet". No Bot has this id: each has its publisher in it. */
export const CHOOSE = 'choose';

type Props = Omit<ComponentProps<typeof FromNothing>, 'onWay' | 'kept' | 'keep' | 'still'>;

export function NewBotWindow(props: Props) {
  const { open, onClose, onOpenBot } = props;
  const [template, setTemplate] = useSearchParam('templateBot');
  // What it was opened for (mail.ts): the next New Bot is an ordinary one.
  const [about, setAbout] = useSearchParam('for');
  const [mailbox, setMailbox] = useSearchParam('mailbox');
  const kept = useRef<OwnForm | null>(null);
  const answers = useRef(new Map<string, ReadyKept>());
  // Another sight was looked at in this opening: the window stands there and does not come in again.
  const [still, setStill] = useState(false);
  const show = (value: string | undefined) => {
    setStill(true);
    setTemplate(value, { replace: true, keepScroll: true });
  };
  useEffect(() => {
    if (open) return;
    kept.current = null;
    answers.current.clear();
    setStill(false);
    if (template !== undefined) setTemplate(undefined, { replace: true, keepScroll: true });
    if (about !== undefined) setAbout(undefined, { replace: true, keepScroll: true });
    if (mailbox !== undefined) setMailbox(undefined, { replace: true, keepScroll: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per close
  }, [open]);
  const bot = template === undefined ? undefined : offeredBot(template);
  if (open && bot)
    return (
      <FromReady key={bot.id} bot={bot} still={still} onClose={onClose} onOpenBot={(key) => onOpenBot(key, false)} onOther={() => show(CHOOSE)} onOwn={() => show(undefined)}
        kept={answers.current.get(bot.id)} keep={(form) => { answers.current.set(bot.id, form); }} />
    );
  if (open && template !== undefined && onShelf().length > 0) return <Choose still={still} onClose={onClose} onPick={show} onOwn={() => show(undefined)} />;
  return <FromNothing {...props} onWay={() => show(CHOOSE)} kept={kept.current} keep={(form) => { kept.current = form; }} still={still} />;
}

/** A ready-made Bot, and none chosen yet: the shelf. */
export function Choose({ still, onClose, onPick, onOwn }: { still: boolean; onClose: () => void; onPick: (id: string) => void; onOwn: () => void }) {
  const ts = useStrings(pageStrings);
  return (
    <Drawer
      overlayId="bots-new-bot-choose" resizeKey="bots-new-bot-choose" {...(still ? { className: w.still } : {})}
      isOpen onOpenChange={(open) => { if (!open) onClose(); }} size="sm" title={ts('newBot.title')} why={ts('newbot.intro')} figure={<BotFigure slug="plain" size={64} />}
    >
      <ShortForm>
        <StartFrom value="ready" focus={still} onChange={(way) => { if (way === 'own') onOwn(); }} />
        <Shelf onPick={onPick} />
      </ShortForm>
    </Drawer>
  );
}
