// Share the browser's install prompt and dismissal state between Home and Account.
import { hostEnv, isStandalone, platformOf, readEnv } from '@core';
import { guideFor, installPath, type Guide, type InstallNavigator, type InstallPath, type InstallPrompt } from './logic';

const dismissedKey = 'hub.v3.installDismissed';
const media = window.matchMedia?.('(display-mode: standalone)');
const subscribers = new Set<() => void>();
let saved: InstallPrompt | undefined;
type Status = 'idle' | 'waiting' | 'installed' | 'cancelled' | 'steps';
let status: Status = 'idle';
let dismissedHere = false;

// A fixture preview never opens a real prompt or changes this browser's preference.
function fixture() {
  if (!import.meta.env.DEV || !__HUB_FIXTURES__) return null;
  return new URLSearchParams(location.hash.split('?')[1]).get('installPreview');
}
let preview = fixture();

function previewPath(state: string): InstallPath {
  switch (state) {
    case 'standalone': return installPath({}, true);
    case 'native': return installPath({ install: async () => undefined }, false);
    case 'pending': return installPath({ install: () => new Promise(() => {}) }, false);
    case 'abort':
    case 'error':
      return installPath({ install: async () => { throw new DOMException('', state === 'abort' ? 'AbortError' : 'NotAllowedError'); } }, false);
    case 'prompt':
    case 'dismiss':
      if (status === 'cancelled') return installPath({}, false);
      return installPath({}, false, { prompt: async () => undefined, userChoice: Promise.resolve({ outcome: state === 'prompt' ? 'accepted' : 'dismissed' }) });
    default: return installPath({}, false);
  }
}

/** Choose the guide for the current browser or fixture. */
export function instructions(): Guide {
  switch (preview) {
    case 'ios': case 'mac': case 'android': case 'firefoxAndroid': case 'firefox': case 'chrome': case 'edge': case 'other': return preview;
    case 'prompt': case 'dismiss': return 'android';
    default: return guideFor(platformOf(readEnv()));
  }
}

function path(): InstallPath {
  if (isStandalone() || window.top !== window || !hostEnv().secureContext) return { kind: 'hidden' };
  if (preview) return previewPath(preview);
  return installPath(navigator as InstallNavigator, !!media?.matches, saved);
}

function dismissed() {
  if (preview) return false;
  if (dismissedHere) return true;
  try { return hostEnv().local?.getItem(dismissedKey) === '1'; } catch { return false; }
}

function snapshot() {
  return { path: path(), status, dismissed: dismissed() };
}
let current = snapshot();
/** Return the current installation snapshot. */
export const readInstall = () => current;

function refresh() {
  current = snapshot();
  for (const notify of subscribers) notify();
}

/** Subscribe to prompt, installation and dismissal changes. */
export function subscribeInstall(notify: () => void) {
  subscribers.add(notify);
  return () => { subscribers.delete(notify); };
}

media?.addEventListener?.('change', refresh);
if (import.meta.env.DEV && __HUB_FIXTURES__) {
  window.addEventListener('hashchange', () => {
    const next = fixture();
    if (next !== preview) {
      preview = next;
      status = 'idle';
      refresh();
    }
  });
}
hostEnv().onExternalChange((area, key) => {
  if (area === 'local' && (key === null || key === dismissedKey)) refresh();
});

/** The Home manifest receives these events even when neither lazy page is on screen. */
export function rememberPrompt(event: Event) {
  if (preview || status === 'installed' || !('prompt' in event) || typeof event.prompt !== 'function' || !('userChoice' in event)) return;
  saved = event as Event & InstallPrompt;
  refresh();
}

/** Remember that this browser no longer needs the Home suggestion. */
export function dismissCard() {
  if (!preview) {
    dismissedHere = true;
    try { hostEnv().local?.setItem(dismissedKey, '1'); } catch { /* Remember it for this tab. */ }
  }
  refresh();
}

/** Clear the prompt once the browser reports installation. */
export function appInstalled() {
  status = 'installed';
  saved = undefined;
  dismissCard();
}

/** Start one install request from the user's button press. */
export async function requestInstall() {
  const action = path();
  if (status === 'waiting' || status === 'installed' || (action.kind !== 'install' && action.kind !== 'prompt')) return;
  // Chromium grants just one use, even if the person closes its prompt.
  if (action.kind === 'prompt') saved = undefined;
  const source = preview;
  status = 'waiting';
  const pending = action.start();
  refresh();
  const result = await pending;
  if (source !== preview || current.status === 'installed') return;
  if (result === 'installed') {
    appInstalled();
  } else {
    status = result;
    refresh();
  }
  return result;
}
