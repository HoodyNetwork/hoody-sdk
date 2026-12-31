// The computer's screen, large: its desktop, calm until it is pressed (kit LiveView), or how the computer is with the one thing to do.
import { Button, Drawing, LinkButton, LiveView, Wallpaper, useGo, useStrings, type PrimaryAction } from '@kit';
import { Scaled } from '@kit/live/Scaled';
import { artComputerDown } from '@kit/drawings/art/computerDown';
import { artComputerOff } from '@kit/drawings/art/computerOff';
import { artComputerPaused } from '@kit/drawings/art/computerPaused';
import { artComputerStarting } from '@kit/drawings/art/computerStarting';
import { computerColor, subjectOf, targetOf } from '@core';
import { useEffect, useState, type ReactNode } from 'react';
import { useBoardAddEntry } from '../../../../board/links';
import { desktopDisplay } from '../../../desktop';
import { links } from '../../../links';
import { bucket, selOf } from '../../../logic';
import type { Computer } from '../../../types';
import { desktopUrl } from '../../../urls';
import { DesktopHere } from '../../DesktopHere';
import { computerKey, setSelected } from '../../desktopSlots';
import { useAsCurrent } from '../../elsewhere';
import type { Light } from '../../wall/Screen';
import s from './overview.module.css';
import { dropPicture, takePicture, useLastPicture, useSavePicture } from './picture';
import { useDesktopsSeen, useDesktopsWait } from './reads';
import strings from './strings.en.json';

export interface MonitorProps {
  c: Computer;
  light: Light;
  /** It runs, but was made without the Hoody Kit: there is no desktop to look at. */
  bare: boolean;
  /** A start, stop or restart that is out, in its own word ("Stopping"). */
  doing?: string | undefined;
  /** The sentence on the dark screen: why it failed or ended, or that this sign-in may not start it. */
  reason: string | null;
  /** Start, Resume or Restart, while the computer is off and this sign-in may do it. */
  wakes: PrimaryAction | undefined;
  /** Its shape while the whole list beside it is open: the one it had before, whatever the list's height. */
  shape?: string | undefined;
  /** The bar with its programs, on the screen's lower edge. */
  bar?: ReactNode;
  /** All its programs, in the place of the picture while they are open. */
  programs?: ReactNode;
}

/** A desktop is never made narrower than this by being looked at here. */
const REAL_WIDTH = 1280;

type FrameState ='loading' | 'loaded' | 'slow' | 'nowhere';

