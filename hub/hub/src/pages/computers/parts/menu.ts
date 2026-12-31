// The action menu of a computer: the same items in the table row, the detail header and the keyboard.
import type { MenuEntry, Translate } from '@kit';
import type strings from '../strings.en.json';
import { type Caps, allows, allowedOps, bucket, type Op } from '../logic';
import { canTakeNow } from '../snapshots/logic';
import type { Computer } from '../types';
import { programUrl } from '../urls';

export type ComputerAction =
  | Op
  | 'makeCurrent'
  | 'makeDefault'
  | 'rename'
  | 'realms'
  | 'ssh'
  | 'copy'
  | 'snapshot'
  | 'copyTerminal'
  | 'openTerminal'
  | 'delete'
  | 'logs';

type T = Translate<typeof strings>;

/** What the default computer adds to one computer's menu: its entry (Make default…, or the note), and why Delete is off. */
export interface DefaultMenu {
  entry?: MenuEntry;
  deleteOff?: string;
}

/** Why an action that needs a running computer is off: the next step for the computer's status. */
export function notRunningReason(status: string | undefined, tt: T): string {
  if (/^stopping$/i.test(String(status ?? ''))) return tt('menu.waitStopping');
  switch (bucket(status)) {
    case 'stopped': return tt('menu.startFirst');
    case 'starting': return tt('menu.waitStarting');
    case 'paused': return tt('menu.resumeFirst');
    case 'failed': return tt('menu.restartFirst');
    case 'gone': return tt('menu.deleting');
    default: return tt('menu.notRunning');
  }
}

/** Why a computer that is not running cannot be started from here (no Start or Resume is offered): it has expired,
 *  this sign-in may not start it, or its state needs another step first. */
export function noStartReason(c: Pick<Computer, 'status' | 'server_expired'>, tt: T): string {
  if (c.server_expired === true) return tt('run.noStartExpired');
  const b = bucket(c.status);
  return b === 'paused' || (b === 'stopped' && !/^stopping$/i.test(String(c.status ?? ''))) ? tt('run.stoppedNoStart') : notRunningReason(c.status, tt);
}

/** Menu entries for a computer; items the session may not do are left out. */
export function computerMenu(
  c: Computer,
  caps: Caps,
  current: boolean,
  tt: T,
  onAction: (c: Computer, a: ComputerAction) => void,
  opts: { terminal: boolean; logs: boolean; lifecycleOff?: string; /** Why nothing on it opens right now (a restart goes on). */ down?: string; defaults?: DefaultMenu; /** Outside the realm chosen at the top (elsewhere.ts): it can't be switched to there. */ elsewhere?: boolean; /** The one row "Copy" (copies.ts, the kit's useCopyEntry) in place of "Copy terminal URL", which its list holds. */ copies?: readonly MenuEntry[] } = { terminal: true, logs: true },
): MenuEntry[] {
  const item = (id: ComputerAction, label: string, extra: { icon?: 'play' | 'stop' | 'reload' | 'pen' | 'realm' | 'key' | 'computer-copy' | 'trash' | 'terminal' | 'arrow-right' | 'logs' | 'camera' | 'link'; tone?: 'danger'; description?: string } = {}): MenuEntry => ({
    id,
    label,
    onAction: () => onAction(c, id),
    ...extra,
  });
  // `lifecycleOff`: a start, stop or restart of this computer is out or held (ops.ts), so no new one can go: each
  // entry stays, off with that reason (a press would send nothing, and Stop or Restart would open a dead confirm).
  const lifecycle: MenuEntry[] = allowedOps(c, caps).map((op) => {
    const e = item(op, tt(`menu.${op}`), { icon: op === 'stop' ? 'stop' : op === 'restart' ? 'reload' : 'play' }) as Exclude<MenuEntry, '-'>;
    return opts.lifecycleOff ? { ...e, isDisabled: true, disabledReason: opts.lifecycleOff } : e;
  });
  const out: MenuEntry[] = [];
  // The line under the label says what it does, in short (the head button's tooltip has the whole sentence).
  if (!current) {
    const e = item('makeCurrent', tt('menu.makeCurrent', { name: c.name || tt('computer.this') }), { icon: 'arrow-right', ...(opts.elsewhere ? {} : { description: tt('menu.makeCurrent.note') }) }) as Exclude<MenuEntry, '-'>;
    out.push(opts.elsewhere ? { ...e, isDisabled: true, disabledReason: tt('goto.elsewhere', { name: c.name }) } : e);
  }
  const terminalUrl = programUrl(c, 'terminal');
  const noTerminal = terminalUrl ? {} : { isDisabled: true, disabledReason: tt('menu.noTerminal') };
  if (opts.terminal) out.push({ ...(item('openTerminal', tt('menu.openTerminal'), { icon: 'terminal' }) as Exclude<MenuEntry, '-'>), ...(opts.down ? { isDisabled: true, disabledReason: opts.down } : noTerminal) });
  out.push(...lifecycle);
  // See logs only where this load serves Logs (opts.logs: useOut().has.logs); else the entry would do nothing.
  if (opts.logs && c.status && /fail|error/i.test(c.status)) out.push(item('logs', tt('menu.logs'), { icon: 'logs' }));
  out.push('-');
  if (allows(caps, 'rename')) out.push(item('rename', tt('menu.rename'), { icon: 'pen' }));
  if (allows(caps, 'realms')) out.push(item('realms', tt('menu.realms'), { icon: 'realm' }));
  if (allows(caps, 'sshKey')) out.push(item('ssh', tt('menu.ssh'), { icon: 'key' }));
  // A second computer, not the two sheets: those stand for "Copy", in the same menu.
  if (allows(caps, 'copy')) out.push(item('copy', tt('menu.copy'), { icon: 'computer-copy' }));
  // Left out for a key without the snapshot rights (taking one also needs the update right); off with its reason for a
  // computer neither running nor stopped.
  if (allows(caps, 'snapshot') && allows(caps, 'rename')) {
    const e = item('snapshot', tt('menu.snapshot'), { icon: 'camera' }) as Exclude<MenuEntry, '-'>;
    out.push(canTakeNow(c.status) ? e : { ...e, isDisabled: true, disabledReason: tt('menu.snapshotState') });
  }
  // Copy stands with the rest of what is done with the computer: one row alone between two lines read as loose.
  // The terminal's address only: a conversation with the computer's agent is the Hub's own (AI), never a link.
  const term = item('copyTerminal', tt('menu.copyTerminal'), { icon: 'link' }) as Exclude<MenuEntry, '-'>;
  out.push(...(opts.copies ?? [terminalUrl ? { ...term, copy: terminalUrl } : { ...term, ...noTerminal }]));
  // The account's default (DefaultSwitch.tsx useDefaultMenu): "Make default…" (off with why when it can't be), or in a key
  // session or a realm view a static note in its place. Always the last of its group: it is off until the check has answered,
  // so a place of its own for the one that is off would move it while the menu is open.
  if (opts.defaults?.entry) out.push(opts.defaults.entry);
  if (allows(caps, 'delete')) {
    out.push('-');
    const del = item('delete', tt('menu.delete'), { icon: 'trash', tone: 'danger' }) as Exclude<MenuEntry, '-'>;
    // The live default is deleted only through the guided delete, from All realms in a sign-in session; elsewhere the
    // entry stays, off with where to go (nothing is sent).
    out.push(opts.defaults?.deleteOff ? { ...del, isDisabled: true, disabledReason: opts.defaults.deleteOff } : del);
  }
  return out;
}
