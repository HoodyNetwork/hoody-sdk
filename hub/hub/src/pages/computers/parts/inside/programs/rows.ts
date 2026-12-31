// One list out of three reads: programs, listening ports, aliases. A port belongs to the program that says so; a port no
// program claims, and an alias where nothing listens, are rows of their own.
import { aliasAtPort } from '@core';
import { PROGRAM_ATTENTION } from '../../../logic';
import type { Alias, Listener, Program } from '../../../types';

/** On the web: it has an address. Only here: nothing outside the computer reaches it. System: Hoody's own. */
export type GroupId = 'web' | 'inside' | 'system';
/** Why a row needs a look; `silent`: an address leads to a port where nothing listens. */
export type Reason = 'failed' | 'ended' | 'restarting' | 'unknown' | 'blocked' | 'silent';

export interface Place {
  id: string;
  name: string | null;
  program: Program | null;
  /** The ports that listen now. */
  listeners: Listener[];
  /** The ports it is set up with, or its aliases lead to. */
  ports: number[];
  aliases: Alias[];
  reason: Reason | null;
  group: GroupId;
}

export interface Reads {
  programs: readonly Program[];
  /** Undefined: the ports were not read, so nothing is said about what listens. */
  listeners: readonly Listener[] | undefined;
  aliases: readonly Alias[];
  blocked: (port: number) => boolean;
}

const toPort = (a: Alias): boolean => aliasAtPort(a);

function place(id: string, name: string | null, program: Program | null, ports: number[], r: Reads, taken: Set<string>): Place {
  const listeners = (r.listeners ?? []).filter((l) => ports.includes(l.port));
  const aliases = r.aliases.filter((a) => toPort(a) && ports.includes(a.port));
  for (const a of aliases) taken.add(a.id);
  const web = listeners.filter((l) => l.kind === 'web');
  const reason: Reason | null = program && PROGRAM_ATTENTION.has(program.state) ? (program.state as Reason)
    : r.listeners && aliases.length > 0 && listeners.length === 0 ? 'silent'
      : [...web.map((l) => l.port), ...aliases.flatMap((a) => (toPort(a) ? [a.port] : []))].some(r.blocked) ? 'blocked' : null;
  const group: GroupId = program?.system || (!program && listeners.length > 0 && listeners.every((l) => l.kit)) ? 'system'
    // A program with a port that does not listen now keeps its place on the web: its address is back once it runs.
    : web.length || aliases.length || (program && ports.length > 0 && listeners.length === 0 && !DATABASES.has(program.name)) ? 'web' : 'inside';
  return { id, name, program, listeners, ports, aliases, reason, group };
}

/** What needs a look first, then what works, then what is stopped; in each the order of the reads. */
export function order(p: Place): number {
  if (p.reason) return 0;
  return p.program?.state === 'running' || p.program?.state === 'starting' || p.listeners.length > 0 || !p.program ? 1 : 2;
}

// What a program is, only by the exact name of the process that listens. (Whether it gets a web address: also by its own
// exact name while nothing listens, so that a stopped database is not offered one.)
const DATABASES = new Set(['postgres', 'mysqld', 'mariadbd', 'mongod', 'redis-server', 'valkey-server']);
const WEB_SERVERS = new Set(['caddy', 'nginx', 'apache2', 'httpd', 'traefik', 'haproxy']);
const RUNTIMES: Readonly<Record<string, string>> = { node: 'Node.js', bun: 'Bun', deno: 'Deno', python: 'Python', python3: 'Python', ruby: 'Ruby', php: 'PHP', java: 'Java' };

export type What = { is: 'database' | 'webServer' } | { is: 'runtime'; name: string } | null;

export function whatOf(p: Place): What {
  const process = p.listeners.find((l) => !l.kit && l.program)?.program;
  if (!process) return null;
  if (DATABASES.has(process)) return { is: 'database' };
  if (WEB_SERVERS.has(process)) return { is: 'webServer' };
  const runtime = Object.hasOwn(RUNTIMES, process) ? RUNTIMES[process] : undefined;
  return runtime ? { is: 'runtime', name: runtime } : null;
}

/** A database by its process, or by its own exact name while nothing listens. */
export const isDatabase = (p: Place): boolean => whatOf(p)?.is === 'database' || (p.name !== null && DATABASES.has(p.name));

export function placesOf(r: Reads): Place[] {
  const taken = new Set<string>();
  const claimed = new Set(r.programs.flatMap((p) => p.ports));
  const rows = r.programs.map((p) => place(`p:${p.id}`, p.name, p, p.ports, r, taken));
  for (const l of r.listeners ?? []) {
    if (claimed.has(l.port)) continue;
    claimed.add(l.port);
    rows.push(place(`l:${l.port}`, l.kit ? l.kit.name : l.program, null, [l.port], r, taken));
  }
  for (const a of r.aliases) {
    if (taken.has(a.id)) continue;
    if (toPort(a)) rows.push(place(`a:${a.id}`, null, null, [a.port], r, taken));
    // An address of one of Hoody's own programs, or of a script: a row by the name the person gave it.
    else rows.push({ id: `a:${a.id}`, name: null, program: null, listeners: [], ports: [], aliases: [a], reason: null, group: 'web' });
  }
  return rows;
}
