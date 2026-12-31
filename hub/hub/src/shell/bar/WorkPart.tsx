// What works now, in one button and one window: first what needs the person, answered there, then what works with its Stop, then what
// finished since the last visit (now/). `?win=now` opens it, so it can be linked to.
import { Button } from 'react-aria-components';
import { PixelSign } from '@kit';
import { Lamp } from '@kit/chat/Lamp';
import { useShutTitle } from '@kit/data/ShutOut';
import { useMedia } from '@kit/media';
import { useSearchParam } from '@kit/nav';
import { useStrings } from '@kit/strings';
import { countText } from '../context';
import { useUnanswered } from '../menuWork';
import { usePageLink } from '../pageLinks';
import shell from '../strings.en.json';
import { BarWindow } from './BarWindow';
import { NowBody } from './now/NowBody';
import type { Mark } from './find/find.pure';
import { useNow, type Need } from './now/useNow';
import { useOpenFrom } from './now/useOpenFrom';
import strings from './strings.en.json';
import s from './bar.module.css';

interface Row { key: string; mark: Mark; name: string; note: string; act: string; href?: string; press?: () => void }

const markOf = (n: Need): Mark => n.kind === 'bot' ? { kind: 'bot', name: n.name, state: 'needs' } : n.kind === 'chat' ? { kind: 'agent', state: 'needs' }
  : { kind: 'sign', sign: n.kind === 'pay' ? 'wallet' : n.kind === 'notice' ? n.sign : 'computer' };

/** What waits for the person, for the search window (find/Things.tsx): the same things under the same names as in this window. */
export function useWork(): { waiting: readonly Row[] } {
  const t = useStrings(strings);
  const { needs } = useNow();
  return { waiting: needs.map((n) => ({
    key: n.key, mark: markOf(n), name: n.name, note: n.note, href: n.href, press: n.press,
    act: t(n.kind === 'bot' && n.why === 'limit' ? 'work.write' : (n.kind === 'bot' && !n.why) || n.kind === 'chat' ? 'work.answer' : 'work.open'),
  })) };
}

export function WorkPart() {
  const t = useStrings(strings);
  const h = useStrings(shell);
  const { needs, works, working, capped, counting, worksCapped } = useNow();
  const { silent, shut } = useUnanswered();
  const reason = useShutTitle(shut);
  const bots = usePageLink('bots');
  const [win] = useSearchParam('win');
  const [open, setOpen] = useOpenFrom(win === 'now');
  const count = needs.length;
  const shownN = countText(count, capped);
  // Beside the left menu the menu alone says what waits; the bar says it where no menu stands beside it, on a phone.
  const tells = useMedia('(width < 768px)') && count > 0;
  // Until every computer has answered the bar says no number: it would jump up a moment later (waitingChats.ts). With nothing to tell
  // it says nothing at all. An open window stays until the person closes it, also when the last one has finished.
  const quiet = !tells && !works.length;
  if (counting && !open) return null;
  if (quiet && !open && !((silent > 0 || reason) && bots)) return null;
  // One that is only silent comes first; the window has the reason of the others too, with the way to their rules.
  const unanswered = !quiet ? null : silent > 0 ? h('top.noAnswer', { count: silent }) : reason || null;
  // Where the words have no room the sign stands for them (give.ts): the bar says this nowhere else.
  const trigger = <Button className={s.tool} data-quiet={quiet ? '' : undefined} aria-label={unanswered ?? t('work.name', { working, waiting: shownN })}>
    {unanswered && <><span className={s.quiet}>{unanswered}</span><span className={`${s.signBox} ${s.quietSign}`}><PixelSign name="computer" size={20} /><span className={s.red} /></span></>}
    {(working > 0 || (quiet && !unanswered)) && <span className={s.sum}><Lamp state="working" /><b>{working ? countText(working, worksCapped) : 0}</b><span className={s.sumWord}>{t('work.working', { count: working }).replace(String(working), '').trim()}</span></span>}
    {tells && <span className={s.sum}><Lamp state="needs" /><b>{shownN}</b><span className={s.sumWord}>{t('work.needs', { count }).replace(String(count), '').trim()}</span></span>}
  </Button>;
  return <BarWindow end wide trigger={trigger} label={t('work.title')} sign="pulse" isOpen={open} onOpenChange={setOpen}>
    {(close) => <NowBody needs={needs} works={works} close={close} note={silent > 0 && bots ? h('top.noAnswer', { count: silent }) : undefined} shut={bots ? shut : undefined} />}
  </BarWindow>;
}
