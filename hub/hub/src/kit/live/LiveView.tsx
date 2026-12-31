// The one frame around every live view of the Hub: a desktop, a terminal, a browser, an app's window, the screen of a VM.
//
//   - At rest nothing is loaded and nothing is asked: a calm ground in the computer's own colour says what it is and how it is, with
//     the last picture where the page has one already, and one press shows it live.
//   - Live, a bar at its foot has the same signs in the same order for every kind: pause, full size, its own window, the Board, a
//     picture, more. What a kind cannot do is not given, and then not shown.
//   - It pauses by itself (asleep.ts) and says why. Pausing takes the frame away; what runs in it goes on, on the computer.
//   - Full size is this same element over the whole Hub (the browser's top layer), so the frame in it is never loaded again. Menus
//     would open under it, so it shows only what needs none.
import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Button, IconButton, LinkButton, cx } from '../controls/Button';
import { PixelSign, type PixelSignName } from '../PixelSign';
import { ActionMenu } from '../overlays/Menu';
import type { MenuList } from '../overlays/Menu.model';
import { formatTime } from '../format';
import { useStrings } from '../strings';
import { Tooltip } from '../overlays/Overlays';
import { useAsleep, type SleepWhy } from './asleep';
import { Wallpaper } from './Wallpaper';
import strings from './LiveView.strings.en.json';
import s from './live.module.css';

export type LiveKind = 'desktop' | 'terminal' | 'browser' | 'app' | 'vm';
const SIGN: Record<LiveKind, PixelSignName> = { desktop: 'screen', terminal: 'terminal', browser: 'web', app: 'window', vm: 'laptop' };

export interface LiveViewProps {
  kind: LiveKind;
  /** Whose it is, for a screen reader ("Desktop of atlas"). */
  title: string;
  /** The computer's own colour (core computerColor). */
  color?: string | null | undefined;
  /** 'self': it was opened on purpose, so it starts without a press, and only being out of sight pauses it by itself. */
  start?: 'press' | 'self';
  /** Counts the presses elsewhere that ask for it (its row in a list): each new one shows it, also after a pause. */
  presses?: number;
  /** It cannot be shown now: what stands in the middle says so, with its one way on. The bar does not
   *  repeat it: it names the state only while something else (`over`) hides those words. */
  off?: { state: 'stopped' | 'paused' | 'failed' | 'starting' | 'unreachable' | 'none'; face: ReactNode } | undefined;
  /** The last picture the page already has. Nothing is asked for it. */
  last?: { url: string; at: number } | null | undefined;
  /** Without a last picture the desktop's wallpaper stands there. Not for a computer without a desktop, nor for a terminal or a
   *  VM, whose screens never show it. */
  wallpaper?: boolean | undefined;
  /** The live thing itself, drawn only while the view runs. `whole`: it fills the Hub now. */
  children: (whole: boolean) => ReactNode;
  /** The address for a window of its own. */
  address?: string | undefined;
  onBoard?: (() => void) | undefined;
  /** Why it cannot go on the Board now. */
  boardOff?: string | undefined;
  /** What that press does, where it is on a Board already ("Open its Board"). */
  boardLabel?: string | undefined;
  /** Somebody has something to finish in it (a sign-in): it does not pause by itself meanwhile. */
  stay?: boolean;
  /** What it shows is paused itself, on its computer. */
  halted?: boolean;
  /** It was started, and its picture does not stand yet. */
  opening?: boolean;
  onPicture?: (() => Promise<void> | void) | undefined;
  more?: MenuList | undefined;
  /** The name of that menu, where the page has several ("More for desktop 2"). */
  moreLabel?: string | undefined;
  /** The way out of a frame that keeps every key while it has the focus, in the page's own word. */
  leave?: string | undefined;
  onLeave?: (() => void) | undefined;
  /** The person pressed to see it. */
  onShow?: (() => void) | undefined;
  /** It pauses now: the page may keep one last picture. Not called where `off` ended it. */
  onPause?: (() => void) | undefined;
  /** Something else in the place of the picture (a list of programs), which hides the bar's words. */
  over?: ReactNode;
  /** A row of the page's own between the picture and the bar. */
  foot?: ReactNode;
  className?: string | undefined;
  style?: CSSProperties | undefined;
}

