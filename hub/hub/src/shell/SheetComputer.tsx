// What stands beside a computer in the phone's sheet: Start or Restart of one that does not run, and an arrow that unfolds its place and
// its buttons under it. The same two things as in the bar's list, where the pointer finds them. The row itself (`children`) still picks it.
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Button } from 'react-aria-components';
import { cx } from '@kit/controls/Button';
import { Icon } from '@kit/icons';
import { afterFrames } from '@kit/overlays/shared';
import { ComputerPower } from '@kit/pick/ComputerPower';
import { OneLine } from '@kit/pick/OneLine';
import { useComputerPower } from '@kit/pick/useComputerPower';
import { useStateBits } from '@kit/pick/useStateBits';
import pick from '@kit/pick/strings.en.json';
import { useStrings } from '@kit/strings';
import { shownStateOf, type ShellComputer } from './context';
import { SignalBars } from '@kit/pick/SignalBars';
import { useSignal } from './bar/SignalBars';
import bar from './bar/strings.en.json';
import s from './Switchers.module.css';

/** The way beside the row is read out with the computer's name: "Start cedar". */
const nameId = (c: ShellComputer) => `sheet-name-${c.id}`;

/** Its name, how it is and its city, on one line as in the bar's list of computers. */
export function SheetWords({ computer: c }: { computer: ShellComputer }) {
  const bitsOf = useStateBits();
  const city = (c.location ?? '').split(' · ')[0];
  return <OneLine name={<bdi id={nameId(c)} data-tip={c.name}>{c.name}</bdi>} bits={[...bitsOf(c.id, shownStateOf(c)), ...(city ? [{ text: city, ...(c.flag ? { flag: c.flag } : {}) }] : [])]} />;
}

/** How far its server is from here, for the chosen computer alone (bar/signal.ts). */
function SheetSignal({ computer }: { computer: ShellComputer }) {
  const t = useStrings(bar);
  const signal = useSignal(computer);
  return signal ? <p className={cx(s.sheetPlace, s.sheetSignal)}><SignalBars lit={signal.bars} /><bdi>{t('now.signal')} {signal.figure}</bdi></p> : null;
}

export function SheetComputer({ computer: c, children }: { computer: ShellComputer; children: ReactNode }) {
  const t = useStrings(pick);
  const power = useComputerPower();
  const [open, setOpen] = useState(false);
  const arrow = useRef<HTMLButtonElement>(null);
  const pressed = useRef(false);
  const shown = shownStateOf(c);
  const going = power.going(c.id, shown);
  const way = power.way(c.id, shown);
  // One that is expired or being deleted has no buttons, but its server's name stands under the arrow. What was opened stays open.
  const has = open || !!c.location || !!going || power.acts(c.id, shown).length > 0;
  // The way goes with the change it asked for: the keys stay in the row. At once, before the sheet takes them to its first button; and
  // again after a question, which gives them back only when it has closed.
  const stands = !!way;
  useLayoutEffect(() => {
    if (stands || !pressed.current) return undefined;
    pressed.current = false;
    const take = () => { if (!document.activeElement || document.activeElement === document.body) arrow.current?.focus({ preventScroll: true }); };
    take();
    return afterFrames(take);
  }, [stands]);
  return (
    <li>
      <div className={s.sheetLine}>
        {children}
        {way && !open && <Button className={cx(s.sheetItem, s.sheetWay)} id={`${nameId(c)}-way`} aria-labelledby={`${nameId(c)}-way ${nameId(c)}`} onPress={() => { pressed.current = true; way.onPress(); }}>{way.label}</Button>}
        {has && <Button ref={arrow} className={cx(s.sheetItem, s.sheetTurn)} aria-expanded={open} aria-label={t('details', { name: c.name })} onPress={() => setOpen(!open)}><Icon name="chevron-down" size="sm" /></Button>}
      </div>
      {open && <div className={s.sheetPower}>{c.location ? <p className={s.sheetPlace}><bdi>{c.location}</bdi></p> : null}<SheetSignal computer={c} /><ComputerPower id={c.id} name={c.name} shown={shown} /></div>}
    </li>
  );
}
