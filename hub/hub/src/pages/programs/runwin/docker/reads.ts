// "Run a program", Docker image: the two reads the form makes on the computer, each one fixed command on pipes in its own
// terminal program. Nothing is started, downloaded or changed by them. (The one change made this way, deleting the data of a
// removed program, stands at the end of this file.)
//   - Has the computer Docker, does it run for this account, what does it hold, and which ports are in use now?
//   - What does this image say about itself? An image that is there is asked first; else its registry is (Docker's own
//     buildx, which every install of the Developer kit has). Only an image name that passes `imageOk` gets into a command.
import { alive, api, capture, defineRoute, isRecord, useComputersAll, type Target } from '@core';
import { useEffect, useState } from 'react';
import { factsOf, imageOk, quoted, type ImageFacts } from './docker.pure';

const HAS_DOCKER = [
  'command -v docker >/dev/null 2>&1 && {',
  'echo DOCKER',
  // The program alone says nothing: its service may be stopped, or closed to this account.
  "if e=$(timeout 15 docker info --format '{{.ServerVersion}}' 2>&1 >/dev/null); then",
  'echo UP',
  "docker ps -a --format 'C {{.Names}}'",
  "docker volume ls --format 'V {{.Name}}'",
  "df -Pk /var/lib/docker 2>/dev/null | awk 'NR==2{print \"F \" $4}'",
  'else case $e in *"ermission denied"*) echo DENIED;; *) echo DOWN;; esac; fi',
  '}',
  "ss -ltnH 2>/dev/null | awk '{print \"L \" $4}'",
].join('\n');
const imageCommand = (ref: string): string => [
  `r=${quoted(ref)}`,
  "c=$(docker image inspect --format '{{json .Config}}' \"$r\" 2>/dev/null) && { echo HERE; echo \"$c\"; exit 0; }",
  'echo HUB',
  "timeout 20 docker buildx imagetools inspect --format '{{json .Image}}' \"$r\"",
].join('\n');
/** The containers a program of this name started that run now (docker.pure.ts gives them this label). */
const runsCommand = (name: string): string => `docker ps -q --filter label=hoody.program=${name}`;
const RUNS = /^docker ps -q --filter label=hoody\.program=[A-Za-z0-9][\w.-]*$/;
const isRead = (command: unknown): command is string => typeof command === 'string' && (command === HAS_DOCKER || RUNS.test(command) ||/^r=\S+\nc=\$\(docker image inspect /.test(command));

export const dockerReadRoute = defineRoute<unknown>({
  method: 'POST', path: '/api/v1/terminal/execute', scope: 'kit', kit: 'terminal', index: 0, query: ['ephemeral'],
  body: ['command', 'mode', 'wait', 'timeout', 'cwd'], maxBytes: 2 << 20, timeoutMs: 40000,
  guard: (r) => isRead((r.body as { command?: unknown } | null)?.command),
});

export interface DockerHere {
  /** `down`: it is installed, but its service doesn't answer. `denied`: it doesn't answer this account. */
  docker: 'up' | 'down' | 'denied' | 'none';
  /** Addresses in use, as `ss` writes them. */
  listening: string[];
  /** Names of its containers, stopped ones too, and of its volumes. */
  containers: string[];
  volumes: string[];
  /** Bytes free where Docker keeps its images; null: not said. */
  free: number | null;
}
export type ImageRead =
  | { state: 'none' | 'reading' }
  /** `here`: it is on the computer already. */
  | { state: 'found'; here: boolean; facts: ImageFacts | null }
  /** `missing`: its registry has no such image or version. `closed`: it says no without a sign-in, or has none of the name. */
  | { state: 'missing' | 'closed' | 'unread' };

interface Ran { out: string; err: string; code: number | null }
async function run(target: Target, command: string): Promise<Ran> {
  const raw = await api(dockerReadRoute, { index: 0, target, recovers: true, query: { ephemeral: true }, body: { command, mode: 'raw', wait: true, timeout: 30, cwd: '/' } });
  if (!isRecord(raw) || typeof raw.stdout_b64 !== 'string' || typeof raw.stderr_b64 !== 'string' || raw.timed_out === true || raw.stdout_truncated === true) throw new Error('BAD_ANSWER');
  const text = (b64: string) => new TextDecoder().decode(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)));
  return { out: text(raw.stdout_b64), err: text(raw.stderr_b64), code: typeof raw.exit_code === 'number' ? raw.exit_code : null };
}