export function LiveView({ kind, title, color, start = 'press', presses = 0, off, last, wallpaper = kind !== 'terminal' && kind !== 'vm', children, address, onBoard, boardOff, boardLabel, stay = false, halted = false, opening = false, onPicture, more, moreLabel, leave, onLeave, onShow, onPause, over, foot, className, style }: LiveViewProps) {
  const t = useStrings(strings);
  const [open, setOpen] = useState(start === 'self');
  const [why, setWhy] = useState<SleepWhy | null>(null);
  const [full, setFull] = useState(false);
  const [taking, setTaking] = useState(false);
  const box = useRef<HTMLElement | null>(null);
  const face = useRef<HTMLDivElement | null>(null);
  const bar = useRef<HTMLElement | null>(null);
  const lineId = useId();
  const [counted, setCounted] = useState(presses);
  if (presses !== counted) { setCounted(presses); if (presses) { setWhy(null); setOpen(true); } }
  // What was off comes back at rest where a press shows it: a restart never starts a desktop nobody asked for.
  if (open && off && start === 'press') setOpen(false);
  // Something else in its place: nothing is loaded behind it, and it comes back when that closes.
  const on = open && !off && !over;

  // A press takes its own button away: the focus goes to the one that undoes it.
  const follow = useRef(false);
  useEffect(() => {
    if (!follow.current) return;
    follow.current = false;
    (on ? bar : face).current?.querySelector<HTMLElement>(on ? '[data-live-pause]' : 'button')?.focus();
  }, [on]);

  const show = () => { follow.current = true; setWhy(null); setOpen(true); onShow?.(); };
  const stop = (reason: SleepWhy | null) => {
    if (!on) return;
    follow.current = reason === null || !!box.current?.contains(document.activeElement);
    onPause?.();
    setWhy(reason);
    setFull(false);
    setOpen(false);
  };
  useAsleep(on && !stay, box, stop, start === 'press');
  // Whatever ended it, it never comes back in full size by itself.
  if (full && !on) setFull(false);

  // The element itself goes to the top layer and back; the frame inside is never moved.
  const whole = full && on;
  useLayoutEffect(() => {
    const node = box.current;
    if (!whole || !node || typeof node.showPopover !== 'function') return undefined;
    node.setAttribute('popover', 'manual');
    node.showPopover();
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); setFull(false); } };
    window.addEventListener('keydown', esc, true);
    const foot = bar.current;
    foot?.querySelector<HTMLElement>('[data-live-back]')?.focus();
    return () => {
      window.removeEventListener('keydown', esc, true);
      if (node.matches(':popover-open')) node.hidePopover();
      node.removeAttribute('popover');
      foot?.querySelector<HTMLElement>('[data-live-full]')?.focus();
    };
  }, [whole]);
  const canFull = typeof HTMLElement !== 'undefined' && 'showPopover' in HTMLElement.prototype;

  const take = async () => {
    if (!onPicture || taking) return;
    setTaking(true);
    try { await onPicture(); } finally { setTaking(false); }
  };

  // What stands behind the words: the last picture of this very screen, else its wallpaper. Then the words have a plate of their own.
  const dim = !!off && off.state !== 'none';
  const back = last ? <img className={s.last} data-dim={dim ? '' : undefined} src={last.url} alt="" /> : wallpaper ? <Wallpaper bar tone={dim ? 'off' : 'rest'} /> : null;
  const plate = back ? '' : undefined;

  const state = off ? off.state : on ? (opening ? 'starting' : halted ? 'paused' : 'running') : 'paused';
  return (
    <figure ref={box} className={cx(s.live, className)} data-live={on ? 'on' : off ? 'off' : 'rest'} data-full={whole ? '' : undefined} aria-label={title}
      style={{ ...style, ...(color ? { '--own': color } : {}) } as CSSProperties}>
      <div className={s.glass} data-over={over ? '' : undefined}>
        {over ?? (on ? children(whole) : off ? (
          <>
            {back}
            <div className={s.face} data-plate={plate}>{off.face}</div>
          </>
        ) : (
          <>
            {back ?? <span className={s.land} aria-hidden="true" />}
            <div ref={face} className={s.face} data-plate={plate}>
              {back ? null : <PixelSign name={SIGN[kind]} size={48} className={s.sign ?? ''} />}
              <strong>{t(`name.${kind}`)}</strong>
              {/* The last picture says by itself what stands here: only why it paused is added. */}
              {last && !why ? null : <span id={lineId} role={why ? 'status' : undefined}>{t(why ? `why.${why}` : `rest.${kind}`)}</span>}
              <Button variant="secondary" chip={false} icon="play" {...(last && !why ? {} : { 'aria-describedby': lineId })} onPress={show}>{t(`show.${kind}`)}</Button>
            </div>
          </>
        ))}
      </div>
      {/* The row's own menus would open under the full size. */}
      {whole ? null : foot}
      {off && !over && !last ? null : <figcaption ref={bar} className={s.bar}>
        {off && !over ? null : <span className={s.state} data-state={state}><i aria-hidden="true" />{t(`state.${state}`)}</span>}
        {/* A last picture always says how old it is, also behind a computer that is off. */}
        {!on && last && !over ? <span className={s.seen}>{t('seen', { time: formatTime(last.at) })}</span> : null}
        {on && leave && onLeave && !whole ? <Button literal className={s.leave} size="sm" variant="ghost" onPress={onLeave}>{leave}</Button> : null}
        {/* A place opened to see it keeps its ways and its menu while it is paused; elsewhere the one press is all there is. */}
        {on || (start === 'self' && !off) ? (
          <span className={s.tools} role="group" aria-label={t('tools')}>
            {/* In full size a hover name would open under the view, and there is room: the signs have their words beside them. */}
            {whole ? <Button data-live-pause="" variant="ghost" size="sm" icon="pause" onPress={() => stop(null)}>{t('pause')}</Button>
              : on ? <IconButton data-live-pause="" icon="pause" size="sm" label={t('pause')} onPress={() => stop(null)} /> : null}
            {on && canFull && !whole ? <IconButton data-live-full="" icon="maximize" size="sm" label={t('full')} onPress={() => setFull(true)} /> : null}
            {/* A real link: it can be copied, or opened with the middle button. */}
            {address && whole ? <LinkButton variant="ghost" size="sm" icon="external" href={address}>{t('window')}</LinkButton> : address ? <Tooltip content={t('window')}><LinkButton className={s.way} variant="ghost" size="sm" icon="external" href={address} aria-label={t('window')} /></Tooltip> : null}
            {onBoard && !whole ? <IconButton icon="board" size="sm" label={boardLabel ?? t('board')} isDisabled={!!boardOff} disabledReason={boardOff} onPress={onBoard} /> : null}
            {whole && onPicture ? <Button variant="ghost" size="sm" icon="camera" busy={taking} onPress={() => void take()}>{t('picture')}</Button> : on && onPicture ? <IconButton icon="camera" size="sm" label={t('picture')} busy={taking} onPress={() => void take()} /> : null}
            {more?.length && !whole ? <ActionMenu items={more} label={moreLabel ?? t('more')} size="sm" placement="top end" /> : null}
            {whole ? <Button data-live-back="" size="sm" chip={false} icon="minimize" onPress={() => setFull(false)}>{t('back')}</Button> : null}
          </span>
        ) : null}
      </figcaption>}
    </figure>
  );
}
