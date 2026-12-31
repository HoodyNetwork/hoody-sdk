// What one can do with a browser: the "..." of its window and of its row in the left menu. Restart and stop open the window that asks.
import { portAddress } from '@core';
import { openOutside, useStrings, type MenuEntry } from '@kit';
import { useLogsEntry } from '../logs/links';
import { check } from './data';
import insideStrings from './inside/strings.en.json';
import { targetOf, type Item } from './logic';
import strings from './strings.en.json';
import type { Act } from './useAct';

type Of = Pick<Item, 'computer' | 'index' | 'available' | 'entry'>;

/** `act`: only where the browser itself is shown, a change is sent from there alone. `board`: its Board, or the way onto one. */
export function useBrowserEntries(): (at: Of, o: { openWindow: (name: string) => void; act?: Act; board?: readonly MenuEntry[] }) => MenuEntry[] {
  const t = useStrings(strings);
  const ti = useStrings(insideStrings);
  const logs = useLogsEntry();
  return (at, { openWindow, act, board = [] }) => {
    const { entry } = at;
    const session = entry?.error ? undefined : entry?.session;
    const running = at.available && session?.state === 'running' && !session.attached;
    const locked = !entry || !!entry.busy || !!entry.reading || !!entry.hold;
    const usable = running && !entry?.hold && !session.handoff;
    const target = targetOf(at);
    const url = portAddress(target.project, target.container, at.index, 'browser');
    const active = entry?.tabs?.some((tab) => tab.active);
    return [
      { id: 'check', label: t('refresh'), icon: 'reload', onAction: () => { void check(at); } },
      ...(running && !entry?.hold ? board : []),
      ...(usable && active && session.visible ? [{ id: 'address', label: t('addressTabs'), icon: 'search' as const, onAction: () => openWindow('address') }] : []),
      ...(usable && url ? [{ id: 'controls', label: t('controls'), icon: 'external' as const, onAction: () => { openOutside(url + '/?start=false'); } }] : []),
      // What its pages reported: the console in its own window, which a browser that runs has.
      ...(usable ? logs({ here: () => openWindow('logs') }) : []),
      ...(usable && !locked ? [
        ...(session.engine === 'chromium' ? [{ id: 'captcha', label: ti('captcha'), icon: 'eye' as const, onAction: () => openWindow('captcha') }] : []),
        ...(act && (!entry?.recording || entry.recording.state === 'stopped') ? [{ id: 'record', label: t('record'), icon: 'play' as const, onAction: () => act('record') }] : []),
        { id: 'restart', label: t('restart'), icon: 'reload' as const, onAction: () => openWindow('restart') },
        { id: 'stop', label: t('stop'), icon: 'stop' as const, onAction: () => openWindow('stop') },
      ] : []),
    ];
  };
}
