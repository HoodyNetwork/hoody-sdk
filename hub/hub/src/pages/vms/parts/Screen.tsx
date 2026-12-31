// The Screen tab of one VM in a browser: the tab's rules are ScreenTab.tsx's (shared with the terminal); this file
// draws the screen itself inside the Hub.
//
// The frame follows core's display-frame rules (sandbox, allow list for exactly that address, no referrer). It may
// read this device's clipboard only when the platform says the computer is in the signed-in account's own project
// (core agentComputerOwner, read once per computer): a computer another account shares, or one whose owner could not
// be read, gets no clipboard-read. A cross-origin frame cannot be read, so the page knows only whether something
// loaded: with no load event in 20 s it says so and offers a new tab. Inside another page no frame is drawn, only the
// address with Open (ScreenTab.tsx).
import { agentComputerOwner, capture, DISPLAY_FRAME_SANDBOX, DISPLAY_FRAME_SLOW_MS, displayFrameAllow, fixtureModeActive, isFramed, type Target } from '@core';
import { Band, LiveView, ProgramDoor, focusSection, useStrings } from '@kit';
import { useEffect, useRef, useState } from 'react';
import type { Host } from '../data';
import type { VmReady } from '../logic';
import strings from '../strings.en.json';
import s from './Screen.module.css';
import { ScreenSection, screenAddress, screenBlock } from './ScreenTab';

export { DISPLAY_MAX, displayOk, screenAddress, screenBlock, type ScreenBlock } from './ScreenTab';

/** How long the frame waits for the owner's answer before it loads without the clipboard grant. */
const OWNER_WAIT_MS = 4000;

/** Whether the platform says `target` is a computer of the signed-in account's own project: read once per computer
 *  (core agentComputerOwner: the project's owner is this account and the computer is in that project). null while the
 *  read is out (at most OWNER_WAIT_MS), so the frame loads once with its grant; false for any other answer (another
 *  account's, not readable, the Hub moved on) and once the wait is over. */
function useOwnComputer(target: Target | null): boolean | null {
  const key = target ? `${target.project.id}/${target.container.id}` : '';
  const at = useRef(target);
  at.current = target;
  const [answer, setAnswer] = useState<{ key: string; mine: boolean } | null>(null);
  useEffect(() => {
    const t = at.current;
    if (!key || !t) return;
    let on = true;
    const settle = (mine: boolean) => { if (on) setAnswer({ key, mine }); };
    // No answer yet: the frame loads without the grant; a later 'mine' still loads it again with it.
    const wait = setTimeout(() => setAnswer((a) => (a?.key === key ? a : { key, mine: false })), OWNER_WAIT_MS);
    agentComputerOwner(capture(t), t).then((r) => { clearTimeout(wait); settle(r === 'mine'); }, () => { clearTimeout(wait); settle(false); });
    return () => { on = false; clearTimeout(wait); };
  }, [key]);
  if (key === '') return false;
  return answer?.key === key ? answer.mine : null;
}

export function Screen({ vm, host }: { vm: VmReady; host: Host }) {
  const t = useStrings(strings);
  const own = useOwnComputer(host.target);
  const [opening, setOpening] = useState(true);
  const url = screenAddress(host, vm.spec.display);
  const shown = screenBlock(vm, url, isFramed()) === null;
  return (
    <ScreenSection vm={vm} host={host}>
      {/* Keyed on the clipboard grant too: a frame's allow list counts only when it loads, so a grant that comes later is a
          new frame. The frame waits for the owner's answer (its box keeps the place), so an owner's screen loads once. */}
      {!shown ? null : (
        // This tab is opened to see the screen, so it starts by itself. The address and its ways out stand above it.
        <LiveView kind="vm" start="self" opening={opening} halted={vm.state === 'Paused'} className={s.live} title={t('screen.frame', { vm: vm.name })} address={url} leave={t('screen.leave')} onLeave={() => void focusSection('vm-screen')}>
          {() => (own === null
            ? <div className={s.box} data-screen="loading"><p className={s.wait} role="status">{t('screen.wait')}</p></div>
            : <Frame key={`${url}#${own ? 'own' : 'other'}`} url={url} own={own} title={t('screen.frame', { vm: vm.name })} vm={vm.name} onOpening={setOpening} />)}
        </LiveView>
      )}
    </ScreenSection>
  );
}

/** The sample Hub only: what a VM that waits for its login shows. */
const sampleLogin = (vm: string) => `Debian GNU/Linux 13 ${vm} tty1\n\n${vm} login: _`;

/** The frame. The address above it has Copy, Open and QR; the way out of it (a focused frame keeps every key) is in the bar. */
function Frame({ url, own, title, vm, onOpening }: { url: string; own: boolean; title: string; vm: string; onOpening: (is: boolean) => void }) {
  const t = useStrings(strings);
  const [loaded, setLoaded] = useState(false);
  const [slow, setSlow] = useState(false);
  /** The computer asks for a login the Hub does not have: Sign in stands in the frame's place (kit ProgramDoor). */
  const [asks, setAsks] = useState(false);
  useEffect(() => { onOpening(!loaded); }, [onOpening, loaded]);
  useEffect(() => {
    if (loaded || asks) return;
    const id = setTimeout(() => setSlow(true), DISPLAY_FRAME_SLOW_MS);
    return () => clearTimeout(id);
  }, [loaded, asks]);
  return (
      <div className={s.box} data-screen={loaded ? 'loaded' : asks ? 'asks' : 'loading'}>
        {loaded || asks ? null : <p className={s.wait} role="status">{t('screen.wait')}</p>}
        <ProgramDoor href={url} onAsks={setAsks}>
          <iframe className={s.frame} src={url} title={title} sandbox={DISPLAY_FRAME_SANDBOX} allow={displayFrameAllow([url], { clipboardRead: own })} referrerPolicy="no-referrer" onLoad={() => setLoaded(true)} />
        </ProgramDoor>
        {__HUB_FIXTURES__ && !slow && !asks && fixtureModeActive() ? <pre className={s.console} aria-hidden="true" translate="no" /* reason: the sample's picture of a screen that waits for its login, not code or JSON */>{sampleLogin(vm)}</pre> : null}
        {slow && !loaded && !asks ? (
          <div className={s.slow}>
            <Band tone="neutral" /* noDetails: nothing failed that the Hub can read; a cross-origin frame gives no error, only no load event */>
              {t('screen.slow')}
            </Band>
          </div>
        ) : null}
      </div>
  );
}
