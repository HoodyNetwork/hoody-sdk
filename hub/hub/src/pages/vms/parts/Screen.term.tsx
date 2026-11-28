// The Screen tab of one VM in a terminal. A VM's screen is a picture in a browser frame, which a terminal cannot draw:
// the frame's place is a hand-off to the web Hub. Everything around it is the tab's shared rules (ScreenTab.tsx, the
// web's too): why the screen cannot be shown, the screen's own address with Copy, Open and QR, and the keys a browser
// cannot send (Ctrl+Alt+Del, Enter), sent to a running VM, one request per press; a press whose answer was lost is held
// and never sent again by itself.
import { Handoff, useStrings } from '@kit';
import type { Host } from '../data';
import type { VmReady } from '../logic';
import strings from '../strings.en.json';
import type * as Web from './Screen';
import { ScreenSection } from './ScreenTab';

export { DISPLAY_MAX, displayOk, screenAddress, screenBlock, type ScreenBlock } from './ScreenTab';

export const Screen: typeof Web.Screen = ({ vm, host }: { vm: VmReady; host: Host }) => {
  const t = useStrings(strings);
  // ScreenSection draws its child only while the screen could be shown (screenBlock null): the frame's place.
  return (
    <ScreenSection vm={vm} host={host}>
      <Handoff reason={t('term.screen.reason')} what={t('term.screen.what')} />
    </ScreenSection>
  );
};
