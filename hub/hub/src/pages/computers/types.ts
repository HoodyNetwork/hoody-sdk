// Shapes of the Hoody API answers this page reads (only the fields it uses).
import type { LaneReading, ServerDisplay, commerceRules } from '@core';

export interface ServerSpecs {
  cpu_cores?: number | null;
  ram_gb?: number | null;
  /** The computer's disk limit on this server, in GB. */
  disk_gb?: number | null;
  /** A free slice: CPU and memory are shared with the other free computers (cores and memory are null then). */
  shared_compute?: boolean;
}

export interface ComputerServer {
  display_name?: string | null;
  id?: string;
  name?: string;
  city?: string;
  country_name?: string;
  /** ISO country code, for the flag. */
  country?: string;
  /** The site's name as the API reports it. */
  datacenter?: string;
  /** A free slice (it never expires). */
  is_free?: boolean;
  /** A paid slice of a shared host. */
  paid_subserver?: boolean;
  /** The current rental's end (ISO 8601), dedicated and paid servers only; null for free ones. */
  expires_at?: string | null;
  specs?: ServerSpecs | null;
}

export interface Computer {
  /** 24 hex. A credential: shown only through IdChip / masked. */
  id: string;
  name: string;
  status: string;
  project_id: string;
  server_id?: string;
  server_name?: string;
  server_display_name?: string | null;
  /** A slice's own name (a free slice or a paid plan's server), as Servers lists it; `server_name` is then the machine
   *  it runs on. Absent for a whole machine. */
  subserver_name?: string | null;
  server?: ComputerServer;
  realm_ids?: string[];
  /** null: the API couldn't check (its reads of the proxy rules failed); never read as false. */
  has_proxy_permissions?: boolean | null;
  /** 'unknown': the API couldn't check; never read as 'none'. */
  proxy_permissions_scope?: 'none' | 'computer' | 'project' | 'both' | 'unknown';
  ssh_hostname?: string;
  ssh_public_key?: string;
  /** The API's image name (debian/13); read through core imageWords. */
  computer_image?: string;
  comment?: string;
  color?: string;
  created_at?: string;
  /** When the account got this computer: the build's own time for one built for it, the hand-over for one taken from
   *  the pre-made pool (whose created_at is the pool's). Null or absent on a computer from before the API stamped it. */
  owned_since?: string | null;
  /** OpenSSH fingerprint (SHA256:…) of the installed key; and when it was set. Null or absent: no key, or not said. */
  ssh_key_fingerprint?: string | null;
  ssh_key_installed_at?: string | null;
  /** The receipt of the last restore the host confirmed: its snapshot, when it started (display only), its operation
   *  id and the request id it was sent with. Null: none recorded; absent for a session without the snapshots right. */
  last_restored_snapshot?: string | null;
  last_restored_at?: string | null;
  last_restore_operation_id?: string | null;
  last_restore_request_id?: string | null;
  /** A copy's origin: the computer and snapshot (null for a copy of the live computer) it was made from, the
   *  snapshot's created time the server checked, and when the copy was handed to the host (null until then: it may
   *  still be refused and removed). */
  source_computer_id?: string | null;
  source_snapshot?: string | null;
  source_snapshot_created_at?: string | null;
  copy_dispatched_at?: string | null;
  /** Aliases (addresses of your own) that point at this computer. */
  proxy_domains_count?: number;
  /** The account's default computer (the API keeps one per account, in its First project). A live default (not expired)
   *  is never deleted directly: another computer becomes the default first (parts/DefaultSwitch.tsx). */
  is_default?: boolean;
  /** Its server ended or was reinstalled: nothing can start it again. */
  server_expired?: boolean;
  server_expired_at?: string | null;
  /** Why a failed creation or copy failed (status failed only). */
  failure_reason?: { code?: string; message?: string } | null;
  ai?: boolean;
  hoody_kit?: boolean;
  dev_kit?: boolean;
  kvm?: boolean;
  autostart?: boolean;
  ramdisk?: boolean;
}

export interface Project {
  id: string;
  name: string;
  /** `#RRGGBB` as the API keeps it (shown only through computerColor). */
  color?: string;
  realm_ids?: string[];
  /** The account's first project: the API never deletes it. */
  is_default?: boolean;
  /** The owner's account id (the API's user_id): another account's means the project is shared with this one.
   *  Absent when the answer does not say: no member-only behaviour is claimed then. */
  owner?: string;
  /** Its own realms leave out the shown realm: shown because computers listed here belong to it (projectsInView). */
  outside?: boolean;
  /** Read by id because the shown realm's projects list lacks it: shown without Rename or Delete, since only that
   *  list proves a change (projectsInView). */
  readOnly?: boolean;
}

export interface Realm {
  id: string;
  name: string;
  /** Palette name (red, orange, green, teal, blue, purple, pink). */
  color: string;
  /** True when `name` is the realm's alias; false when it is only its short id (no alias set). */
  named?: boolean;
  /** Computers in it, from core's realm usage; null or absent while unknown. */
  computers?: number | null;
}

