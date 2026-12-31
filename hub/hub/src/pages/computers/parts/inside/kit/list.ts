// Every program of the Hoody Kit as the page of one computer offers it: its sign, its group, and where a press leads.
//
// Contract, in plain words:
//   - The programs with an address are links.ts KIT_PROGRAMS, never a second list; kit.programs.test.tsx fails when one is missing.
//   - Three more belong to the Kit and have a page of the Hub instead of an address to open: the AI, VMs and Tunnels.
//   - Left out as there: what only serves the others (daemon, run, logs, egress, the bare display).
import type { PixelSignName } from '@kit';
import type { KitProgramKey } from '../../../links';

export type KitKey = Exclude<KitProgramKey, 'workspaces'> | 'ai' | 'vms' | 'tunnels';
export type KitGroup = 'work' | 'build' | 'send' | 'code';

export interface KitEntry {
  readonly key: KitKey;
  readonly sign: PixelSignName;
  readonly group: KitGroup;
  /** Its service on the API page, where it has one. */
  readonly api?: string;
}

/** In the order shown. The first six are the ones in sight before anything is opened. */
export const KIT_LIST: readonly KitEntry[] = [
  { key: 'terminal', sign: 'terminal', group: 'work', api: 'terminal' },
  { key: 'screen', sign: 'screen', group: 'work', api: 'display' },
  { key: 'files', sign: 'folder', group: 'work', api: 'files' },
  { key: 'browser', sign: 'browser', group: 'work', api: 'browser' },
  { key: 'code', sign: 'code', group: 'work', api: 'code' },
  { key: 'notes', sign: 'book', group: 'work', api: 'notes' },
  { key: 'ai', sign: 'chat', group: 'build', api: 'agent' },
  { key: 'exec', sign: 'scripts', group: 'build', api: 'exec' },
  { key: 'cron', sign: 'schedule', group: 'build', api: 'cron' },
  { key: 'sqlite', sign: 'disk', group: 'build', api: 'sqlite' },
  { key: 'vms', sign: 'vm', group: 'build', api: 'vm' },
  { key: 'tunnels', sign: 'tunnel', group: 'send', api: 'tunnel' },
  { key: 'pipe', sign: 'sent', group: 'send', api: 'pipe' },
  { key: 'notifications', sign: 'bell', group: 'send', api: 'notifications' },
  { key: 'curl', sign: 'plug', group: 'code', api: 'curl' },
  { key: 'watch', sign: 'lens', group: 'code', api: 'watch' },
];

export const FIRST = 6;
export const GROUPS: readonly KitGroup[] = ['work', 'build', 'send', 'code'];
