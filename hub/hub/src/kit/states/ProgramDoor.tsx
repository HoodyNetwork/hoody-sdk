// What stands around a frame that shows a program of a computer (core/login-door.ts): the frame is drawn once the browser can
// open its address by itself, and nothing until then (the page's own loading look is around it). Where the computer asks for
// a login the Hub does not have, the frame's place says so, with Sign in; after that the frame opens. A frame that is on
// screen stays: what the computer asks later never takes it away.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { doorAt, doorNeeded, openReady } from '@core';
import { Button } from '../controls/Button';
import s from './ProgramDoor.module.css';
import { useSignInAction } from './SignInAction';
import { EmptyState } from './States';

type Door = 'wait' | 'asks' | 'open';

export interface ProgramDoorProps {
  /** The frame's address. Any other than a computer's program opens at once. */
  href: string;
  /** Told when the place starts to say that the computer asks for a login (true), and when it no longer does. */
  onAsks?: (asks: boolean) => void;
  children: ReactNode;
}

export function ProgramDoor({ href: url, onAsks, children }: ProgramDoorProps) {
  const first = (): { url: string; door: Door } => ({ url, door: doorNeeded(url) ? 'wait' : 'open' });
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
    const t = tell.current, asks = door === 'asks';
    if (t.said === asks) return;
    t.said = asks;
    t.onAsks?.(asks);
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
  if (door === 'open') return children;
  if (door === 'wait' || !signIn) return null;
  return (
    <div className={s.door} data-program-door="">
      <EmptyState size="sm" icon="lock" title={signIn.title} action={<Button variant="primary" onPress={signIn.press}>{signIn.label}</Button>} />
    </div>
  );
}