export interface Server {
  /** Only name is technical. Presentation never participates in identity, routing or availability. */
  displayName?: string;
  planTitle?: string;
  shown?: ServerDisplay;
  id: string;
  name: string;
  place: string;
  /** ISO country code. */
  cc?: string;
  cpu: number | null;
  ram: number | null;
  disk: number | null;
  free: boolean;
  days: number | null;
  status: string;
  cap: { used: number; max: number } | null;
  /** Which group the Servers list shows it in: your free slice, a paid slice of a shared host (subserver), a whole
   *  machine (bare metal); null or missing when the answer does not say (its own group, never a guess). */
  kind?: 'free' | 'subserver' | 'metal' | null;
  /** The list row's own id (a rental, or a free slice), when the answer gives one: the server panel opens exactly that row. */
  rentalId?: string;
}

export interface Subscription {
  id: string;
  state: string;
  /** The plan version the answer nests (its title, and its monthly list price: what Pay now charges an owing row), in
   *  the catalogue's shape: its resources, aliases, Bot URLs and AI tier are the plan's limits the server panel shows
   *  (core's planFacts reads them). */
  plan?: { title?: string; price_cents_per_month?: number; resources?: Record<string, number | undefined>; max_proxy_aliases?: number; max_bot_urls?: number; ai_tier?: string };
  /** The server it pays for (a paid subserver), by its id; null before a purchase places it and after a close. The one
   *  key a subscription and a server are matched by: a name can come back on another server. */
  server_id?: string | null;
  server_name?: string | null;
  server_display_name?: string | null;
  /** Where that server is, as the answer says (`country` is the ISO code the server rows carry); null when it does not. */
  region?: { region?: string; country?: string; city?: string } | null;
  paid_through?: string;
  delete_at?: string | null;
  /** Active, its renewal not paid: when its computers are stopped (commerceRules.stopAhead). */
  hold_stop_at?: string | null;
  auto_renew?: boolean;
  active_operation_id?: string | null;
  /** The billing term, the next one and what the next renewal bills, parsed by core (commerceRules.parseSubTerms) when
   *  the list is read; null when the answer's term cannot be read (the old words, no price). */
  terms?: SubTerms | null;
}
type SubTerms = commerceRules.SubTerms;

/** A computer's listeners (core reads and classifies them: core/computerRuntime.ts). */
export type { Listener, RuntimeInfo } from '@core';

/** A proxy alias: core's alias row (core aliasRowsOf parses the list answer for every page). */
export type { AliasRow as Alias } from '@core';

export interface Usage {
  /** The CPU use at the moment of the read (never the average since start); null when the read could not say it. */
  cpu: number | null;
  /** How many reads in a row, this one included, found that CPU at or above the upgrade limit (parts/upgrade.ts). */
  cpuHighReads?: number;
  mem: { used: number; total: number } | null;
  disk: { used: number; total: number } | null;
  /** The same disk reading in bytes, as the read sends it (the Storage tab formats bytes). */
  diskBytes?: { used: number; total: number } | null;
  at: string;
  /** The start time is known only when the stats read says started_at_exact is true. */
  started?: string | null;
  /** Processes running in it, when the read says. */
  processes?: number | null;
}

/** The tab's words for the shared program model's state (core/program-model.ts): `ended` is a final non-zero exit,
 *  `off` a program turned off (not enabled). */
export type ProgramState = 'running' | 'starting' | 'stopping' | 'stopped' | 'idle' | 'restarting' | 'failed' | 'ended' | 'off' | 'unknown';

export interface Program {
  id: string;
  name: string;
  system: boolean;
  state: ProgramState;
  ports: number[];
  uptimeSeconds: number | null;
  boot: boolean | null;
  /** The exit code of a program that ended; null: not known, or it did not end. */
  exitCode?: number | null;
  /** A port-range program: a whole stop or restart covers every part (`all`), as on the Programs page. */
  range?: boolean;
  /** Of several ports only some run: how many of how many. `short`: all of them should run (as on the Programs page). */
  some?: { up: number; n: number; short: boolean };
  /** Of several ports the first one in trouble: its log says why. */
  broke?: number;
  /** What the program can do, as the shared model judges it on the Programs page (enabled, the daemon's advertised
   *  restart, a range starting per port only). */
  can: { start: boolean; stop: boolean; restart: boolean };
}

export interface CommandResult {
  state: 'exit' | 'signal' | 'timeout';
  code: number | null;
  signal: string;
  time: string;
  out: string;
  err: string;
  outCut: boolean;
  errCut: boolean;
  /** The folder the program says it ran in (an absolute path), else null (not reported). */
  cwd: string | null;
}

/** One server's AI use (GET /users/me/free-ai-usage): its lanes, or that the answer could not read them (ok false). */
export interface ServerAi {
  ok: boolean;
  lanes: LaneReading[];
}

/** The AI usage read, by server id; `truncated`: the answer stopped early (it reads a bounded number of servers). */
export interface ServersAi {
  byId: Record<string, ServerAi>;
  truncated: boolean;
}
