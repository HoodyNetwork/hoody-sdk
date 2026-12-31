// What is due and what is left of the AI allowance, from Billing's own reads (pages/billing/bar.ts). A load without Billing
// says nothing, and nothing waits for it.
import { lazy, Suspense, type ReactNode } from 'react';
import { useShellData } from '../context';
import type { Due } from '../needNotices.logic';

/** What Billing's reader answers. Said here, so a copy of the Hub without that file still stands. */
interface BarMoney {
  due?: Due;
  ai?: { left: number; text: string };
  /** What the wallet holds, as an amount; absent while it is not known. */
  wallet?: string;
  /** The account pays for a server of any kind; absent while that is not known. */
  pays?: boolean;
  /** The first answer is still out. */
  reading?: boolean;
  /** Everything was read: without `due` nothing is due. Neither this nor `reading`: a read failed, and nobody says "nothing is due". */
  known?: boolean;
}

interface Reader { useBarMoney(server: { name: string; host?: string } | undefined): BarMoney }
interface Props { children: (money: BarMoney) => ReactNode }

const load = Object.values(import.meta.glob<Reader>('../../pages/billing/bar.ts'))[0];
const Read = load && lazy<(p: Props) => ReactNode>(async () => {
  const reader = await load().catch(() => null);
  if (!reader) return { default: ({ children }: Props) => children({ known: false }) };
  const { useBarMoney } = reader;
  return { default: function Money({ children }: Props) {
    const data = useShellData();
    return children(useBarMoney(data.computers.find((c) => c.id === data.computerId)?.server));
  } };
});

/** Draws `children` with what is known, and with nothing until then. */
export function Money({ children }: Props) {
  return Read ? <Suspense fallback={children({ reading: true })}><Read>{children}</Read></Suspense> : children({ known: true });
}
