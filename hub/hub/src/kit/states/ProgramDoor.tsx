// What stands around a frame that shows a program of a computer (core/login-door.ts): the frame is drawn once the browser can
// open its address by itself, and nothing until then (the page's own loading look is around it). Where the computer asks for
// a login the Hub does not have, the frame's place says so, with Sign in; after that the frame opens. Where its access rules let
// the Hub in with no login at all, the place says that, with the way out (data/ShutOut.tsx). Where the browser would leave the
// frame empty (Safari, a Hub opened from a file: fileFrame.ts), the place says so and opens the program in a tab. A frame that
// is on screen stays: what the computer asks later never takes it away.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { computerOfPortUrl, doorAt, doorNeeded, openReady } from '@core';
import { Button, LinkButton } from '../controls/Button';
import { ShutOutState, useShutComputers } from '../data/ShutOut';
import { useStrings } from '../strings';
import { shutFromFile } from './fileFrame';
import s from './ProgramDoor.module.css';
import strings from './ProgramDoor.strings.en.json';
import { useSignInAction } from './SignInAction';
import { EmptyState } from './States';

type Door = 'wait' | 'asks' | 'shut' | 'file' | 'open';

export interface ProgramDoorProps {
  /** The frame's address. Any other than a computer's program opens at once. */
  href: string;
  /** The address for a tab of its own, where the frame's is made for the frame. */
  tabHref?: string;
  /** Told when the place starts to say why there is no frame (true: a login is asked, the access rules keep the Hub out, or this
   *  browser shows no frame here), and when it no longer does. */
  onAsks?: (asks: boolean) => void;
  children: ReactNode;
}

export function ProgramDoor({ href: url, tabHref, onAsks, children }: ProgramDoorProps) {
  const t = useStrings(strings);
  const first = (): { url: string; door: Door } => ({ url, door: shutFromFile(url) ? 'file' : doorNeeded(url) ? 'wait' : 'open' });
  const [held, setHeld] = useState(first);
  const now = held.url === url ? held : first();
  if (now !== held) setHeld(now);
  const { door } = now;
  useEffect(() => {
    if (door !== 'wait') return;
    const ac = new AbortController();
    void openReady(url, ac.signal).then((found) => { if (!ac.signal.aborted) setHeld({ url, door: found }); });
    return () => ac.abort();
  }, [url, door]);
  const tell = useRef({ onAsks, said: false });
  tell.current.onAsks = onAsks;
  useEffect(() => {
    const to = tell.current, asks = door === 'asks' || door === 'shut' || door === 'file';
    if (to.said === asks) return;
    to.said = asks;
    to.onAsks?.(asks);
  }, [door]);
  const signIn = useSignInAction(door === 'asks' ? doorAt(url) : undefined, () => setHeld({ url, door: 'wait' }));
  // The question can end while this page is kept out of sight and hears of nothing (the login given elsewhere, the rule gone):
  // look again. Only after it was shown once, so an answer nobody can act on is not asked for without end.
  const shown = useRef(false);
  const asked = door === 'asks' && signIn !== null;
  useEffect(() => {
    if (door === 'asks' && !asked && shown.current) setHeld({ url, door: 'wait' });
    shown.current = asked;
  }, [url, door, asked]);
  // Kept out by the access rules: once they let the Hub in (shut-out.ts drops the computer), the address is looked at again.
  const computer = door === 'shut' ? computerOfPortUrl(url) : null;
  const still = useShutComputers(computer === null ? [] : [computer]).length > 0;
  useEffect(() => { if (door === 'shut' && !still) setHeld({ url, door: 'wait' }); }, [url, door, still]);
  if (door === 'open') return children;
  if (door === 'file') {
    return (
      <div className={s.door} data-program-door="">
        <EmptyState size="sm" icon="external" title={t('file.title')} action={<LinkButton href={tabHref ?? url} iconEnd="external">{t('file.open')}</LinkButton>} />
      </div>
    );
  }
  const shut = computer !== null && still ? computer : null, asks = door === 'asks' ? signIn : null;
  if (shut === null && !asks) return null;
  return (
    <div className={s.door} data-program-door="">
      {shut !== null ? <ShutOutState computers={[{ computer: shut }]} size="sm" />
        : asks && <EmptyState size="sm" icon="lock" title={asks.title} action={<Button variant="primary" onPress={asks.press}>{asks.label}</Button>} />}
    </div>
  );
}
