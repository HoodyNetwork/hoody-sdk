// The soft-launch welcome band: one friendly sentence in a slim band at the very top of the shell, shown when the person
// lands on the Hub and gone by itself after VISIBLE_MS.
// - Where: its own row above the top bar and the sidebar (AppShell.module.css `notice`), so it moves the app down rather
//   than covering it, and closing it gives the room back. While it shows, its height is the row's --shell-notice-h on
//   :root (NoticeRow owns it), so the overlaying Ask dock (fixed under the top bar) starts below the top bar. It yields
//   while an announcement bar shows (NoticeRow draws the bars instead).
// - Accessibility: the kit Band (accent tone, role="status": polite, never an alert) with its Close button. The time
//   stops while the pointer is over the band, while focus is in it, while the tab is hidden and while focus mode hides
//   it (WCAG 2.2.1), and starts again with what was left. The pointer counts once it moves over the band: a cursor that
//   merely rests where the band appeared (the browser reports an enter as the layout moves under it) holds nothing, or
//   the band would never go. Leaving closes the row and fades it; under reduced motion or
//   Performance mode (kit motionOff) it goes at once. Close moves focus to the page first, never to <body>.
// - "Support" links to the Support page when this load serves it; in a token session (where the Support page is
//   refused) and on a load without that page it is plain text.
// - Once per browser: local storage SOFT_LAUNCH_SEEN_KEY (core/registry.ts and shared.js), written when the band shows,
//   so another tab, a page change or a reload never shows it again; no expiry. Purged at sign-out, so the next sign-in
//   in this browser sees it once. A browser that refuses storage shows it once per load. On a file:// one-file Hub the
//   storage is memory only, so each load (each sign-in there) shows it once.
// - Off: SOFT_LAUNCH_NOTICE (softLaunch.ts). On fixtures (hub:dev, hub:shots, the tests) it never shows unless the
//   address carries ?softlaunch=1 (a preview of the band), so no other page's shots or specs change.
import { type FocusEvent, useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { capture, fixtureModeActive } from '@core';
import { cx } from '@kit/controls/Button';
import { Link } from '@kit/controls/Link';
import { motionOff } from '@kit/perf';
import { Band } from '@kit/states/Band';
import { useStringParts, useStrings } from '@kit/strings';
import { focusPage } from './focusPage';
import { usePageLink } from './pageLinks';
import { SOFT_LAUNCH_NOTICE } from './softLaunch';
import strings from './strings.en.json';
// The band's row is a row of the shell frame, so its look lives with the frame's (AppShell.module.css, a look owner).
import s from './AppShell.module.css';

/** This browser's mark that the band was shown ("1"). */
export const SOFT_LAUNCH_SEEN_KEY = 'hub.v3.softlaunch_seen';
/** How long the band stays while nobody holds it. */
export const VISIBLE_MS = 8000;
/** The leave transition's end, if the browser never reports it. */
const LEAVE_FALLBACK_MS = 1000;

let pretendLive = false;
/** Tests: judge as a live page (local storage decides), not as fixtures. */
export const __softLaunchSeams = {
  pretendLive(on: boolean): void {
    pretendLive = on;
  },
};

function browserStore(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** Whether this load shows the band: the switch, then (fixtures) the preview parameter, else not yet seen in this browser. */
export function softLaunchWanted(on: boolean = SOFT_LAUNCH_NOTICE): boolean {
  if (!on) return false;
  if (__HUB_FIXTURES__ && fixtureModeActive() && !pretendLive) return /[?&]softlaunch=1(?:&|$)/.test(window.location.search);
  try {
    return browserStore()?.getItem(SOFT_LAUNCH_SEEN_KEY) !== '1';
  } catch {
    return true;
  }
}

function markSeen(): void {
  try {
    browserStore()?.setItem(SOFT_LAUNCH_SEEN_KEY, '1');
  } catch {
    // Refused storage: the band shows once per load instead.
  }
}

/** The tab is in sight (not hidden behind another tab or minimised). */
function useTabShown(): boolean {
  return useSyncExternalStore(
    (onChange) => {
      document.addEventListener('visibilitychange', onChange);
      return () => document.removeEventListener('visibilitychange', onChange);
    },
    () => document.visibilityState !== 'hidden',
    () => true,
  );
}

type Phase = 'shown' | 'leaving' | 'gone';

export interface SoftLaunchNoticeProps {
  /** The switch (default SOFT_LAUNCH_NOTICE). */
  on?: boolean;
  /** The shell draws no chrome (focus mode): the band is not drawn and its time stops. */
  hidden?: boolean;
}

/** Shows the launch notice when the shell has room for it. */
export function SoftLaunchNotice({ on = SOFT_LAUNCH_NOTICE, hidden = false }: SoftLaunchNoticeProps) {
  const t = useStrings(strings);
  const tp = useStringParts(strings);
  const support = usePageLink('support');
  const [phase, setPhase] = useState<Phase>(() => (softLaunchWanted(on) ? 'shown' : 'gone'));
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const tabShown = useTabShown();
  const left = useRef(VISIBLE_MS);
  const box = useRef<HTMLDivElement>(null);

  // Shown once in this browser: marked as it first shows, so a reload, another page or another tab never shows it again.
  const shownAtMount = useRef(phase === 'shown');
  useEffect(() => {
    if (shownAtMount.current) markSeen();
  }, []);

  const leave = useCallback(() => setPhase(motionOff() ? 'gone' : 'leaving'), []);

  // The time runs only while nobody holds the band and it can be seen; a hold keeps what was left.
  const held = hovered || focused || hidden || !tabShown;
  useEffect(() => {
    if (phase !== 'shown' || held) return;
    const started = Date.now();
    const id = window.setTimeout(leave, left.current);
    return () => {
      window.clearTimeout(id);
      left.current = Math.max(0, left.current - (Date.now() - started));
    };
  }, [phase, held, leave]);

  useEffect(() => {
    if (phase !== 'leaving') return;
    const id = window.setTimeout(() => setPhase('gone'), LEAVE_FALLBACK_MS);
    return () => window.clearTimeout(id);
  }, [phase]);

  // Drawn: its height is the notice row's (notices.tsx NoticeRow owns --shell-notice-h).
  const drawn = phase !== 'gone' && !hidden;

  const close = () => {
    // Focus on Close would fall to <body> with the band: the page takes it first.
    if (box.current?.contains(document.activeElement)) focusPage();
    setFocused(false);
    leave();
  };

  const onBlur = (e: FocusEvent<HTMLDivElement>) => {
    const to = e.relatedTarget;
    setFocused(to instanceof Node && e.currentTarget.contains(to));
  };

  if (!drawn) return null;
  const word = t('softLaunch.support');
  // A token session is refused the Support page (base-only): the word stays plain there.
  const supportText = support && capture().page?.kind !== 'token' ? <Link href={support.href}>{word}</Link> : word;
  return (
    <div
      ref={box}
      className={cx(s.softLaunch, phase === 'leaving' && s.softLaunchLeaving)}
      data-hub-softlaunch={phase}
      inert={phase === 'leaving'}
      onPointerMove={(e) => {
        if (e.movementX !== 0 || e.movementY !== 0) setHovered(true);
      }}
      onPointerLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={onBlur}
      onTransitionEnd={(e) => {
        if (e.target === e.currentTarget && phase === 'leaving') setPhase('gone');
      }}
    >
      <div className={s.softLaunchClip}>
        <Band tone="accent" size="table" icon="sparkle" onDismiss={close}>
          {tp('softLaunch.text', { support: supportText })}
        </Band>
      </div>
    </div>
  );
}
