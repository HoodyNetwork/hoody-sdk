// The zero state's parts that are drawn or worded differently in the terminal (ZeroBits.term.tsx): its place on the
// page, the line while the first setup read is out, the Check again where a return to the page cannot be heard, and the
// way to the free-server check. ZeroState.tsx and NoServer.tsx hold every rule; these only draw.
import { Button, Skeleton, useStrings } from '@kit';
import type { ReactNode } from 'react';
import type { ZeroKind } from '../data';
import strings from '../strings.en.json';
import s from './parts.module.css';

/** The zero state's place on the page: a centred column, or the page's own width for the card with the offers. */
export function ZeroWrap({ children }: { children: ReactNode }) {
  return <div className={s.zeroWrap}>{children}</div>;
}

/** The first setup read is still out: a placeholder, nothing to say yet (never "being prepared"). */
export function ZeroLoading() {
  return <Skeleton variant="rows" rows={2} />;
}

/** Check again on a state that ends away from the page (on the list, the free-server check). None on the web: a return
 *  to the page reads the setup again by itself (core useSetupState). It would only read the setup again, never claim. */
export function Reread(_: { onPress: () => void; busy: boolean }): ReactNode {
  return null;
}

/** Go to Plans, whose top holds what each free-server state can do and starts the check (useOut.ts). `primary`: that is the
 *  main way (the check is the next step, or a claim waits there). Absent `onHome`: this load has no such page. */
export function HomeWay({ primary, onHome }: { kind: ZeroKind; primary: boolean; onHome?: () => void }): ReactNode {
  const t = useStrings(strings);
  if (!onHome) return null;
  return <Button variant={primary ? 'primary' : 'secondary'} onPress={onHome}>{t('zero.plans')}</Button>;
}

/** Where the free-server check is done, beside the state. Nothing on the web: Plans starts it (HomeWay). */
export function CheckHandoff(_: { kind: ZeroKind }): ReactNode {
  return null;
}
