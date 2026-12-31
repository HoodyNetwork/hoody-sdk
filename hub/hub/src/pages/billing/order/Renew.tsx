// Paying for a server whose auto-renew is off: the switch stands where the window says what comes after the paid time.
// It is one change of the server's setting and never part of the payment: on a server on hold nothing is charged by it (the
// API renews active ones only), and the payment goes out the same whether it went through or not. A change whose answer is lost locks the switch until a read shows it.
import { useState } from 'react';
import { Button, Switch, useStrings } from '@kit';
import { useAutoRenew, useSubs } from '../data';
import type { T } from '../parts/Bits';
import strings from './strings.en.json';
import s from './order.module.css';

export interface RenewLineProps {
  t: T;
  /** The subscription's whole id, and the server's name. */
  id: string;
  name: string;
  /** What the last read of the subscriptions says. */
  on: boolean;
  /** The payment is on its way, or this key may not change anything. */
  lock: boolean;
}

export function RenewLine({ t, id, name, on, lock }: RenewLineProps) {
  const w = useStrings(strings);
  const renew = useAutoRenew();
  const subs = useSubs();
  // The value just saved, until the fresh read arrives; that one wins.
  const [saved, setSaved] = useState<boolean | null>(null);
  const [failed, setFailed] = useState(false);
  const [checking, setChecking] = useState(false);
  const now = saved ?? on;
  // Core's own hold, not a mark of this window: it is still there when the window is closed and opened again.
  const held = renew.rowHeld(id);
  // This window's own send without an answer: said even where no hold is listed for it, until a check or the end of its hold.
  const [lost, setLost] = useState(false);
  const [wasHeld, setWasHeld] = useState(held);
  if (wasHeld !== held) {
    setWasHeld(held);
    if (!held) setLost(false);
  }
  const unknown = !renew.running && (held || lost);

  const set = async (next: boolean) => {
    setFailed(false);
    const r = await renew.run({ id, auto_renew: next });
    if (r.outcome === 'pending') setLost(true);
    if (r.outcome === 'done') {
      setSaved(next);
      void subs.refetch().finally(() => setSaved(null));
    } else if (r.outcome !== 'pending' && r.code !== 'READ_BACK_FIRST') setFailed(true);
  };
  const again = async () => {
    setChecking(true);
    try {
      if (await renew.readBackRow(id)) {
        const read = await subs.refetch();
        if (!read.isError) setLost(false);
      }
    } finally {
      setChecking(false);
    }
  };

  return (
    <div data-renew="">
      <dt>{t('subs.autoRenew')}</dt>
      {/* data-sg-control: on a touch screen the switch ends on the line's edge and keeps its room to press (kit fields.module.css). */}
      <dd data-sg-control="">
        <span role="status" className={s.sentence}>
          {unknown ? t('renewUnknown') : failed ? w('renew.failed') : w(now ? 'renew.on' : 'renew.off')}
        </span>
        {unknown
          ? <Button size="sm" icon="reload" isDisabled={checking} onPress={() => { void again(); }}>{t('buy.checkAgain')}</Button>
          : <Switch label={t('subs.autoRenewFor', { name })} labelHidden isSelected={now} isDisabled={lock || renew.running}
              disabledReason={renew.running ? t('subs.renewBusy') : undefined} onChange={(next) => { void set(next); }} />}
      </dd>
    </div>
  );
}
