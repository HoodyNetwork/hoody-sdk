// The Screen tab of one VM in a browser: the tab's rules are ScreenTab.tsx's (shared with the terminal); this file
// draws the screen itself inside the Hub.
//
// The frame follows core's display-frame rules (sandbox, allow list for exactly that address, no referrer). It may
// read this device's clipboard only when the platform says the computer is in the signed-in account's own project
// (core agentComputerOwner, read once per computer): a computer another account shares, or one whose owner could not
// be read, gets no clipboard-read. A cross-origin frame cannot be read, so the page knows only whether something
// loaded: with no load event in 20 s it says so and offers a new tab. Inside another page no frame is drawn, only the
// address with Open (ScreenTab.tsx).
import { agentComputerOwner, capture, DISPLAY_FRAME_SANDBOX, DISPLAY_FRAME_SLOW_MS, displayFrameAllow, isFramed, type Target } from '@core';
import { Band, InlineActions, focusSection, useStrings } from '@kit';
import { useEffect, useRef, useState } from 'react';
import type { Host } from '../data';
import type { VmReady } from '../logic';
import strings from '../strings.en.json';
import s from './Screen.module.css';
import { ScreenSection, screenAddress, screenBlock } from './ScreenTab';

export { DISPLAY_MAX, displayOk, screenAddress, screenBlock, type ScreenBlock } from './ScreenTab';

/** Whether the platform says `target` is a computer of the signed-in account's own project: read once per computer
 *  (core agentComputerOwner: the project's owner is this account and the computer is in that project). false until it
 *  answered, and for any other answer (another account's, not readable, the Hub moved on). */
function useOwnComputer(target: Target | null): boolean {
  const key = target ? `${target.project.id}/${target.container.id}` : '';
  const at = useRef(target);
  at.current = target;
  const [mine, setMine] = useState<string | null>(null);
  useEffect(() => {
    const t = at.current;
    if (!key || !t) return;
    let on = true;
    agentComputerOwner(capture(t), t).then((r) => { if (on) setMine(r === 'mine' ? key : null); }, () => { if (on) setMine(null); });
    return () => { on = false; };
  }, [key]);
  return key !== '' && mine === key;
}

export function Screen({ vm, host }: { vm: VmReady; host: Host }) {
  const t = useStrings(strings);
  const own = useOwnComputer(host.target);
  const url = screenAddress(host, vm.spec.display);
  return (
    <ScreenSection vm={vm} host={host}>
      {/* Keyed on the clipboard grant too: a frame's allow list counts only when it loads, so the owner's answer is a new frame. */}
      {screenBlock(vm, url, isFramed()) === null ? <Frame key={`${url}#${own ? 'own' : 'other'}`} url={url} own={own} title={t('screen.frame', { vm: vm.name })} /> : null}
    </ScreenSection>
  );
}

/** The frame and the way out of it (a focused frame keeps every key). The address above it has Copy, Open and QR. */
function Frame({ url, own, title }: { url: string; own: boolean; title: string }) {
  const t = useStrings(strings);
  const [loaded, setLoaded] = useState(false);
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (loaded) return;
    const id = setTimeout(() => setSlow(true), DISPLAY_FRAME_SLOW_MS);
    return () => clearTimeout(id);
  }, [loaded]);
  return (
    <>
      {slow && !loaded ? (
        <Band tone="neutral" /* noDetails: nothing failed that the Hub can read; a cross-origin frame gives no error, only no load event */>
          {t('screen.slow')}
        </Band>
      ) : null}
      <div className={s.box} data-screen={loaded ? 'loaded' : 'loading'}>
        <iframe className={s.frame} src={url} title={title} sandbox={DISPLAY_FRAME_SANDBOX} allow={displayFrameAllow([url], { clipboardRead: own })} referrerPolicy="no-referrer" onLoad={() => setLoaded(true)} />
      </div>
      <InlineActions
        label={t('screen.actions')}
        actions={[
          { id: 'leave', label: t('screen.leave'), onPress: () => void focusSection('vm-screen') },
        ]}
      />
    </>
  );
}
