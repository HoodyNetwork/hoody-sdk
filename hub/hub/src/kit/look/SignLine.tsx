// SignLine and SurfaceBar: the line on top of a card that stands for one running thing (a browser), in a card of the page or on
// the Board. SurfaceBar is the ground of that line, SignLine what stands at its end.
import { useState, type ReactNode, type SyntheticEvent } from 'react';
import { TextButton } from '../controls/Link';
import { HoverCard, HoverCardBody, type HoverFact, type HoverState } from '../overlays/HoverCard';
import { Popover } from '../overlays/Popover';
import { useIsPhone } from '../overlays/shared';
import { PixelSign } from '../PixelSign';
import s from './signLine.module.css';

export interface SignLineProps {
  /** The name of the thing: the first line of its card. */
  title: string;
  /** Names the button and the window it opens ("About Release 2.4.0"). */
  label: string;
  /** What the signs say, in words, for a reader: they have none of their own. */
  valueLabel: string;
  /** The facts on the card, the most useful first. Called only while the card is open. */
  rows: () => readonly (HoverFact | null)[];
  /** Its state, in the head of the card. */
  state?: HoverState | undefined;
  /** The address of the picture of its maker's sign. */
  icon: string;
  /** A few quiet words before the sign ("3 tabs"). */
  meta?: string | false;
  /** A key before the sign: its sign-ins are kept. */
  hasKey?: boolean;
  /** The way it goes through, under the sign; cut with dots where it is long. */
  wayLabel?: string;
  /** The way is known: it stands in ink with its sign, left to right. Otherwise the words are quiet. */
  isWayKnown?: boolean;
  /** Signs alone: the words are on the card. */
  isSlim?: boolean;
  /** All in one line, where it stands under a title instead of beside it. */
  isRow?: boolean;
}

/** Signs of what a thing is, at the end of its title's line. Pointing at them, or the keyboard, shows the whole on a card; a press
 *  opens the same, so a finger gets it too. */
export function SignLine({ title, label, valueLabel, rows, state, icon, meta, hasKey, wayLabel, isWayKnown = false, isSlim = false, isRow = false }: SignLineProps) {
  const phone = useIsPhone();
  const few = isSlim || phone;
  const [pressed, setPressed] = useState(false);
  const [seen, setSeen] = useState(false);
  const card = () => <HoverCardBody title={title} sign={<img src={icon} alt="" />} state={state} facts={rows()} />;
  // A press opened the card: once it is closed, the same card does not come back by itself while the pointer or the focus is still here.
  const left = ({ currentTarget: at }: SyntheticEvent<HTMLElement>) => { if (!pressed && !at.contains(document.activeElement) && !at.matches(':hover')) setSeen(false); };
  return (
    <span className={s.signs} data-row={isRow || undefined} data-slim={isSlim || undefined} onPointerLeave={left} onBlur={left}>
      <HoverCard over card={seen ? null : card}>
        <Popover label={label} width="lg" placement="bottom end" isOpen={pressed} onOpenChange={(open) => { setPressed(open); if (open) setSeen(true); }} trigger={
          <TextButton literal className={s.press} aria-label={`${label}: ${valueLabel}`}>
            <span className={s.line}>
              {!few && meta && <span className={s.quiet}>{meta}</span>}
              {!few && hasKey && <PixelSign name="key" size={16} />}
              <img className={s.mark} src={icon} alt="" />
              {isSlim && isWayKnown && <PixelSign name="tunnel" size={16} />}
            </span>
            {!isSlim && wayLabel && <span className={s.line} data-known={isWayKnown || undefined}>
              {isWayKnown && <PixelSign name="tunnel" size={16} />}<bdi className={s.address} {...(isWayKnown ? { dir: 'ltr' as const } : {})}>{wayLabel}</bdi>
            </span>}
          </TextButton>}>
          <div className={s.card}>{card()}</div>
        </Popover>
      </HoverCard>
    </span>
  );
}

/** The bar on top of a Surface, pressed anywhere: its color goes to the card's edge, with the card's corners. For the pointer alone:
 *  a control in the card does the same for the keyboard and a reader. Links, boxes and buttons in it keep their own press, a card
 *  or menu they opened is no part of it, and words drawn over to copy them are no press. */
export function SurfaceBar({ onPress, isPicked = false, children }: { onPress: () => void; /** The card is chosen. */ isPicked?: boolean; children?: ReactNode }) {
  return (
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- for the keyboard and a reader a control in the card does the same
    <div className={s.bar} data-picked={isPicked || undefined} onClick={(e) => {
      const on = e.target as Element;
      if (e.currentTarget.contains(on) && !on.closest('a, button, label, input') && !window.getSelection()?.toString()) onPress();
    }}>{children}</div>
  );
}