export function Monitor({ c, light, bare, doing, reason, wakes, shape, bar, programs }: MonitorProps) {
  const t = useStrings(strings);
  const go = useGo();
  const toBoard = useBoardAddEntry();
  // A Board belongs to a realm and knows only that realm's computers.
  const { why: elsewhere } = useAsCurrent(c);
  const on = light === 'on' && !bare;
  // The desktop that runs; where the computer did not say, the first one. This read is the page's own, made once for the list beside it.
  const seen = useDesktopsSeen(c.id, on);
  const waits = useDesktopsWait(c.id, on);
  const first = seen ? [...seen.keys()][0] : waits ? null : 1;
  // The press takes the number, or the first answer after it where that is still on its way (null). What is shown live keeps it until
  // it is paused or the computer is off: a later answer, or none, never puts another desktop in its place.
  const [live, setLive] = useState(false);
  const [held, setHeld] = useState<number | null>(null);
  const end = () => { setLive(false); setHeld(null); };
  if (live && (!on || (held === null && first === undefined))) end();
  else if (live && held === null && typeof first === 'number') setHeld(first);
  const n = held ?? first;
  // Off or on its way: what stood on the desktop is gone, also where the list never showed the restart in between.
  const { id } = c;
  useEffect(() => { if (!on) dropPicture(id); }, [on, id]);
  const display = desktopDisplay(n ?? 1);
  const last = useLastPicture(c, display, on);
  const [frame, setFrame] = useState<FrameState>('loading');
  const [round, setRound] = useState(0);
  // The list of programs takes the desktop's place: it opens anew after it.
  if (programs && frame !== 'loading') setFrame('loading');
  const again = () => { setFrame('loading'); setRound((r) => r + 1); };
  const desktop = links.desktop(selOf(c));
  // The Desktop page opens on the desktop that is seen here, not on the one opened last.
  const choose = () => setSelected(computerKey(c), n ?? 1);
  const why = bare ? 'off.bare' : light === 'wait' ? 'off.waits' : c.server_expired ? 'off.expired' : light === 'bad' ? 'off.bad' : bucket(c.status) === 'paused' ? 'off.paused' : 'off.off';
  const [board] = toBoard(subjectOf(c), { program: 'display', session: display });

  const picture = useSavePicture(c, display);

  const off = on && n !== undefined ? undefined : on ? {
    state: 'none' as const,
    face: <><strong>{t('desk.none')}</strong><LinkButton variant="secondary" href={desktop}>{t('desk.start')}</LinkButton></>,
  } : {
    state: light === 'wait' ? 'starting' as const : bare ? 'none' as const : light === 'bad' && !c.server_expired ? 'failed' as const : bucket(c.status) === 'paused' && !c.server_expired ? 'paused' as const : 'stopped' as const,
    face: (
      <>
        {/* The wallpaper alone would look as if it ran: the computer itself stands before it, off, starting or failed. */}
        {bare ? null : <Drawing className={s.drawn} art={light === 'wait' ? artComputerStarting : light === 'bad' || c.server_expired ? artComputerDown : bucket(c.status) === 'paused' ? artComputerPaused : artComputerOff} />}
        <strong role={light === 'wait' ? 'status' : undefined}>{(light === 'wait' && doing) || t(why, { name: c.name })}</strong>
        {light === 'wait' ? <span>{t('off.waits.why')}</span> : reason ? <span className={s.reason}>{reason}</span> : light === 'bad' ? null : <span>{t('off.kept')}</span>}
        {/* Once it is on its way there is nothing left to press. */}
        {wakes && !(light === 'wait' && wakes.busy) ? (
          <Button variant="primary" chip={false} icon={wakes.icon ?? 'play'} busy={wakes.busy ?? false} isDisabled={wakes.isDisabled ?? false} disabledReason={wakes.disabledReason ?? ''} onPress={wakes.onPress}>
            {wakes.label}
          </Button>
        ) : null}
      </>
    ),
  };

  return (
    <LiveView
      key={c.id}
      kind="desktop"
      title={t('desk.of', { name: c.name })}
      color={computerColor(c)}
      className={s.monitor}
      style={shape ? { alignSelf: 'start', aspectRatio: shape } : undefined}
      off={off}
      last={last}
      wallpaper={!bare}
      opening={frame !== 'loaded'}
      address={n ? desktopUrl(c, n) : undefined}
      onBoard={n ? board?.onAction : undefined}
      boardOff={elsewhere}
      onPicture={n ? picture : undefined}
      onShow={() => setLive(true)}
      onPause={() => { if (frame === 'loaded') void takePicture(c, display).catch(() => undefined); setFrame('loading'); end(); }}
      more={[
        { id: 'page', label: t('desk.page'), icon: 'display', onAction: () => { choose(); go(desktop); } },
        { id: 'again', label: t('desk.again'), icon: 'reload', onAction: again },
      ]}
      over={programs}
      foot={bar}
    >
      {(whole) => <div className={s.screen}>
        <Scaled from={whole ? 0 : REAL_WIDTH}>
          {n ? <DesktopHere key={`${n}#${round}`} n={n} target={targetOf(subjectOf(c))} title={t('desk.of', { name: c.name })} inTabOrder onState={setFrame} /> : null}
        </Scaled>
        {frame === 'loaded' ? null : (
          <span className={s.opening}>
            <Wallpaper bar tone="under" />
            <span role="status">{t(frame === 'loading' ? 'desk.opening' : frame === 'slow' ? 'desk.slow' : 'desk.nowhere')}</span>
            {frame === 'slow' ? <Button onPress={again}>{t('desk.again')}</Button> : null}
          </span>
        )}
      </div>}
    </LiveView>
  );
}
