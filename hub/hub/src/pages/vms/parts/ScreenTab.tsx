// The Screen tab of one VM, shared by the browser (Screen.tsx, which draws the screen in a frame) and the terminal
// (Screen.term.tsx, which hands the screen off to the web Hub): one copy of the rules around the screen. It imports no
// stylesheet, so the terminal Hub loads it too.
//
// The screen's address is only one the Hub builds itself (core portAddress for the computer and the VM's display
// number), never a field of an answer, and carries no token. A screen that cannot be shown says why in one line: the VM
// has no screen, it is not running, its address is not known, or the Hub itself is shown inside another page.
//
// Keys (Ctrl+Alt+Del, Enter) go to a running VM, one request per press. A press whose answer was lost may have been
// typed: it is held, never sent again by itself, and no read can confirm it, so the band says to look at the screen.
import { isFramed, portAddress, refusal } from '@core';
import { AddressField, AnatomySection, Band, HeldBand, SettingRow, useStrings, type ActionSpec, type SectionState } from '@kit';
import { useState, type ReactNode } from 'react';
import { useSendKeys, type KeyChord } from '../create';
import type { Host } from '../data';
import type { VmReady } from '../logic';
import strings from '../strings.en.json';
import { isVmUnsure } from './unsure';

/** Why a VM's screen cannot be shown now, or null when it can. */
export type ScreenBlock = 'headless' | 'notRunning' | 'framed' | 'noAddress' | null;

/** The display numbers a VM can have. */
export const DISPLAY_MAX = 9999;

/** A display number a VM can have (1 to DISPLAY_MAX). */
export function displayOk(display: number | null): display is number {
  return display !== null && Number.isInteger(display) && display >= 1 && display <= DISPLAY_MAX;
}

/** The address of a VM's screen: the computer's display address for the VM's display number; '' when it cannot be built. */
export function screenAddress(host: Pick<Host, 'target'>, display: number | null): string {
  if (!host.target || !displayOk(display)) return '';
  return portAddress(host.target.project, host.target.container, display, 'display');
}

/** Explain why the VM screen cannot open in this context. */
export function screenBlock(vm: VmReady, address: string, framed: boolean): ScreenBlock {
  if (vm.spec.display === null) return 'headless';
  if (vm.state !== 'Running' && vm.state !== 'Paused') return 'notRunning';
  if (!address) return 'noAddress';
  return framed ? 'framed' : null;
}

/** The tab around the screen: why it cannot be shown, its address, the keys and their notices. `children` is the screen's
 *  own place (the browser's frame, the terminal's hand-off): the caller passes it only while screenBlock is null. */
export function ScreenSection({ vm, host, children }: { vm: VmReady; host: Host; children?: ReactNode }) {
  const t = useStrings(strings);
  const framed = isFramed();
  // A press refused because the reads on screen do not agree on which VM holds this name (a key goes by name).
  const [unsure, setUnsure] = useState(false);
  const url = screenAddress(host, vm.spec.display);
  const block = screenBlock(vm, url, framed);
  const keys = useSendKeys(host.target, vm.vmId, vm.name);
  const [heldNote, setHeldNote] = useState<string | undefined>(undefined);
  const heldChord = keys.held ? (keys.held.chord === 'enter' ? 'enter' : 'ctrlAltDel') : null;

  // Keys reach only a running VM that still answers; every other case says why on the button.
  const keysOff = framed ? t('screen.keys.framed')
    : vm.state !== 'Running' ? t('screen.keys.notRunning')
    : vm.monitorStalled ? t('screen.keys.stalled')
    : !host.target || vm.vmId === null ? t('screen.keys.noId')
    : keys.held ? t('screen.keys.held')
    : undefined;
  const press = (chord: KeyChord) => {
    if (keysOff !== undefined || !host.target || vm.vmId === null) return;
    // Asked at the press, not at render: the VM's screen notes it after every read.
    const refused = isVmUnsure(vm.name);
    setUnsure(refused);
    if (refused) return;
    setHeldNote(undefined);
    void keys.run({ target: host.target, name: vm.name, vmId: vm.vmId, chord });
  };
  const key = (chord: KeyChord): ActionSpec => ({ id: chord, label: t(`screen.keys.${chord}`), dismiss: true, onPress: () => press(chord), busy: keys.busy, ...(keysOff !== undefined ? { disabledReason: keysOff } : {}) });
  const failed = keys.outcome && keys.outcome.kind !== 'done' && keys.outcome.kind !== 'pending' ? keys.outcome : undefined;
  // The keys stand beside a screen that is there (shown, or kept out of a framed Hub): on a paused, stalled or framed VM,
  // or one with a held press, they stay greyed with the reason (keysOff). A VM with no screen to show offers none.
  const showKeys = block === null || block === 'framed';
  const sectionState: SectionState =
    block === 'notRunning' || block === 'headless' || block === 'noAddress'
      ? {
          kind: 'notHere',
          icon: 'computer',
          title: t(block === 'notRunning' ? 'screen.none.notRunning.title' : block === 'headless' ? 'screen.none.headless.title' : 'screen.title'),
          body: t(`screen.none.${block}`),
        }
      : { kind: 'ready' };

  return (
    <AnatomySection
      id="vm-screen"
      title={t('screen.title')}
      info={block === null ? t('screen.info') : undefined}
      state={sectionState}
      note={block === 'framed' ? t('screen.none.framed') : undefined}
      notePlacement="header"
      actions={showKeys ? { secondary: [key('ctrlAltDel'), key('enter')] } : undefined}
      notices={
        heldChord ? (
          <HeldBand
            overlayId="vms-screen-keys-held"
            text={t('screen.keys.heldText', { keys: t(`screen.keys.${heldChord}`), vm: vm.name })}
            readOnly={keys.elsewhere !== null}
            note={heldNote}
            onCheck={async () => {
              // Nothing the VM program can be asked proves a key press: the check reads nothing new and says so.
              await keys.check();
              setHeldNote(t('screen.keys.noProof'));
            }}
            attempt={keys.hold}
            onDismiss={() => keys.stopTracking()}
          />
        ) : unsure ? (
          <Band tone="warn" /* noDetails: nothing was sent; the page's own reads disagree, no request failed */>{t('screen.keys.unsure')}</Band>
        ) : failed ? (
          <Band tone="warn" error={refusal(failed)}>{t('screen.keys.failed')}</Band>
        ) : undefined
      }
    >
      {block === null || block === 'framed' ? (
        <SettingRow fact label={t('screen.address')}>
          <AddressField url={url} label={t('screen.address')} resetKey={url} />
        </SettingRow>
      ) : null}
      {block === null ? children : null}
    </AnatomySection>
  );
}
