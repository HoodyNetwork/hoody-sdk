// The live signal of the chosen computer: five small bars in the place of its state's dot, and the card that says what they mean. The bars
// stand in the computer's own button (ComputerPart.tsx, the phone's chip), the figure in its card, in the opened list and in the phone's sheet.
import { signalWords } from '@core';
import { HoverFigure } from '@kit/overlays/HoverCard';
import { SIGNAL_LEVEL } from '@kit/pick/SignalBars';
import { useStateBits } from '@kit/pick/useStateBits';
import { useStrings } from '@kit/strings';
import { shownStateOf, type ShellComputer } from '../context';
import { useGetServerLink } from '../Switchers';
import { useServerSignal, type ServerSignal } from './signal';
import strings from './strings.en.json';

export interface SaidSignal extends ServerSignal {
  /** "190 ms"; from a second on the exact figure says nothing more. */
  figure: string;
  /** The state's word with the connection after it: "Running, connection slow, 190 ms". */
  said: (state: string) => string;
}

/** The signal of a computer in words; undefined where there is no measurement: then its state stands alone. So it does for one that gives no
 *  answer, or is being stopped or restarted: its server answers the measurement all the same, and would speak for it. */
export function useSignal(computer: ShellComputer | undefined, near?: boolean): SaidSignal | undefined {
  const t = useStrings(strings);
  const runs = useStateBits()(computer?.id, shownStateOf(computer))[0]?.tone === 'ok';
  const signal = useServerSignal(runs ? computer : undefined, near);
  if (!signal) return undefined;
  const figure = signal.ms < 1000 ? t('signal.ms', { ms: signal.ms }) : t('signal.second');
  return { ...signal, figure, said: (state) => t('signal.said', { state, how: t(`signal.${SIGNAL_LEVEL[signal.bars]}`), ms: figure }) };
}

/** What the card says: both ends of the line, the sentence, and whether plans are offered. */
export function useSignalCard(signal: SaidSignal | undefined) {
  const t = useStrings(strings);
  const plans = useGetServerLink();
  if (!signal) return undefined;
  const { you, there, known, same, far, free, vpn } = signal;
  const says = signalWords({ kind: 'step', bars: signal.bars, ms: signal.ms }, { known, free, vpn, same, far, buys: !!plans });
  const what = t(free ? 'signal.free' : 'signal.paid');
  const text = { plain: what, vpn: `${what} ${t('signal.vpn')}`, same: t('signal.same'), far: t('signal.far'), offer: t('signal.offer') }[says];
  const route = you.place && there.place ? t('signal.route', { you: you.place, there: there.place }) : there.place;
  return { text, route, offers: says === 'far' || says === 'offer' };
}

/** Stand-ins for the two ends, so each language keeps its own order and words between them. */
const YOU = '\u0001', THERE = '\u0002';

/** The card's inside. The button is described by the same words (ComputerPart.tsx). */
export function SignalCard({ signal }: { signal: SaidSignal }) {
  const t = useStrings(strings);
  const card = useSignalCard(signal);
  if (!card) return null;
  const line = signal.you.place && signal.there.place ? t('signal.route', { you: YOU, there: THERE }) : signal.there.place ? THERE : '';
  const level = SIGNAL_LEVEL[signal.bars];
  return <HoverFigure figure={signal.figure} tone={level === 'slow' || level === 'worst' ? level : undefined} text={card.text}
    line={line.split(/([\u0001\u0002])/).filter(Boolean).map((x) => (x === YOU ? signal.you : x === THERE ? signal.there : x))}
    way={card.offers ? { label: t('signal.plans'), href: '/plans' } : undefined} />;
}
