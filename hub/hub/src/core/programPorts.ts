// programPorts.ts: the port of a program that has a single one.
//
// The daemon's overview names a port only for the parts of a port-range program; for every other program it says null. The
// port the person gave stands in the program itself: the port it is ready at, or a number in its command or its PORT.
//
// Contract, in plain words:
//   - The daemon's program list (programRoutes.list) holds commands, environment values and webhook headers. takeSaid keeps
//     port numbers only, by program id, and empties the answer in place. Nothing else of it is kept, cached or logged.
//   - portsOf(...) says a program's port: the one it is ready at; else a number in its command or PORT, only while the
//     program runs and something of the person's own listens there. An address the command only calls (http://…,
//     localhost:…) is not its own, nor is the value of an option about something else (--timeout 3000). A port that two
//     programs could have, or that belongs to a port range or to Hoody, is said for none: rather no address than the one of
//     another program.
//   - useProgramPorts(...) reads the list only while a program without a port is shown; again when one starts or stops, and
//     when `again` changes (the person's Reload, an edit). What listens is asked again then too, and once more a moment later:
//     a program opens its port some seconds after its start. A read that failed says nothing.
import { useEffect, useMemo, useRef, useState } from 'react';
import { api } from './api';
import { webPort, type Listener } from './computerRuntime';
import type { Target } from './ctx';
import { programRoutes } from './programs';
import { useCore } from './query';

/** What a program says of its ports. `ready`: the port it is ready at. `named`: numbers that may be its port. */
export interface SaidPorts { ready: number | null; named: number[]; range?: { start: number; end: number } }

const LATER_MS = 5000;

const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
const portOf = (v: unknown): number | null => {
  const n = typeof v === 'string' && /^\d{1,5}$/.test(v) ? Number(v) : v;
  return typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= 65535 ? n : null;
};
/** An option or a variable with its value in one word: --port=3000, --port:3000, PORT=3000, -p3000. */
const WITH_VALUE = /^(?:(-p)(?=\d)|(-{1,2}[a-z][\w.-]*)[=:]|([a-z_][\w.]*)=)(.*)$/i;
const OPTION = /^-{1,2}[a-z][\w.-]*$/i;
/** One about a port, by its last word: --port, --server.port, PORT, --listen, --bind-address; -p and -l, also as -sl. */
const ABOUT = /(?:^|[-_.])(?:(?:web|https?|server|app|api)?ports?|listen|bind|addr|address|http|serve)$/i;
const ABOUT_CASED = /[a-z]Port$|^-[a-z]?[pPl]$/;
/** The port of something the program calls: DB_PORT, --redis-port. */
const ELSEWHERE = /(?:db|database|sql|postgres|pg|redis|mongo|smtp|mail|remote|target|upstream|proxy|backend)[-_.]?port$/i;
/** An option that takes no value, so the number after it stands alone. */
const SWITCH = /^--(?:no-[\w-]+|noreload|nothreading|insecure|cgi)$/i;
/** Where a program listens to everyone: 0.0.0.0:3000, [::]:3000, :3000, http://+:3000. At any other name or address it only calls. */
const LISTENS = /^(?:[a-z][\w+.]*:\/\/)?(?:0\.0\.0\.0|\[::\]|[*+])?:(\d{2,5})(?:\/[^:]*)?$|^(?:tcp|http):(\d{2,5})$/i;
/** What a container publishes: 8080:80, with an address before it or /tcp after it, is port 8080 of this computer. */
const PUBLISHES = /^(?:(?:\d+(?:\.\d+){3}|\[[\da-f:.]*\]):)?(\d{2,5}):\d{1,5}(?:\/tcp)?$/i;
const PUBLISH = /^(?:--publish|-[a-z]*p)$/;
const CONTAINER = /(?:^|\/)(?:docker|podman|nerdctl)$/;

const aboutPort = (option: string): boolean => (ABOUT.test(option) || ABOUT_CASED.test(option)) && !ELSEWHERE.test(option);

