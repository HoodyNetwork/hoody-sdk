// The soft-launch welcome: a few friendly words, shown once when the person lands on the Hub and gone by themselves after VISIBLE_MS.
// - Where: the kit's toast, so it lies over the page and moves nothing. As a row of its own above the shell it pushed the left bar and
//   the page down half a second after they stood, and up again 8 s later: a press in between met the entry beside the one it was meant for.
//   The toast keeps clear of a message box, a window's buttons and the phone's lower bar by itself (kit/states/Toast.tsx).
// - When: NoticeRow (notices.tsx) mounts this once it is known that no announcement bar shows. It waits while focus mode is on and
//   while the tab is hidden.
// - Words: the sentences before the one that names Support are the title, the rest is the text under it. "Support" is also the toast's
//   button when this load serves that page; not in a token session, where the Support page is refused.
// - The time stops while the pointer is over the toast or focus is in it (the kit's), and while the tab is hidden (WCAG 2.2.1).
// - Once per browser: local storage SOFT_LAUNCH_SEEN_KEY (core/registry.ts and shared.js), written when it shows,
//   so another tab, a page change or a reload never shows it again; no expiry. Purged at sign-out, so the next sign-in
//   in this browser sees it once. A browser that refuses storage shows it once per load. On a file:// one-file Hub the
//   storage is memory only, so each load (each sign-in there) shows it once.
// - Off: SOFT_LAUNCH_NOTICE (softLaunch.ts). On fixtures (hub:dev, hub:shots, the tests) it never shows unless the
//   address carries ?softlaunch=1 (a preview), so no other page's shots or specs change.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { capture, fixtureModeActive } from '@core';
import { useGo } from '@kit/nav';
import { showToast } from '@kit/states/Toast';
import { toastQueue, whenToastCloses } from '@kit/states/Toast.store';
import { useStrings } from '@kit/strings';
import { usePageLink } from './pageLinks';
import { SOFT_LAUNCH_NOTICE } from './softLaunch';
import strings from './strings.en.json';

/** This browser's mark that the welcome was shown ("1"). */
export const SOFT_LAUNCH_SEEN_KEY = 'hub.v3.softlaunch_seen';
/** How long it stays while nobody holds it. */
export const VISIBLE_MS = 8000;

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

/** Whether this load shows it: the switch, then (fixtures) the preview parameter, else not yet seen in this browser. */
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
    // Refused storage: it shows once per load instead.
  }
}

/** Stands for the word "Support" while the sentences are parted. */
const SLOT = '\u0001';
/** The sentences before the one that holds SLOT, and the rest. A sentence ends with its sign, in any of the Hub's languages. */
export function partedAtSupport(text: string): [title: string, body: string] {
  const before = text.slice(0, Math.max(0, text.indexOf(SLOT)));
  const end = Math.max(...['.', '!', '?', '。', '！', '？'].map((sign) => before.lastIndexOf(sign))) + 1;
  return end > 0 ? [text.slice(0, end).trim(), text.slice(end).trim()] : [text, ''];
}

const watchTab = (onChange: () => void) => {
  document.addEventListener('visibilitychange', onChange);
  return () => document.removeEventListener('visibilitychange', onChange);
};
/** The tab is in sight (not hidden behind another tab or minimised). */
const tabInSight = () => document.visibilityState !== 'hidden';

/** The kit holds the toasts' time itself: focus or a mouse is on them, or a phone's tray leaves them no room. It starts the
 *  time again when that ends. A finger leaves :hover behind and holds nothing. */
const held = () => {
  const region = document.querySelector('[data-hub-toasts]');
  if (!region) return false;
  const mouse = window.matchMedia?.('(hover: hover)').matches === true && region.matches(':hover');
  return mouse || region.contains(document.activeElement) || region.getAttribute('data-tray') === 'queued';
};

export interface SoftLaunchNoticeProps {
  /** The switch (default SOFT_LAUNCH_NOTICE). */
  on?: boolean;
  /** Focus mode: it waits until that is over. */
  hidden?: boolean;
}

/** Shows the welcome once; draws nothing itself. */
export function SoftLaunchNotice({ on = SOFT_LAUNCH_NOTICE, hidden = false }: SoftLaunchNoticeProps) {
  const t = useStrings(strings);
  const go = useGo();
  const support = usePageLink('support');
  const shown = useRef(false);
  const [up, setUp] = useState<string | null>(null);
  const inSight = useSyncExternalStore(watchTab, tabInSight, () => true);

  useEffect(() => {
    if (shown.current || hidden || !inSight || !softLaunchWanted(on)) return;
    shown.current = true;
    markSeen();
    const word = t('softLaunch.support');
    const [title, body] = partedAtSupport(t('softLaunch.text', { support: SLOT })).map((x) => x.replace(SLOT, word)) as [string, string];
    // A token session is refused the Support page (base-only): the word stays plain there.
    const href = capture().page?.kind === 'token' ? undefined : support?.href;
    const key = showToast({ tone: 'info', title, clearOfBoxes: true,...(body ? { body } : {}), ...(href ? { action: { label: word, onAction: () => go(href), from: 'any' as const } } : {}) }, VISIBLE_MS);
    setUp(key);
    whenToastCloses(key, () => setUp(null));
  }, [on, hidden, inSight, t, go, support]);

  // Behind another tab nobody reads it: its time goes on when the tab is back.
  useEffect(() => {
    if (up === null || inSight) return undefined;
    toastQueue().pauseAll();
    return () => {
      if (!held()) toastQueue().resumeAll();
    };
  }, [up, inSight]);

  return null;
}
