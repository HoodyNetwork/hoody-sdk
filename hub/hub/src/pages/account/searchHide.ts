// Jump to's places on Account that the view does not draw now (manifest searchHide; the shell loads this, never the
// page). A token (shared-access) session draws only the notice that the account's settings are not there (view.tsx
// SharedAccessNotice: shared access never holds 'account'), so every place and every command that opens a part of it
// is left out. A suspended account sees only its sessions and its security history, and no questions: every other place
// is left out, and so are the Change password and Set up two-step commands, whose sheets it never opens (logic.ts
// openableSheet). Set up two-step opens only while two-step sign-in reads off, so its command is left out while it is
// on or its status is not read (the two-step section stays: Turn off is there). The same reads as view.tsx: the
// session kind; the core's identity or the page's own, either saying suspended; the page's two-step status.
import { capture, hostEnv, useCore } from '@core';
import type { SearchHide } from '@kit';
import { useIdentity, useTwoFactor } from './data';
import { twoStepRead, type TwoStepRead } from './logic';

/** What Account leaves out for this account and session; null: it draws every place. `terminal`: the Security card is the
 *  web's alone (view.tsx); the terminal has a section for each of its lines. */
export function accountHide(state: { suspended: boolean; token: boolean; twoStep: TwoStepRead; terminal?: boolean }): SearchHide | null {
  if (state.token) return { only: [], commands: ['password', 'twofa', 'sessions'] };
  if (state.suspended) return { only: ['?section=sessions', '?section=history'], commands: ['password', 'twofa'] };
  const hide = state.terminal ? ['?section=security'] : [];
  if (state.twoStep !== 'off') return { hide, commands: ['twofa'] };
  return hide.length > 0 ? { hide } : null;
}

export default function useAccountSearchHide(): SearchHide | null {
  const identity = useIdentity();
  const twofa = useTwoFactor();
  const core = useCore().identity;
  return accountHide({
    suspended: core?.banned === true || identity.data?.banned === true,
    token: capture().page?.kind === 'token',
    twoStep: twoStepRead(twofa),
    terminal: hostEnv().browserPage !== true,
  });
}
