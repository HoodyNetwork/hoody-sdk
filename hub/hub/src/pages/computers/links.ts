// Public hrefs of the computers page: the only file other pages may import from this folder.
import { lazy } from 'react';

/** The schedules of a computer were changed: the number beside Schedules in the left menu is read again. */
export { scheduleCountsAgain } from './countsAgain';

// A computer is addressed by core's computerSel (its name and the last twelve characters of its id), never by its full id. A link from
// before has its handle (name.last4): it opens while one computer has it, and asks when two do.
export const links = {
  list: '/computers',
  /** The list with only the computers that need a look (core computerNeedsLook), as its State filter shows them. */
  problems: '/computers?state=problems',
  servers: '/computers/servers',
  /** The Projects view, where a project's Computers tab deletes its expired computers. */
  projects: '/computers/projects',
  /** That project, open in the Projects view, by its handle. */
  project: (handle: string) => `/computers/projects?psel=${encodeURIComponent(handle)}&win=project-overview`,
  /** That server's panel in Servers, by its name, or by its id (`?server=<id or name>`). A computer's Overview and head
   *  link here by the computer's server id (parts/serverShown.ts). The key is read once and dropped, so no server id stays
   *  in the URL (parts/ServersView.tsx). */
  server: (key: string) => `/computers/servers?server=${encodeURIComponent(key)}`,
  item: (handle: string) => `/computers?sel=${encodeURIComponent(handle)}`,
  /** That computer's Connect tab, where its SSH key is set (the Account page's key list links here). The same URL
   *  Overview's Connect link opens (parts/Overview.tsx, use 'ssh'). */
  connect: (handle: string) => `/computers?sel=${encodeURIComponent(handle)}&tab=connect`,
  /** That computer's Desktop tab (its desktop in the Hub). */
  desktop: (handle: string) => `/computers?sel=${encodeURIComponent(handle)}&tab=desktop`,
  /** That computer's Programs tab (the Tunnels page's "no tunnel program" state links here). */
  programs: (handle: string) => `/computers?sel=${encodeURIComponent(handle)}&tab=programs`,
  /** That computer's Ports & addresses tab, where its access rules and published ports live. */
  ports: (handle: string) => `/computers?sel=${encodeURIComponent(handle)}&tab=ports`,
  /** That computer's Permissions tab: who can open its programs, its project's people, its realms, the firewall reminder. */
  permissions: (handle: string) => `/computers?sel=${encodeURIComponent(handle)}&tab=permissions`,
  /** That computer's Permissions tab with "Also open to everyone" in view and focused, and with `port` its field filled in
   *  (the keys `at` and `port` are dropped once read). Nothing is saved by the link. */
  openSites: (handle: string, port?: number) => `/computers?sel=${encodeURIComponent(handle)}&tab=permissions&at=open${port === undefined ? '' : `&port=${port}`}`,
  /** That computer's Settings with the window that changes its time zone (a schedule's times link here). */
  timezone: (handle: string) => `/computers?sel=${encodeURIComponent(handle)}&tab=settings&win=timezone`,
  /** That computer's Network tab (a firewall change that ended elsewhere links here). */
  network: (handle: string) => `/computers?sel=${encodeURIComponent(handle)}&tab=network`,
  /** That computer's Network tab with its Firewall section in view and focused (the key `at` is dropped once read). */
  firewall: (handle: string) => `/computers?sel=${encodeURIComponent(handle)}&tab=network&at=firewall`,
  /** That computer's Ports & addresses tab with its Aliases section in view and focused (the key `at` is dropped once read). */
  aliases: (handle: string) => `/computers?sel=${encodeURIComponent(handle)}&tab=ports&at=aliases`,
  /** The Get a computer drawer, opened (the key is dropped once read). */
  create: '/computers?new=1',
  /** The same, starting with that server. */
  createOn: (server: string) => `/computers?new=1&server=${encodeURIComponent(server)}`,
  /** The same drawer from the shell's Get a computer link (the key is dropped once read). */
  get: '/computers?get=1',
  /** The alias drawer of a computer (the key is dropped once read): for one port (Programs' per-port Create alias), or with
   *  no port, where the person types any port (`alias=new`: Programs' Create alias on its Aliases and domains section). */
  alias: (handle: string, port?: number) => `/computers?sel=${encodeURIComponent(handle)}&alias=${port === undefined ? 'new' : encodeURIComponent(String(port))}`,
} as const;

