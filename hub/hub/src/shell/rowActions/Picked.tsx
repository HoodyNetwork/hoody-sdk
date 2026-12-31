// Choosing several computers in the left list: the box on a row, and the bar at the foot of the list with what can be done with all
// of them. The questions and what came of each computer are the Computers page's own (quick/Together.tsx, ?bulk=).
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { computerSel, useCan } from '@core';
import { ActionMenu, Checkbox, IconButton, useGo } from '@kit';
import { keyWithin } from '@kit/keyWithin';
import type { MenuAction } from '@kit/overlays/Menu.model';
import { quick } from '@kit/quick/ask';
import { useStrings } from '@kit/strings';
import { shownStateOf, type ShellComputer } from '../context';
import { picked } from './picked';
import strings from './strings.en.json';
import s from './Picked.module.css';

const none: ReadonlySet<string> = new Set();
const usePicked = () => useSyncExternalStore(picked.subscribe, picked.all, () => none);

/** The rows in the order they stand in, folded groups left out: a range covers what the person sees. */
const inSight = (at: Element): string[] => [...(at.closest('[data-column]') ?? document).querySelectorAll<HTMLElement>('[data-pick]')].map((x) => x.dataset.pick ?? '');

/** The box of one row: over the computer's square, while the pointer or the keyboard is on the row or any is chosen. */
export function PickBox({ id, name }: { id: string; name: string }) {
  const t = useStrings(strings);
  const on = useSyncExternalStore(picked.subscribe, () => picked.has(id), () => false);
  const any = useSyncExternalStore(picked.subscribe, () => picked.all().size > 0, () => false);
  const box = useRef<HTMLSpanElement>(null);
  const range = useRef(false);
  const shift = (e: { shiftKey: boolean }) => { range.current = e.shiftKey; };
  return (
    <span ref={box} {...keyWithin} className={s.box} data-pick={id} data-any={any || undefined} title={t(any ? 'choose.range' : 'choose')} onPointerDownCapture={shift} onKeyDownCapture={shift}>
      <Checkbox aria-label={t('choose.named', { name })} isSelected={on} excludeFromTabOrder
        onChange={() => { if (box.current) picked.press(id, inSight(box.current), range.current); }} />
    </span>
  );
}

/** The same from the row's menu: for the keyboard, and for a finger, which has no hover to show the box. */
export function useChooseEntry(id: string): MenuAction {
  const t = useStrings(strings);
  const on = useSyncExternalStore(picked.subscribe, () => picked.has(id), () => false);
  return { id: 'choose', label: t(on ? 'choose.not' : 'choose'), onAction: () => picked.press(id, [], false) };
}

export function PickedBar({ computers }: { computers: readonly ShellComputer[] }) {
  const t = useStrings(strings);
  const go = useGo();
  const chosen = usePicked();
  useEffect(() => { picked.keep(new Set(computers.map((c) => c.id))); }, [computers]);
  useEffect(() => () => picked.clear(), []);
  // A snapshot needs both rights, as in the menu of one computer.
  const [mayFeature, mayUpdate] = [useCan('computers.features.snapshots'), useCan('computers.update')];
  const maySnap = mayFeature && mayUpdate;
  const [mayStart, mayStop, mayRestart, mayRealms] = [useCan('computers.actions.start'), useCan('computers.actions.stop'), useCan('computers.actions.restart'), useCan('account')];
  const rows = computers.filter((c) => chosen.has(c.id));
  if (!rows.length) return null;
  // The page asks only for computers that can do it: those that cannot are left out here, and the words say for how many it is.
  const which = (may: boolean, ...states: string[]) => (may ? rows.filter((c) => states.includes(shownStateOf(c) ?? '')) : []);
  const [restarts, stops, starts] = [which(mayRestart, 'running', 'failed'), which(mayStop, 'running'), which(mayStart, 'stopped', 'paused')];
  const ask = (kind: 'snapshot' | 'realms') => {
    go(`/computers?bulk=${[kind, ...rows.map(computerSel)].map(encodeURIComponent).join(',')}`);
    picked.clear();
  };
  // Asked and told beside the page that is open; who says no to the question keeps the choice.
  const change = (act: 'start' | 'stop' | 'restart', these: readonly ShellComputer[]) => quick.ask(act, these.map((c) => c.id), picked.clear);
  return (
    <div className={s.bar} role="toolbar" aria-label={t('bar')}>
      <span className={s.count} role="status" /* role: how many are chosen changes with each press */>{t('chosen', { count: rows.length })}</span>
      {maySnap && <IconButton size="sm" icon="camera" label={t('snapshot')} onPress={() => ask('snapshot')} />}
      {mayRestart && <IconButton size="sm" icon="reload" label={t('restart', { count: restarts.length })} {...(restarts.length ? {} : { isDisabled: true, disabledReason: t('none.run') })} onPress={() => change('restart', restarts)} />}
      {(maySnap || mayRealms || restarts.length > 0 || starts.length > 0 || stops.length > 0) && <ActionMenu size="sm" label={t('more')} items={[
        // The two signs again, in words; a start and a stop only while there is one to start or stop.
        ...(maySnap ? [{ id: 'snapshot', label: t('snapshot'), icon: 'camera' as const, opens: true, onAction: () => ask('snapshot') }] : []),
        ...(restarts.length ? [{ id: 'restart', label: t('restart', { count: restarts.length }), icon: 'reload' as const, opens: true, onAction: () => change('restart', restarts) }] : []),
        ...(starts.length ? [{ id: 'start', label: t('start', { count: starts.length }), icon: 'play' as const, onAction: () => change('start', starts) }] : []),
        ...(stops.length ? [{ id: 'stop', label: t('stop', { count: stops.length }), icon: 'stop' as const, opens: true, onAction: () => change('stop', stops) }] : []),
        ...(mayRealms ? [{ id: 'realms', label: t('realm'), icon: 'realm' as const, opens: true, onAction: () => ask('realms') }] : []),
      ]} />}
      <IconButton size="sm" icon="x" label={t('clear')} onPress={() => picked.clear()} />
    </div>
  );
}