/** Whether the container of a program runs now; null: the computer did not say. */
export async function dockerRuns(target: Target, name: string): Promise<boolean | null> {
  const command = runsCommand(name);
  if (!RUNS.test(command)) return null;
  const r = await run(target, command).catch(() => null);
  return r?.code === 0 ? r.out.trim() !== '' : null;
}

export function readHere(out: string): DockerHere {
  const lines = out.split('\n');
  const all = (mark: string) => lines.filter((l) => l.startsWith(`${mark} `)).map((l) => l.slice(2).trim());
  const docker = !lines.includes('DOCKER') ? 'none' : lines.includes('UP') ? 'up' : lines.includes('DENIED') ? 'denied' : 'down';
  const [free] = all('F');
  return { docker, listening: all('L'), containers: all('C'), volumes: all('V'), free: free && /^\d+$/.test(free) ? Number(free) * 1024 : null };
}

export function readImage({ out, err, code }: Ran): ImageRead {
  const cut = out.indexOf('\n');
  const from = out.slice(0, cut < 0 ? undefined : cut).trim();
  if (code === 0 && (from === 'HERE' || from === 'HUB')) {
    let raw: unknown = null;
    try { raw = JSON.parse(out.slice(cut + 1)); } catch { /* It is there, and says nothing we can read. */ }
    return { state: 'found', here: from === 'HERE', facts: factsOf(raw) };
  }
  // "permission denied" is the computer's own Docker, not the registry.
  if (/pull access denied|insufficient_scope|authorization failed|unauthorized|(?<!permission )denied/i.test(err)) return { state: 'closed' };
  if (/: not found\s*$|manifest unknown|name unknown/im.test(err)) return { state: 'missing' };
  return { state: 'unread' };
}

/** `here` null: not known (still asked, or the computer did not say). Asked again for another computer. `look`: asked now, for
 *  the press; false when the computer did not say. */
export function useDockerHere(target: Target | null, on: boolean): { here: DockerHere | null; again: () => void; look: () => Promise<boolean> } {
  const cid = target?.container.id;
  // By computer: a late answer of the one chosen before never takes the place of this one's.
  const [got, setGot] = useState<ReadonlyMap<string, DockerHere>>(new Map());
  const [round, setRound] = useState(0);
  const says = (of: string, out: string) => setGot((was) => new Map(was).set(of, readHere(out)));
  useEffect(() => {
    if (!on || !target) return undefined;
    let live = true;
    const ctx = capture();
    run(target, HAS_DOCKER).then(
      (r) => { if (live && alive(ctx)) says(target.container.id, r.out); },
      () => undefined,
    );
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the computer is the trigger, not its object
  }, [on, cid, round]);
  const look = async () => {
    if (!target) return false;
    const ctx = capture();
    const r = await run(target, HAS_DOCKER).catch(() => null);
    if (!r || !alive(ctx)) return false;
    says(target.container.id, r.out);
    return true;
  };
  return { here: (cid && got.get(cid)) || null, again: () => setRound((n) => n + 1), look };
}

const OTHERS = 6;

/** Other running computers that have Docker, by the same read: asked only while the chosen one has none. One that doesn't
 *  answer is not named. */
