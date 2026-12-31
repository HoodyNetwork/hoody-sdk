// The row of buttons under a computer's name in the detail of a list (useComputerPower.ts says which): Restart and Stop, Start or Resume, or what
// it is doing now. The list stays open, so the new state is seen where it was asked for, and so is why it did not work.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { capture, computerSel, refreshComputerLists, type ComputerShownState } from '@core';
import { usePageLink } from '../../shell/pageLinks';
import { Button, LinkButton } from '../controls/Button';
import type { IconName } from '../icons';
import { afterFrames } from '../overlays/shared';
import { quick } from '../quick/ask';
import { Spinner } from '../states/Spinner';
import { useStrings } from '../strings';
import { useComputerPower, type PowerOp } from './useComputerPower';
import strings from './strings.en.json';
import s from './ComputerPower.module.css';

const ICONS: Readonly<Record<PowerOp, IconName>> = { start: 'play', resume: 'play', stop: 'stop', restart: 'reload' };

export function ComputerPower({ id, name, shown }: { id: string; name: string; shown: ComputerShownState | undefined }) {
  const t = useStrings(strings);
  const power = useComputerPower();
  const logs = usePageLink('logs');
  const [looks, setLooks] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const pressed = useRef(false);
  // While it stands here a refusal is said here, and not in a message at the edge of the page as well.
  useEffect(() => quick.watch(id), [id]);
  const failed = useSyncExternalStore(quick.subscribe, () => quick.failed(id), () => undefined);
  const op = power.going(id, shown);
  const acts = power.acts(id, shown).filter((a) => a !== 'logs' || logs);
  // The button that was pressed goes with the change it asked for: the keys stay here, and Escape still closes the list.
  useEffect(() => {
    if (!op || !pressed.current) return undefined;
    pressed.current = false;
    return afterFrames(() => { if (!document.activeElement || document.activeElement === document.body) box.current?.focus({ preventScroll: true }); });
  }, [op]);
  if (!op && !acts.length && !failed) return null;
  const press = (act: PowerOp) => { pressed.current = true; quick.one(act, id); };
  const look = () => {
    setLooks(true);
    void refreshComputerLists(capture().account ?? null, Date.now() + 1).catch(() => undefined).finally(() => setLooks(false));
  };
  return (
    <div ref={box} className={s.power} role="group" aria-label={name} tabIndex={-1}>
      {op ? <p className={s.now} role="status"><Spinner />{power.word(op)}</p> : (
        <div className={s.acts}>
          {acts.map((a) => (a === 'logs'
            ? <LinkButton key={a} size="sm" variant="secondary" chip={false} icon="logs" href={`${logs!.href}?${new URLSearchParams({ computer: computerSel({ id, name }) }).toString()}`}>{t('power.logs')}</LinkButton>
            : a === 'look' ? <Button key={a} size="sm" variant="secondary" chip={false} icon="reload" busy={looks} onPress={look}>{t('power.again')}</Button>
              : <Button key={a} size="sm" variant={a === 'start' || a === 'resume' ? 'primary' : 'secondary'} chip={false} icon={ICONS[a]} onPress={() => press(a)}>{t(`power.${a}`)}</Button>))}
        </div>
      )}
      {failed && !op ? <p className={s.failed} role="alert">{failed}</p> : null}
    </div>
  );
}