/** A Hoody Kit program a computer offers a link to: its key (the program.* string), its slug in a program address
 *  (https://<project>-<computer>-<slug>-<n>.<server>.<domain>), and how it is used: 'open', a page to open in a
 *  browser; 'code', an API with no page of its own, offered to copy only. */
export interface KitProgram {
  readonly key: string;
  readonly slug: string;
  readonly use: 'open' | 'code';
}

/** Every Hoody Kit program a computer's Connect tab links to, in the order shown. The Guide's Every link reads the same
 *  list. Desktop is the desktop address, as in Overview (urls.ts programUrl): `desktop-1` starts the desktop, while
 *  `display-1` is the screen of terminal 1. Left out on purpose: the control plane (daemon), plumbing (run, tunnel, logs,
 *  egress, cdp, d-tcp), the bare display viewer and the agent's own page (a conversation is the Hub's: AI).
 *  Every slug is the program's own name: where the address would be too long for a browser (Notifications), core's
 *  hostSegment takes the proxy's short name (app/conformance/programHosts.conformance.test.ts). */
export const KIT_PROGRAMS = [
  { key: 'terminal', slug: 'terminal', use: 'open' },
  { key: 'screen', slug: 'desktop', use: 'open' },
  { key: 'files', slug: 'files', use: 'open' },
  { key: 'browser', slug: 'browser', use: 'open' },
  { key: 'code', slug: 'code', use: 'open' },
  { key: 'notes', slug: 'notes', use: 'open' },
  { key: 'workspaces', slug: 'workspaces', use: 'open' },
  { key: 'sqlite', slug: 'sqlite', use: 'open' },
  { key: 'pipe', slug: 'pipe', use: 'open' },
  { key: 'cron', slug: 'cron', use: 'open' },
  { key: 'notifications', slug: 'notifications', use: 'open' },
  { key: 'exec', slug: 'exec', use: 'code' },
  { key: 'curl', slug: 'curl', use: 'code' },
  { key: 'watch', slug: 'watch', use: 'code' },
] as const satisfies readonly KitProgram[];

export type KitProgramKey = (typeof KIT_PROGRAMS)[number]['key'];

/** The Board session of a program's tile: desktop 1 is shown by its display, 1601 (desktop.ts desktopDisplay; a number here,
 *  so that this file stays light for the pages that import it), any other program by its instance 1. */
export const boardSession = (key: string): number => (key === 'screen' ? 1601 : 1);

/** "New computer" and "New project" for any place of the Hub that picks one: the picker's last line, and the real form over what the
 *  person was doing (kit useAdding). */
export { useNewComputer, useNewProject } from './beside';

/** Who can open a link into a computer today, from its own access rules: the one sentence beside every such link, and the bare answer.
 *  Its reads are apart (access.data.ts), so the pages that only link here do not load this page's data. */
export { useLinkCan, useLinkWho, type LinkCan, type LinkTo } from './linkWho';
/** The line about the other ways in, where an SSH key is added. It brings all words of this page, so it is loaded on demand; a page that
 *  shows it asks for it early (warmSshTip), so that it stands with the window it is in. */
export type { SshTipComputer } from './parts/ssh/SshTip';
export const warmSshTip = () => import('./parts/ssh/SshTip');
export const SshTip = lazy(() => warmSshTip().then((m) => ({ default: m.SshTip })));

/** Start or Resume of one computer, and its desktop in a frame, for the page that shows a computer open (Home). Loaded on
 *  demand: the pages that only link here stay light. */
export const WakeUp = lazy(() => import('./parts/WakeUp').then((m) => ({ default: m.WakeUp })));
export const DesktopHere = lazy(() => import('./parts/DesktopHere').then((m) => ({ default: m.DesktopHere })));