export function useOthersWithDocker(cid: string | undefined, on: boolean): { id: string; name: string }[] {
  const { rows } = useComputersAll({ enabled: on });
  const ask = on ? (rows ?? []).filter((r) => r.id !== cid && r.status === 'running' && typeof r.project_id === 'string').slice(0, OTHERS) : [];
  const key = ask.map((r) => r.id).join(' ');
  const [has, setHas] = useState<ReadonlySet<string>>(new Set());
  useEffect(() => {
    let live = true;
    const ctx = capture();
    for (const r of ask) {
      const id = String(r.id);
      run({ project: { id: String(r.project_id) }, container: { id, ...(typeof r.server_name === 'string' ? { server_name: r.server_name } : {}) } }, HAS_DOCKER).then(
        (x) => { if (live && alive(ctx) && readHere(x.out).docker === 'up') setHas((was) => new Set(was).add(id)); },
        () => undefined,
      );
    }
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the computers are the trigger, not their rows
  }, [key]);
  return ask.filter((r) => has.has(String(r.id))).map((r) => ({ id: String(r.id), name: String(r.name ?? r.id) }));
}

const PAUSE_MS = 700;

/** What the image says, asked once it is typed to the end. */
export function useImageRead(target: Target | null, on: boolean, image: string): ImageRead {
  const cid = target?.container.id;
  const ref = image.trim();
  const key = `${cid}|${ref}`;
  const ask = on && !!target && imageOk(ref);
  const [got, setGot] = useState<{ key: string; read: ImageRead } | null>(null);
  useEffect(() => {
    if (!ask || !target) return undefined;
    let live = true;
    const ctx = capture();
    const id = setTimeout(() => {
      run(target, imageCommand(ref)).then(readImage, (): ImageRead => ({ state: 'unread' })).then((read) => { if (live && alive(ctx)) setGot({ key, read }); }, () => undefined);
    }, PAUSE_MS);
    return () => { live = false; clearTimeout(id); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the computer and the image are the trigger
  }, [ask, key]);
  return !ask ? { state: 'none' } : got?.key === key ? got.read : { state: 'reading' };
}

// ── The one change: the data of a program that was removed ──

const NAME_OK = /^[A-Za-z0-9][A-Za-z0-9_.-]+$/;
/** Waits until the container is gone (the removal stops it), then deletes these volumes. Docker keeps one that anything else
 *  still uses, and says so with its exit code. */
const dropCommand = (container: string, volumes: readonly string[]): string => [
  `n=${container}`,
  'i=0; while [ $i -lt 20 ] && docker container inspect "$n" >/dev/null 2>&1; do sleep 1; i=$((i+1)); done',
  `docker volume rm ${volumes.join(' ')}`,
].join('\n');
const DROP = /^n=[A-Za-z0-9][A-Za-z0-9_.-]+\ni=0; while [^\n]+; done\ndocker volume rm(?: [A-Za-z0-9][A-Za-z0-9_.-]+)+$/;

export const dockerDropRoute = defineRoute<unknown>({
  method: 'POST', path: '/api/v1/terminal/execute', scope: 'kit', kit: 'terminal', index: 0, query: ['ephemeral'],
  body: ['command', 'mode', 'wait', 'timeout', 'cwd'], maxBytes: 1 << 20, timeoutMs: 40000,
  guard: (r) => DROP.test(String((r.body as { command?: unknown } | null)?.command ?? '')),
});

/** Sent once. True only when Docker said that every one of them is deleted. */
export async function dropVolumes(target: Target, container: string, volumes: readonly string[]): Promise<boolean> {
  if (!NAME_OK.test(container) || !volumes.length || !volumes.every((v) => NAME_OK.test(v))) return false;
  try {
    const raw = await api(dockerDropRoute, { index: 0, target, recovers: true, query: { ephemeral: true }, body: { command: dropCommand(container, volumes), mode: 'raw', wait: true, timeout: 30, cwd: '/' } });
    return isRecord(raw) && raw.timed_out !== true && raw.exit_code === 0;
  } catch {
    return false;
  }
}