/** The numbers of a command that may be its port, read word by word. Of a container only what it publishes, unless it shares the
 *  computer's network. */
function numbersOf(command: string): number[] {
  const words = command.split(/[\s"'`;|&,()]+/).filter(Boolean);
  const tool = words.findIndex((w) => CONTAINER.test(w));
  const inContainer = tool >= 0 && words.indexOf('run', tool) >= 0;
  const out: number[] = [], published: number[] = [];
  let ownNetwork = true;
  /** The option whose value comes next. */
  let option: string | undefined;
  for (const word of words) {
    let value = word, of = option;
    option = undefined;
    // --env=PORT=3000: the inner name says what the number is.
    for (let i = 0; i < 3; i++) {
      const m = WITH_VALUE.exec(value);
      if (!m) break;
      of = m[1] ?? m[2] ?? m[3];
      value = m[4] ?? '';
    }
    if (value === '') { option = of; continue; }
    if (OPTION.test(value)) { option = SWITCH.test(value) ? undefined : value; continue; }
    if (value === 'host' && (of === '--network' || of === '--net')) ownNetwork = false;
    const outer = of !== undefined && PUBLISH.test(of) ? portOf(PUBLISHES.exec(value)?.[1]) : null;
    if (outer !== null) { published.push(outer); continue; }
    const at = LISTENS.exec(value), n = portOf(at ? at[1] ?? at[2] : /^\d{2,5}$/.test(value) ? value : null);
    if (n !== null && (at !== null || of === undefined || aboutPort(of))) out.push(n);
  }
  return published.length > 0 || (inContainer && ownNetwork) ? published : out;
}

/** By program id what each one says of its ports. Of Hoody's own programs only their port ranges. */
export function saidPorts(answer: unknown): Map<string, SaidPorts> {
  const out = new Map<string, SaidPorts>();
  const list = obj(answer)?.programs;
  for (const raw of Array.isArray(list) ? list : []) {
    const p = obj(raw);
    if (!p || typeof p.id !== 'number') continue;
    const range = obj(p.port_range), start = portOf(range?.start), end = portOf(range?.end);
    if (range && start !== null && end !== null) out.set(String(p.id), { ready: null, named: [], range: { start, end } });
    if (range || p.hoody_kit === true) continue;
    const given = portOf(obj(p.environment)?.PORT), named = numbersOf(typeof p.command === 'string' ? p.command : '');
    out.set(String(p.id), { ready: portOf(p.ready_port), named: [...new Set(given === null ? named : [given, ...named])] });
  }
  return out;
}

/** The same, and the answer is empty afterwards. */
export function takeSaid(answer: unknown): Map<string, SaidPorts> {
  try {
    return saidPorts(answer);
  } finally {
    const o = obj(answer);
    if (o) for (const k of Object.keys(o)) delete o[k];
  }
}

/** The port of each program, by its id. `running`: the ids of the programs that run. `system`: where Hoody's own programs listen. */
export function portsOf(said: ReadonlyMap<string, SaidPorts>, running: ReadonlySet<string>, listeners: readonly Listener[] | undefined, system: readonly number[] = []): ReadonlyMap<string, number> {
  const all = [...said.values()];
  const ranged = (n: number): boolean => all.some((s) => s.range !== undefined && n >= s.range.start && n <= s.range.end);
  const ours = new Set([...system, ...(listeners ?? []).filter((l) => l.kit).map((l) => l.port)]);
  const ready = all.flatMap((s) => (s.ready === null ? [] : [s.ready]));
  const heard = new Set((listeners ?? []).map((l) => l.port).filter((n) => !ours.has(n) && !ranged(n) && !ready.includes(n)));
  const could = new Map<number, string[]>();
  const add = (n: number, id: string) => could.set(n, [...(could.get(n) ?? []), id]);
  for (const [id, s] of said) {
    if (s.ready !== null) { if (!ranged(s.ready) && !ours.has(s.ready)) add(s.ready, id); continue; }
    if (running.has(id)) for (const n of s.named) if (heard.has(n)) add(n, id);
  }
  const out = new Map<string, number>();
  for (const [port, ids] of could) {
    const id = ids[0];
    // A program that names more than one port that listens: its first one.
    if (ids.length === 1 && id !== undefined && !out.has(id) && (said.get(id)?.ready === port || said.get(id)?.named.find((n) => heard.has(n)) === port)) out.set(id, port);
  }
  return out;
}

const NONE: ReadonlyMap<string, number> = new Map();
/** So long at most a list waits for its ports. */
const HOLD_MS = 2000;

/** `out`: the first read of this computer is on its way, so a list drawn now would move its rows in a moment. */
export interface ProgramPorts { ports: ReadonlyMap<string, number>; out: boolean }

export interface PortReads {
  /** What listens, or undefined while it is not known. */
  listeners: readonly Listener[] | undefined;
  /** Where Hoody's own programs listen: never the port of another one. */
  system?: readonly number[] | undefined;
  /** Whether the first answer about what listens is still out: the list is not read before it. */
  waiting: boolean;
  /** Asks again what listens. */
  refetch: () => unknown;
  /** Changes when the person asks for everything again. */
  again: number;
  /** Only ports that a web address can open: no database, nothing that listens on the computer itself only. */
  webOnly?: boolean;
}

/** The ports of the programs in `programs` (the ones without a port of their own, each with its id and whether it runs). */
export function useProgramPorts(target: Target | null, programs: readonly { id: string; runs: boolean }[] | null, reads: PortReads): ProgramPorts {
  const { account, realm } = useCore();
  const [settled, setSettled] = useState('');
  const [got, setGot] = useState<{ at: string; said: ReadonlyMap<string, SaidPorts> } | null>(null);
  // The computer with all that its address is made of (its server can become known later), and who asks.
  const at = target ? [account, realm, target.project.id, target.container.id, target.container.server_name].join() : '';
  const mark = (programs ?? []).map((p) => `${p.id}${p.runs ? '+' : '-'}`).join();
  const { listeners, system, waiting, refetch, again, webOnly } = reads;
  const now = useRef({ target, refetch });
  now.current = { target, refetch };
  const was = useRef({ at: '', mark: '', again });
  useEffect(() => {
    const to = now.current.target;
    if (!to || !mark || waiting) return;
    // On the first read what listens was just answered; later it is what was before the change.
    const late = was.current.at === at && (was.current.mark !== mark || was.current.again !== again);
    was.current = { at, mark, again };
    let on = true, timer: ReturnType<typeof setTimeout> | undefined;
    if (late) {
      void now.current.refetch();
      timer = setTimeout(() => void now.current.refetch(), LATER_MS);
    }
    void api(programRoutes.list, { index: 1, target: to }).then(takeSaid, () => null).then((said) => { if (on) { setGot(said && { at, said }); setSettled(at); } });
    return () => { on = false; clearTimeout(timer); };
  }, [at, mark, again, waiting]);
  // A list without such a program is drawn at once: the first one that comes later must not take it away again, and what listens is
  // asked anew for it.
  const none = programs !== null && mark === '';
  useEffect(() => {
    if (!at || !none) return;
    was.current = { ...was.current, at, mark: '' };
    setSettled(at);
  }, [at, none]);
  const out = at !== '' && mark !== '' && settled !== at;
  useEffect(() => {
    if (!out) return;
    const timer = setTimeout(() => setSettled(at), HOLD_MS);
    return () => clearTimeout(timer);
  }, [out, at]);
  const ports = useMemo(() => {
    if (!got || got.at !== at) return NONE;
    const ports = portsOf(got.said, new Set(mark.split(',').filter((x) => x.endsWith('+')).map((x) => x.slice(0, -1))), listeners, system);
    return webOnly ? new Map([...ports].filter(([, port]) => webPort(port, listeners))) : ports;
  }, [got, at, mark, listeners, system, webOnly]);
  return { ports, out };
}
