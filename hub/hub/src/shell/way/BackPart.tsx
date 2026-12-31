// The way back, first in the top bar: where one came from, by name. Holding it, a right click or its small arrow shows the
// last places. Its room stays when there is nowhere to go back to.
import { useEffect, useRef, useState } from 'react';
import { Button } from 'react-aria-components';
import { cx } from '@kit/controls/Button';
import { ComputerLetter } from '@kit/data/ComputerRow';
import { Face } from '@kit/chat/Face';
import { formatRelative } from '@kit/format';
import { Icon } from '@kit/icons';
import { useKeyshortcuts } from '@kit/keyshortcuts';
import { Popover, Tooltip } from '@kit/overlays/Popover';
import { useStrings } from '@kit/strings';
import { PixelSign } from '@kit';
import { SHOWN, type Place, type Sign } from './way.pure';
import { usePlaceName, useWayBack } from './way';
import strings from './strings.en.json';
import mark from '@kit/overlays/rowMark.module.css';
import s from './way.module.css';

const HOLD_MS = 450;

export function PlaceSign({ sign }: { sign: Sign }) {
  if (sign.kind === 'bot') return <Face kind="bot" name={sign.name} />;
  if (sign.kind === 'agent') return <Face kind="agent" provider="other" />;
  if (sign.kind === 'computer') return <ComputerLetter name={sign.name} color={sign.color} />;
  return <PixelSign name={sign.sign} size={20} />;
}

/** The last places, nearest first; a place one came back from stands above them. */
export function PlaceList({ close }: { close: () => void }) {
  const t = useStrings(strings);
  const { here, back, ahead, go } = useWayBack();
  const called = usePlaceName();
  const next = ahead[0];
  const row = (p: Place, forward = false) => <li key={p.from}>
    <Button className={cx(s.row, mark.ofList, forward && s.forward)} aria-label={forward ? t('forward', { name: called(p, here) }) : undefined} onPress={() => { close(); go(p); }}>
      <PlaceSign sign={p.sign} />
      <bdi>{called(p, here)}</bdi>
      {forward ? <Icon name="arrow-right" size="sm" /> : <small>{formatRelative(p.at)}</small>}
    </Button>
  </li>;
  return <ul className={s.list}>{next && row(next, true)}{back.slice(0, SHOWN).map((p) => row(p))}</ul>;
}

export function BackPart() {
  const t = useStrings(strings);
  const { here, back, ahead, go } = useWayBack();
  const called = usePlaceName();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLSpanElement>(null);
  const keys = useKeyshortcuts<HTMLButtonElement>('Alt+ArrowLeft');
  const hold = useRef<{ id: ReturnType<typeof setTimeout>; held: boolean } | undefined>(undefined);
  useEffect(() => () => clearTimeout(hold.current?.id), []);
  const to = back[0];
  const name = to ? called(to, here) : '';
  // The arrow always stands there, grey with nowhere to go, so the path beside it never moves and leaves no gap.
  if (!to && !ahead.length) return <span className={s.back} aria-hidden="true"><span className={s.none}><Icon name="arrow-left" size="sm" /></span></span>;
  return <span ref={box} className={s.back} data-hub-way="" data-open={open || undefined} onContextMenu={(e) => { e.preventDefault(); setOpen(true); }}>
    {!to && <span className={s.none} aria-hidden="true"><Icon name="arrow-left" size="sm" /></span>}
    {to && <Tooltip content={t('hint', { name })} placement="bottom" isDisabled={open}>
      <Button ref={keys} className={s.go} aria-label={t('back', { name })}
        onPressStart={() => {
          clearTimeout(hold.current?.id);
          const mine = { held: false, id: setTimeout(() => { mine.held = true; setOpen(true); }, HOLD_MS) };
          hold.current = mine;
        }}
        onPressEnd={() => clearTimeout(hold.current?.id)}
        onPress={() => { if (!hold.current?.held) go(to); }}>
        <Icon name="arrow-left" size="sm" />
      </Button>
    </Tooltip>}
    <Popover label={t('list')} title={t('list')} placement="bottom start" flush anchor={box} isOpen={open} onOpenChange={setOpen}
      trigger={<Button className={s.more} aria-label={t('open')}><Icon name="chevron-down" size="sm" /></Button>}>
      {(close) => <PlaceList close={close} />}
    </Popover>
  </span>;
}
