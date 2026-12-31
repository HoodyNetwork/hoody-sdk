// What this sign-in may buy. An account may buy everything; a sign-in by a limited access key only what the key allows. The
// API asks for these rights when one buys, so the page says it before one presses: the prices stay, and one line that
// says who can buy stands where the button was. The API still decides; this only says it beforehand.
import { hostEnv, useCan } from '@core';
import { TextButton, useShellData, useStrings } from '@kit';
import strings from './MayBuy.strings.en.json';
import s from './MayBuy.module.css';

export interface MayBuy {
  /** Plus and Pro: a new one, an own server made larger, or its payment. */
  plan: boolean;
  /** A whole machine. */
  machine: boolean;
  /** A longer rental of a machine one has, and its automatic renewal. */
  extend: boolean;
  /** To see what things cost: the API leaves every price out for a key without it. */
  prices: boolean;
}

export function useMayBuy(): MayBuy {
  const plan = useCan('financial.subscriptions.purchase');
  const machine = useCan('financial.server_rental.rent_servers');
  const extend = useCan('financial.server_rental.extend_rentals');
  const prices = useCan('financial.billing.read');
  // The Hub opens for no key that can't read computers (core/token.ts minimumHeld), so without that right the key's
  // rights were not read. Then nothing is claimed: the buttons stay, and the API answers.
  const read = useCan('computers.read');
  return read ? { plan, machine, extend, prices } : { plan: true, machine: true, extend: true, prices: true };
}

/** The sentence for what is offered, naming only what is missing; null where it can be bought. `both`: plans and machines
 *  side by side. */
export function useCannotBuy(of: keyof MayBuy | 'pay' | 'both'): string | null {
  const w = useStrings(strings);
  const may = useMayBuy();
  if (of === 'pay') return may.plan ? null : w('pay');
  if (of === 'extend') return may.extend ? null : w('extend');
  const plan = of !== 'machine' && !may.plan;
  const machine = of !== 'plan' && !may.machine;
  return plan && machine ? w('both') : plan ? w('plan') : machine ? w('machine') : null;
}

export function CannotBuy({ of = 'both' }: { of?: Parameters<typeof useCannotBuy>[0] }) {
  const t = useStrings(strings);
  const text = useCannotBuy(of);
  const { signOut } = useShellData();
  if (text === null) return null;
  // "Sign in to your account instead" begins with the shell's Sign out. In a terminal that only leaves the Hub: no button there.
  const out = hostEnv().browserPage === true ? signOut : undefined;
  if (!out) return <p className={s.cannot} data-cannot-buy="">{text}</p>;
  return (
    <div className={s.cannot}>
      <p data-cannot-buy="">{text}</p>{' '}
      <TextButton look="sentence" onPress={out}>{t('signOut')}</TextButton>
    </div>
  );
}
