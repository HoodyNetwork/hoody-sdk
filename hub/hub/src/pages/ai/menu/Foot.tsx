// Pause and Stop everything as one control, the same at the head of what works in the menu and in the bar's window: Pause holds the agents of
// the computer in the top bar, Stop everything opens its window (shell/stop, by its address), which names what works by computer.
// The pause's store reads by itself, and again when the window gets the focus.
import { useEffect, useMemo } from 'react';
import { agent } from '@core';
import { ActionMenu, Button, PauseControl, createPauseStore, useHoldPause, usePauseToggle, usePauseView, useShellData, useStrings, useWindow, type MenuEntry } from '@kit';
import { subscribePause } from '@ask/io';
import { liveTarget } from '../liveTarget';
import { useChatsAt, type ChatsAt } from '../parts/data';
import { useSharedPause } from './pauseShare';
import strings from './foot.strings.en.json';
import s from './Foot.module.css';

function Both({ at, computer, stop }: { at: ChatsAt; computer: string; stop: () => void }) {
  const t = useStrings(strings);
  const cid = at.target.container.id;
  const pid = at.target.project.id;
  // eslint-disable-next-line react-hooks/exhaustive-deps -- one store per computer (the target object may be rebuilt)
  const pause = useMemo(() => createPauseStore({ api: agent.pauseApi(liveTarget(at.target)) }), [pid, cid]);
  useEffect(() => subscribePause(cid, (st) => pause.apply(st)), [pause, cid]);
  useSharedPause(cid, pause);
  // Held here too: what is drawn changes with the state, and that alone is no reason to read again.
  useHoldPause(pause);
  const toggle = usePauseToggle(pause);
  const { unsure, refused } = usePauseView(pause);
  // One button in every state, so rows below it never move when the state arrives: it says how the agents stand, its menu has the way out.
  const says = unsure ? t('state.unsure') : toggle?.busy ? toggle.label : toggle?.kind === 'resume' ? t('state.paused') : t('control');
  const first: MenuEntry = !toggle ? { id: 'again', icon: 'reload', label: t('again'), description: t(unsure ? 'unsure.help' : 'unread.help'), onAction: () => void pause.refresh() }
    : toggle.kind === 'resume' ? { id: 'resume', icon: 'play', label: t('resume', { computer }), isDisabled: toggle.isDisabled, onAction: toggle.run }
      : { id: 'pause', icon: 'pause', label: t('pause', { computer }), description: t('pause.help'), isDisabled: toggle.isDisabled, onAction: toggle.run };
  return (
    <>
      <ActionMenu label={t('control.name')} title={t('control.name')} placement="bottom end" items={[
        first,
        { id: 'stop', icon: 'stop', label: t('stop'), description: t('stop.help'), tone: 'danger', opens: true, onAction: stop },
      ]} trigger={<Button size="sm" variant="ghost" iconEnd="chevron-down" className={says === t('control') ? s.offer : s.stands}>{says}</Button>} />
      {/* The person's own change was refused: that and why. */}
      {refused && <PauseControl store={pause} computer={computer} refusalOnly />}
    </>
  );
}

function Stop({ onPress }: { onPress: () => void }) {
  const t = useStrings(strings);
  return <Button size="sm" variant="ghost" icon="stop" onPress={onPress}>{t('stop')}</Button>;
}

/** `onStop`: a window it stands in closes as the question opens. `nothing`: every computer was read and nothing works, so without a
 *  computer to pause there is nothing to press. */
export function AgentsControl({ onStop, nothing = false }: { onStop?: () => void; nothing?: boolean }) {
  const t = useStrings(strings);
  const at = useChatsAt();
  const cid = at?.target.container.id;
  const computer = useShellData().computers.find((c) => c.id === cid)?.name ?? '';
  const [, setOpen] = useWindow('menu-stop-agents');
  const stop = () => { onStop?.(); setOpen(true); };
  if (nothing && !at) return null;
  return (
    // data-menu-below: these are buttons of the kit, so the menu's own reset of its rows leaves them as they are (shell/AreasMenu.module.css).
    <section className={s.foot} data-menu-below="agents" aria-label={computer ? t('title', { computer }) : t('stop')}>
      {at ? <Both key={cid} at={at} computer={computer} stop={stop} /> : <Stop onPress={stop} />}
    </section>
  );
}
