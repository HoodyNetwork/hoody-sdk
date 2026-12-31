// "Run a program", Docker image: what the form holds, the one `docker run` line made from it, and a pasted line read back
// into it. No React, no network.
//   - No shell reads the line's words (the daemon splits them), so each is quoted here, and `$HOME` or `$(pwd)` in a pasted
//     line is resolved while reading, or said. The daemon itself fills in `$NAME`, `${NAME}` and `%(name)s` with the
//     computer's own values, inside quotes too: `keptWord` writes them so that it finds none, and the image gets them as typed.
//   - A variable stands in the line by its name only (`--env NAME`); its value travels in the program's own variables.
//   - The line always has --rm: the daemon keeps the program, not Docker, so -d, -t and --restart are never in it.
//   - Whatever a pasted line has that no field takes stays, word for word, in `extra`.

export type Reach = 'open' | 'here';
export interface PortRow { id: number; /** On the computer. */ host: string; /** In the image: "80", or "53/udp". */ inside: string; reach: Reach }
export interface FolderRow { id: number; kind: 'volume' | 'folder'; /** A volume's name, or a folder's whole path. */ from: string; inside: string; readOnly: boolean }

export interface DockerForm {
  image: string;
  /** null: nobody changed them, so what the image itself names is taken (`suggested`). */
  ports: PortRow[] | null;
  folders: FolderRow[] | null;
  name: string;
  /** The image's own command and arguments, as one types them. */
  args: string;
  network: string;
  memory: string;
  cpus: string;
  /** Seconds Stop waits before it ends the program by force; empty: STOP_SECS. */
  stop: string;
  extra: string;
}
export const EMPTY_DOCKER: DockerForm = { image: '', ports: null, folders: null, name: '', args: '', network: '', memory: '', cpus: '', stop: '', extra: '' };

/** The address of the computer itself that no Hoody address leads to: a port on 127.0.0.1 can be reached through one. */
export const PRIVATE_IP = '127.0.0.2';

// ── Words ──

export interface Word { text: string; /** Something in it only a shell fills in ($HOME, $(pwd), `id`, ~). */ shell: boolean }

/** A line as a shell would split it. null: a quote is left open. Ends at the first `;`, `|`, `&`, `<` or `>` of its own. */
export function wordsOf(line: string): { words: Word[]; rest: string } | null {
  const text = line.replace(/\\\r?\n/g, ' ').replace(/(^|\s)\\(?=\s|$)/g, '$1');
  const words: Word[] = [];
  let cur: Word | null = null;
  let quote = '';
  for (let i = 0; i < text.length; i++) {
    const c = text[i] as string;
    if (quote) {
      if (c === quote) { quote = ''; continue; }
      cur ??= { text: '', shell: false };
      if (quote === '"' && c === '\\' && /["\\$`]/.test(text[i + 1] ?? '')) { cur.text += text[++i]; continue; }
      if (quote === '"' && (c === '`' || (c === '$' && /[A-Za-z_{(]/.test(text[i + 1] ?? '')))) cur.shell = true;
      cur.text += c;
      continue;
    }
    if (/\s/.test(c)) { if (cur) words.push(cur); cur = null; continue; }
    if (/[;|&<>]/.test(c)) {
      if (cur) words.push(cur);
      return { words, rest: text.slice(i).trim() };
    }
    if (c === '"' || c === "'") { quote = c; cur ??= { text: '', shell: false }; continue; }
    const at: Word = cur ?? { text: '', shell: false };
    if (c === '\\' && i + 1 < text.length) { at.text += text[++i]; cur = at; continue; }
    if (c === '$' && text[i + 1] === '(') {
      // One word, whatever stands between the brackets.
      const end = text.indexOf(')', i);
      at.text += text.slice(i, end < 0 ? text.length : end + 1);
      at.shell = true;
      i = end < 0 ? text.length : end;
      cur = at;
      continue;
    }
    if (c === '`' || (c === '$' && /[A-Za-z_{]/.test(text[i + 1] ?? '')) || (c === '~' && at.text === '')) at.shell = true;
    at.text += c;
    cur = at;
  }
  if (quote) return null;
  if (cur) words.push(cur);
  return { words, rest: '' };
}

/** One word as the daemon reads it back: plain where it can be, else in quotes. */
export function quoted(word: string): string {
  if (word !== '' && /^[A-Za-z0-9_@%+=:,./-]+$/.test(word)) return word;
  if (!word.includes("'")) return `'${word}'`;
  // In double quotes a shell would fill these in: each ' stands alone in them, the rest in single quotes.
  if (/[$`]|%\(/.test(word)) return word.split("'").map((part) => (part ? `'${part}'` : '')).join(`"'"`);
  return `"${word.replace(/["\\]/g, '\\$&')}"`;
}
/** One word in the line the computer keeps: the quote ends and begins again behind each `$` that a name follows, so the
 *  daemon reads no name there. `%%` is one `%` to supervisord; it puts `%(here)s` in as plain text before it reads that,
 *  so the quote ends behind a `%` with a bracket too. */
const keptWord = (word: string): string => quoted(word.replace(/%/g, '%%')).replace(/\$(?=[A-Za-z0-9_{])|%(?=\()/g, (c) => `${c}''`);
const line = (words: readonly string[]): string => words.map(quoted).join(' ');
/** Words of a pasted line for a field. What only a shell fills in stays as written, so the field's own check finds it. */
const asWritten = (words: readonly Word[]): string => words.map((w) => (w.shell ? w.text : quoted(w.text))).join(' ');
const plain = (text: string): Word => ({ text, shell: false });

// ── Images ──

const PART = '[a-z0-9]+(?:(?:[._]|__|-+)[a-z0-9]+)*';
const REF = new RegExp(`^(?:[A-Za-z0-9][A-Za-z0-9.-]*(?::\\d{1,5})?/)?${PART}(?:/${PART})*(?::[A-Za-z0-9_][A-Za-z0-9._-]{0,127})?(?:@sha256:[0-9a-f]{64})?$`);
export const imageOk = (ref: string): boolean => ref.length <= 255 && REF.test(ref);
/** "ghcr.io/acme/api:1.2" is "api"; "postgres:17" is "postgres". */
export const shortName = (ref: string): string => (ref.replace(/@.*$/, '').split('/').pop() ?? '').replace(/:.*$/, '');
/** The official image of a name on Docker Hub ("postgres", "docker.io/library/postgres:17"), else ''. */
export function officialName(ref: string): string {
  const bare = ref.replace(/@.*$/, '').replace(/^(?:docker\.io|index\.docker\.io)\//, '').replace(/^library\//, '');
  return bare.includes('/') ? '' : bare.replace(/:.*$/, '');
}

/** What an image says about itself. */
export interface ImageFacts { ports: string[]; folders: string[] }
/** One image's own settings (docker image inspect), or a registry's answer with one entry for each kind of machine. */
export function factsOf(raw: unknown): ImageFacts | null {
  const rec = (v: unknown): Record<string, unknown> | null => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
  const top = rec(raw);
  if (!top) return null;
  const one = rec(top['linux/amd64']) ?? rec(Object.entries(top).find(([k]) => k.includes('/'))?.[1]) ?? top;
  const config = rec(one.config) ?? one;
  const ports = Object.keys(rec(config.ExposedPorts) ?? {}).filter((p) => /^\d{1,5}(?:\/(?:tcp|udp))?$/.test(p)).map((p) => p.replace(/\/tcp$/, ''));
  const folders = Object.keys(rec(config.Volumes) ?? {}).filter((p) => p.startsWith('/'));
  return { ports: ports.sort((a, b) => parseInt(a, 10) - parseInt(b, 10)), folders: folders.sort() };
}

/** Variables without which these official images end at once (their own start script says so), and what stands in for each. */
const NEEDS: Readonly<Record<string, { name: string; or: RegExp }>> = {
  postgres: { name: 'POSTGRES_PASSWORD', or: /^POSTGRES_(?:PASSWORD(?:_FILE)?|HOST_AUTH_METHOD)$/ },
  mysql: { name: 'MYSQL_ROOT_PASSWORD', or: /^MYSQL_(?:ROOT_PASSWORD(?:_FILE)?|ALLOW_EMPTY_PASSWORD|RANDOM_ROOT_PASSWORD)$/ },
  mariadb: { name: 'MARIADB_ROOT_PASSWORD', or: /^(?:MARIADB|MYSQL)_(?:ROOT_PASSWORD(?:_FILE|_HASH)?|ALLOW_EMPTY(?:_ROOT)?_PASSWORD|RANDOM_ROOT_PASSWORD)$/ },
};
/** The variable the image needs; `set`: it, or one that stands in for it, has a value. */
export function neededVar(image: string, env: readonly { name: string; value: string }[], extra = ''): { name: string; set: boolean } | null {
  const need = NEEDS[officialName(image.trim())];
  if (!need) return null;
  const more = wordsOf(extra)?.words.map((w) => w.text) ?? [];
  const set = env.some((e) => need.or.test(e.name.trim()) && e.value !== '')
    || more.some((w) => w.startsWith('--env-file') || need.or.test(w.replace(/^--env=/, '').split('=')[0] ?? ''));
  return { name: need.name, set };
}

// ── What the image names, as a beginning ──

/** Databases and queues: other programs on the computer use them, a browser does not. */
const NOT_WEB = new Set([1433, 1521, 3306, 4222, 5432, 5672, 6379, 9042, 9092, 11211, 27017, 33060]);
const SHOWN_AT_ONCE = 2;

/** Who listens now: "0.0.0.0:3000", "[::]:22", "*:80", "127.0.0.1:5432". */
export function taken(host: string, reach: Reach, listening: readonly string[]): boolean {
  return listening.some((l) => {
    const cut = l.lastIndexOf(':');
    if (cut < 0 || l.slice(cut + 1) !== host) return false;
    const ip = l.slice(0, cut).replace(/^\[|\]$/g, '').replace(/%.*$/, '');
    return reach === 'open' || ip === '*' || ip === '0.0.0.0' || ip === '::' || ip === PRIVATE_IP;
  });
}

/** A port like the image's own that is free on the computer. Below 1024 it moves up: 80 becomes 8080. */
export function freePort(inside: string, reach: Reach, listening: readonly string[], used: readonly string[] = []): string {
  const n = parseInt(inside, 10);
  let port = n < 1024 ? n + 8000 : n;
  while (port < 65535 && (used.includes(String(port)) || taken(String(port), reach, listening))) port++;
  return String(port);
}

export const portRow = (id: number, inside: string, listening: readonly string[], used: readonly string[] = []): PortRow => {
  const reach: Reach = NOT_WEB.has(parseInt(inside, 10)) || inside.endsWith('/udp') ? 'here' : 'open';
  return { id, inside, reach, host: freePort(inside, reach, listening, used) };
};

/** Ports with a Hoody address that no browser uses. The address carries web pages only (redis behind one answers 502), and a
 *  database or a cache may ask for no password. */
export const risky = (f: Pick<Whole, 'ports' | 'network' | 'extra'>): PortRow[] =>
  ignoresPorts(f) ? [] : f.ports.filter((p) => p.reach === 'open' && p.host.trim() !== '' && !p.inside.endsWith('/udp') && NOT_WEB.has(parseInt(p.inside, 10)));

/** An image with many ports (a message queue) names them only: which are wanted, nobody can say for the person. */
export function suggestedPorts(facts: ImageFacts | null, listening: readonly string[]): PortRow[] {
  if (!facts || facts.ports.length > SHOWN_AT_ONCE) return [];
  const out: PortRow[] = [];
  for (const p of facts.ports) out.push(portRow(-1 - out.length, p, listening, out.map((r) => r.host)));
  return out;
}

const volumeName = (name: string, inside: string, many: boolean): string => {
  const end = inside.split('/').filter(Boolean).pop() ?? 'data';
  return `${name || 'image'}-${many ? end.replace(/[^A-Za-z0-9_.-]/g, '-') : 'data'}`;
};
/** The folders the image keeps its data in, each in a volume of Docker's own, so nothing is lost when it stops. `used`: the
 *  volumes other rows have. Two folders never get one volume: each would write over the other's files. */
export function suggestedFolders(facts: ImageFacts | null, name: string, used: readonly string[] = []): FolderRow[] {
  const taken = new Set(used.map((v) => v.trim()));
  return (facts?.folders ?? []).map((inside, i, all) => {
    const wanted = volumeName(name, inside, all.length > 1);
    let from = wanted;
    for (let n = 2; taken.has(from); n++) from = `${wanted}-${n}`;
    taken.add(from);
    return { id: -1 - i, kind: 'volume', from, inside, readOnly: false };
  });
}

// ── The line ──

export interface Whole extends Omit<DockerForm, 'ports' | 'folders'> { ports: PortRow[]; folders: FolderRow[] }

/** Names the docker program reads for itself: in its own surroundings they would change it, not the image. */
const DOCKERS_OWN = /^(?:PATH|HOME|DOCKER_.*|LD_.*)$/;
const NAME = /^[A-Za-z_][A-Za-z0-9_]{0,127}$/;
/** Whether a variable can travel outside the line. */
export const carried = (name: string): boolean => NAME.test(name) && !DOCKERS_OWN.test(name);

/** The words after `docker run`. An open quote in a field gives none (`problemsOf` says it). */
export function runWords(f: Whole, envNames: readonly string[]): string[] {
  const out = ['docker', 'run', '--rm'];
  if (f.name.trim()) out.push('--name', f.name.trim());
  for (const p of f.ports) if (p.host.trim() && p.inside.trim()) out.push('-p', `${p.reach === 'here' ? `${PRIVATE_IP}:` : ''}${p.host.trim()}:${p.inside.trim()}`);
  for (const n of envNames) if (n.trim()) out.push('--env', n.trim());
  for (const v of f.folders) if (v.from.trim() && v.inside.trim()) out.push('-v', `${v.from.trim()}:${v.inside.trim()}${v.readOnly ? ':ro' : ''}`);
  if (f.network.trim()) out.push('--network', f.network.trim());
  if (f.memory.trim()) out.push('--memory', f.memory.trim());
  if (f.cpus.trim()) out.push('--cpus', f.cpus.trim());
  out.push(...(wordsOf(f.extra)?.words.map((w) => w.text) ?? []));
  out.push(f.image.trim());
  out.push(...(wordsOf(f.args)?.words.map((w) => w.text) ?? []));
  return out;
}
export const commandOf = (f: Whole, envNames: readonly string[]): string => (f.image.trim() ? line(runWords(f, envNames)) : '');

/** Seconds Stop waits before Docker ends the program by force, and what the daemon waits longer than that: it kills this
 *  script after its own time, and the container has to be gone by then. */
export const STOP_SECS = 7;
export const STOP_EXTRA = 3;
const STOP_MAX = 590;
export const stopSecs = (stop: string): number => (stopOk(stop) && stop.trim() ? Number(stop.trim()) : STOP_SECS);
const stopOk = (stop: string): boolean => !stop.trim() || (/^\d{1,3}$/.test(stop.trim()) && Number(stop) >= 1 && Number(stop) <= STOP_MAX);
/** What the daemon is told to wait at a Stop; undefined: its own default is enough. */
export const daemonWaits = (stop: string): number | undefined => (stopSecs(stop) === STOP_SECS ? undefined : stopSecs(stop) + STOP_EXTRA);

/** Runs its arguments as `docker run`, and `docker stop` when it is asked to stop ($0: the container's name). Docker's own
 *  client only passes the signal on: an image that doesn't listen to it, or a database with someone connected, went on running
 *  after Stop, and its name was taken at the next Start. While the image still downloads there is no container to stop, so the
 *  client is ended.
 *  - The daemon signals the whole process group. In a session of its own the client gets none, so the container is asked to
 *    stop once: some programs quit without cleaning up at a second signal.
 *  - Only the container of this very start is stopped, found by its label (the name and this script's number). One of the same
 *    name may be somebody else's: made by hand while the image downloaded, or left when the client has ended.
 *  - A client that is ended in the moment its container is made may leave it behind, holding the name: it is taken away, and
 *    looked for once more before the next start. Only one that this program made and that never ran.
 *  - The script's own names begin with _: one like `s` could be a variable the image gets.
 *  - 125 is Docker's own failure (no network, a full disk, no such image, a name in use), and so is any failure while Docker
 *    doesn't answer. A slow one doesn't count as a failed start, so the daemon would try again at once, for ever; after a few
 *    quick ones it gives up for good. `again` waits first, so it neither hurries nor gives up.
 *  - Every other exit code is the program's own.
 *  Its two lines in the log say where a start stands (parts/phase.ts). */
export const RETRY_LINE = 'Docker could not start it. The next try is in 60 seconds.';
export const START_LINE = /^Docker starts ([\w.-]+)\.$/;
const script = (secs: number, again: boolean): string =>
  `trap "_s=1; kill -0 \\$_p 2>/dev/null && { _c=\\$(docker ps -qf label=hoody.start=$0.$$); test \\$_c && docker stop -t ${secs} \\$_c >/dev/null 2>&1; test \\$_c || { _k=1; kill -9 \\$_p; }; }" TERM; _s=; _k=; echo "Docker starts $0." >&2; `
  + 'docker rm $(docker ps -aqf label=hoody.program=$0 -f status=created) >/dev/null 2>&1; setsid docker run --label hoody.start=$0.$$ --label hoody.program=$0 "$@" & _p=$!; test $_s && { _k=1; kill -9 $_p; }; while kill -0 $_p 2>/dev/null; do wait $_p; _r=$?; done; test $_k && for _i in 1 2 3 4; do sleep 1; docker rm -f $(docker ps -aqf label=hoody.start=$0.$$) && break; done >/dev/null 2>&1; '
  + `${again ? `test $_r = 0 || test $_s || { test $_r != 125 && docker info >/dev/null 2>&1; } || { echo "${RETRY_LINE}" >&2; sleep 60; }; ` : ''}exit $_r`;
/** What the computer keeps running: the shown line, with a Stop that ends it. `again`: it is started again when it fails. */
export const keptOf = (f: Whole, envNames: readonly string[], { again = true }: { again?: boolean } = {}): string =>
  (f.image.trim() && f.name.trim() ? `sh -c '${script(stopSecs(f.stop), again)}' ${[f.name.trim(), ...runWords(f, envNames).slice(2)].map(keptWord).join(' ')}` : '');

const KEPT = /^trap "[^"]*\bdocker ps -qf label=hoody\.start=\$0\.\$\$\); test \\\$_c && docker stop -t (\d+) \\\$_c /;
/** The form a kept line was made from, and the names of its variables. null: the line is not one of this form's. */
export function readKept(command: string, stored?: readonly string[]): { form: DockerForm; env: string[] } | null {
  const words = wordsOf(command)?.words.map((w) => w.text);
  const secs = words?.[0] === 'sh' && words[1] === '-c' ? KEPT.exec(words[2] ?? '')?.[1] : undefined;
  if (!words || secs === undefined || words.length < 5) return null;
  const got = parseRun(`docker run ${line(words.slice(4).map((w) => w.replace(/%%/g, '%')))}`, true);
  if (!got) return null;
  // `stored`: the variables the program has. One named in the line without being one of them was typed into the free field.
  const names = got.env.map((e) => e.name);
  const typed = names.filter((n) => stored && !stored.includes(n));
  const extra = [got.form.extra, ...typed.map((n) => `--env ${n}`)].filter(Boolean).join(' ');
  return { form: { ...got.form, extra, stop: Number(secs) === STOP_SECS ? '' : secs }, env: names.filter((n) => !typed.includes(n)) };
}

// ── Options, one by one ──

interface Opt { /** Its long name where it has one. */ name: string; value?: string; as: string }
/** The free field as Docker reads it. `bad`: the first word that would make it read the image, or what follows, as something
 *  else. */
function optionsOf(words: readonly string[]): { opts: Opt[]; bad?: { code: 'optionFirst' | 'optionEnd'; what: string } } {
  const opts: Opt[] = [];
  for (let i = 0; i < words.length; i++) {
    const w = words[i] as string;
    if (!/^-./.test(w) || w === '--') return { opts, bad: { code: 'optionFirst', what: w } };
    if (w.startsWith('--')) {
      const eq = w.indexOf('=');
      const name = eq < 0 ? w : w.slice(0, eq);
      if (eq >= 0) { opts.push({ name, value: w.slice(eq + 1), as: w }); continue; }
      if (FLAGS.has(name)) { opts.push({ name, as: w }); continue; }
      const value = words[++i];
      if (value === undefined) return { opts, bad: { code: 'optionEnd', what: w } };
      opts.push({ name, value, as: w });
      continue;
    }
    for (let k = 1; k < w.length; k++) {
      const c = w[k] as string;
      const name = LONG[c] ?? `-${c}`;
      if (FLAGS.has(name)) { opts.push({ name, as: w }); continue; }
      const value = w.slice(k + 1).replace(/^=/, '') || words[++i];
      if (value === undefined) return { opts, bad: { code: 'optionEnd', what: w } };
      opts.push({ name, value, as: w });
      break;
    }
  }
  return { opts };
}
const extraOf = (extra: string): ReturnType<typeof optionsOf> => optionsOf(wordsOf(extra)?.words.map((w) => w.text) ?? []);

// ── Who can reach it ──

/** `host`: every port it opens is the computer's own. `open`: a row of its own has an address. `extra`: a port in the free
 *  field has. `udp`: open, but no Hoody address carries it. `own`: another container's network decides. `here`: only programs
 *  on the computer. `none`: no port. */
export type Who = 'host' | 'open' | 'extra' | 'udp' | 'own' | 'here' | 'none';
type Reached = Pick<Whole, 'ports' | 'network' | 'extra'>;
const netsOf = (f: Pick<Whole, 'network' | 'extra'>): string[] =>
  [f.network.trim(), ...extraOf(f.extra).opts.filter((o) => o.name === '--network' || o.name === '--net').map((o) => o.value ?? '')].filter(Boolean);
/** On these networks Docker opens no port of the rows. */
export const ignoresPorts =(f: Pick<Whole, 'network' | 'extra'>): boolean => netsOf(f).some((n) => n === 'host' || n === 'none' || n.startsWith('container:'));
const isOpen = (p: PortRow): boolean => p.reach === 'open' && p.host.trim() !== '';
export const isUdp = (p: PortRow): boolean => p.inside.trim().endsWith('/udp');

export function reachOf(f: Reached): Who {
  const nets = netsOf(f);
  if (nets.includes('host')) return 'host';
  if (nets.some((n) => n.startsWith('container:'))) return 'own';
  if (nets.includes('none')) return 'none';
  if (doorOf(f)) return 'open';
  const { opts } = extraOf(f.extra);
  const published = opts.filter((o) => o.name === '--publish').map((o) => o.value ?? '');
  // 127.0.0.1 can be reached through an address; the rest of 127. can't.
  const wide = published.filter((v) => !/^127\.(?!0\.0\.1:)/.test(v));
  if (opts.some((o) => o.name === '--publish-all' && !/^(?:false|f|0)$/i.test(o.value ?? '')) || wide.some((v) => !v.endsWith('/udp'))) return 'extra';
  if (wide.length || f.ports.some((p) => isOpen(p) && isUdp(p))) return 'udp';
  return published.length || f.ports.some((p) => p.host.trim()) ? 'here' : 'none';
}
/** The first port that has an address: the one the program's own address leads to. */
export const doorOf = (f: Reached): PortRow | undefined => (ignoresPorts(f) ? undefined : f.ports.find((p) => isOpen(p) && !isUdp(p)));

// ── Data ──

/** Folders the image keeps data in that no place outside the container is given for: what is in them is gone when it stops.
 *  Only the very folder counts. With a place one level higher Docker still makes a nameless volume for the folder itself, and
 *  deletes it with the container. */
export function uncovered(folders: readonly string[], rows: readonly FolderRow[], extra = ''): string[] {
  const bare = (p: string) => p.trim().replace(/(.)\/+$/, '$1');
  const has = new Set(rows.map((r) => bare(r.inside)));
  for (const o of extraOf(extra).opts) {
    const v = o.value ?? '';
    if (o.name === '--volume' && v.includes(':')) has.add(bare(v.split(':')[1] ?? ''));
    if (o.name === '--tmpfs') has.add(bare(v.split(':')[0] ?? ''));
    if (o.name !== '--mount') continue;
    const to = /(?:^|,)(?:dst|destination|target)=([^,]+)/.exec(v)?.[1];
    if (to && (/(?:^|,)type=tmpfs(?:,|$)/.test(v) || /(?:^|,)(?:src|source)=[^,]/.test(v))) has.add(bare(to));
  }
  return folders.filter((f) => !has.has(bare(f)));
}
/** Volumes of Docker's own that hold the program's data: they stay when it is removed. */
export const volumesOf = (f: Pick<DockerForm, 'folders'>): string[] => [...new Set((f.folders ?? []).filter((v) => v.kind === 'volume' && VOLUME.test(v.from)).map((v) => v.from))];

// ── Checks ──

export type Part = 'image' | 'vars' | 'ports' | 'folders' | 'more';
export type Code =
  | 'image' | 'need' | 'envOwn' | 'port' | 'portTwice' | 'portTaken' | 'folderInside' | 'folderTwice' | 'volume' | 'folder' | 'memory' | 'cpus' | 'network'
  | 'quote' | 'shell' | 'option' | 'optionFirst' | 'optionEnd' | 'cut' | 'nameShort' | 'nameUsed' | 'stop';
export interface Problem { part: Part; code: Code; field?: keyof DockerForm; row?: number; what?: string }

/** Options that fight with how the program is kept. */
const FIGHTS = new Set(['--detach', '--tty', '--restart', '--name', '--cidfile', '--help']);
const fights = (o: Opt): boolean => FIGHTS.has(o.name) || (o.name === '--rm' && o.value !== undefined && o.value !== 'true');
const VOLUME = /^[A-Za-z0-9][A-Za-z0-9_.-]+$/;
/** The daemon's settings file ends a line at a space before ; or #, inside quotes too. */
const CUT = /\s[;#]/;
const portNumber = (v: string): boolean => /^\d{1,5}$/.test(v) && Number(v) >= 1 && Number(v) <= 65535;

/** `containers`: names Docker has on the computer, this program's own left out. */
export function problemsOf(f: Whole, env: readonly { name: string; value: string }[], listening: readonly string[] = [], containers: readonly string[] = []): Problem[] {
  const out: Problem[] = [];
  const image = f.image.trim();
  if (image && !imageOk(image)) out.push({ part: 'image', code: 'image', field: 'image' });
  const need = neededVar(image, env, f.extra);
  if (need && !need.set) out.push({ part: 'vars', code: 'need', what: need.name });
  for (const e of env) if (DOCKERS_OWN.test(e.name.trim())) out.push({ part: 'vars', code: 'envOwn', what: e.name.trim() });
  const ports = new Set<string>();
  for (const p of ignoresPorts(f) ? [] : f.ports) {
    const [inside = '', proto = 'tcp', more] = p.inside.trim().split('/');
    const host = p.host.trim();
    if (!portNumber(host) || !portNumber(inside) || !/^(?:tcp|udp)$/.test(proto) || more !== undefined) { out.push({ part: 'ports', code: 'port', row: p.id }); continue; }
    const key = `${host}/${proto}`;
    if (ports.has(key)) out.push({ part: 'ports', code: 'portTwice', row: p.id, what: host });
    else if (proto === 'tcp' && taken(host, p.reach, listening)) out.push({ part: 'ports', code: 'portTaken', row: p.id, what: host });
    ports.add(key);
  }
  const inside = new Set<string>();
  for (const v of f.folders) {
    const to = v.inside.trim();
    const from = v.from.trim();
    if (!/^\/[^:]*$/.test(to) || to === '/') out.push({ part: 'folders', code: 'folderInside', row: v.id });
    else if (inside.has(to)) out.push({ part: 'folders', code: 'folderTwice', row: v.id, what: to });
    else if (v.kind === 'volume' && !VOLUME.test(from)) out.push({ part: 'folders', code: 'volume', row: v.id });
    else if (v.kind === 'folder' && !/^\/[^:]+$/.test(from)) out.push({ part: 'folders', code: 'folder', row: v.id });
    else if (CUT.test(from) || CUT.test(to)) out.push({ part: 'folders', code: 'cut', row: v.id });
    inside.add(to);
  }
  if (f.name.trim().length === 1) out.push({ part: 'more', code: 'nameShort', field: 'name' });
  else if (containers.includes(f.name.trim())) out.push({ part: 'more', code: 'nameUsed', field: 'name', what: f.name.trim() });
  if (!stopOk(f.stop)) out.push({ part: 'more', code: 'stop', field: 'stop' });
  if (f.network.trim() && /\s/.test(f.network.trim())) out.push({ part: 'more', code: 'network', field: 'network' });
  if (f.memory.trim() && !/^\d+(?:\.\d+)?[bkmg]?$/i.test(f.memory.trim())) out.push({ part: 'more', code: 'memory', field: 'memory' });
  if (f.cpus.trim() && !(/^\d*\.?\d+$/.test(f.cpus.trim()) && Number(f.cpus) > 0)) out.push({ part: 'more', code: 'cpus', field: 'cpus' });
  for (const field of ['args', 'extra'] as const) {
    const got = wordsOf(f[field]);
    if (!got) { out.push({ part: 'more', code: 'quote', field }); continue; }
    const shell = got.words.find((w) => w.shell);
    if (got.rest || shell) { out.push({ part: 'more', code: 'shell', field, what: got.rest || shell?.text || '' }); continue; }
    if (got.words.some((w) => CUT.test(w.text))) { out.push({ part: 'more', code: 'cut', field }); continue; }
    if (field !== 'extra') continue;
    const { opts, bad } = extraOf(f.extra);
    const no = opts.find(fights);
    if (no) out.push({ part: 'more', code: 'option', field, what: no.as });
    else if (bad) out.push({ part: 'more', code: bad.code, field, what: bad.what });
  }
  return out;
}

// ── A pasted line ──

export type NoteCode = 'kept' | 'after' | 'folder' | 'value' | 'private' | 'shell';
export interface PasteNote { code: NoteCode; what: string }
export interface Pasted {
  form: DockerForm;
  env: { name: string; value: string }[];
  /** What --restart asked for; undefined: nothing was said. */
  restart?: 'always' | 'failure' | 'no';
  notes: PasteNote[];
}

const RUN_LINE = /^\s*(?:\$\s+)?(?:sudo\s+(?:-\S+\s+)*)?(?:docker|podman)\s+(?:container\s+)?run\s/;
export const isRunLine = (text: string): boolean => RUN_LINE.test(text);

const FLAGS = new Set(['--detach', '--interactive', '--tty', '--rm', '--init', '--privileged', '--publish-all', '--read-only', '--oom-kill-disable', '--no-healthcheck', '--sig-proxy', '--disable-content-trust', '--quiet', '--use-api-socket', '--help']);
const LONG: Readonly<Record<string, string>> = { d: '--detach', i: '--interactive', t: '--tty', P: '--publish-all', q: '--quiet', p: '--publish', e: '--env', v: '--volume', m: '--memory' };
const HOME = '/home/user';

/** A `docker run` line as the form. null: it is none, a quote is open, or it names no image. `own`: a line this form wrote.
 *  Only what its fields write themselves goes back into them: a variable with its value or a port in another form was typed
 *  into the free field, and stays there as it was. */
export function parseRun(text: string, own = false): Pasted | null {
  if (!isRunLine(text)) return null;
  const got = wordsOf(text.replace(RUN_LINE, ''));
  if (!got) return null;
  const { words } = got;
  const form: DockerForm = { ...EMPTY_DOCKER, ports: [], folders: [] };
  const env: Pasted['env'] = [];
  const notes: PasteNote[] = [];
  const extra: string[] = [];
  const kept: string[] = [];
  let restart: Pasted['restart'];
  let id = 1;
  const keep = (...w: Word[]) => void extra.push(asWritten(w));
  const say = (code: NoteCode, what: string) => void notes.push({ code, what });

  const port = (v: string): boolean => {
    const m = /^(?:(\d+(?:\.\d+){3}):)?(?:(\d{1,5})?:)?(\d{1,5}(?:\/(?:tcp|udp))?)$/.exec(v);
    if (!m || (m[1] && m[1] !== '0.0.0.0' && !m[1].startsWith('127.'))) return false;
    if (own && (!m[2] || (m[1] && m[1] !== PRIVATE_IP))) return false;
    const reach: Reach = m[1]?.startsWith('127.') ? 'here' : 'open';
    if (m[1] === '127.0.0.1') say('private', m[2] ?? m[3] ?? '');
    form.ports?.push({ id: id++, host: m[2] ?? parseInt(m[3] as string, 10).toString(), inside: (m[3] as string).replace(/\/tcp$/, ''), reach });
    return true;
  };
  const folder = (w: Word): boolean => {
    const parts = w.text.split(':');
    if (parts.length < 2 || parts.length > 3 || (parts[2] !== undefined && parts[2] !== 'ro' && parts[2] !== 'rw')) return false;
    let from = parts[0] as string;
    const inside = parts[1] as string;
    if (!inside.startsWith('/') || (own && !/^[/\w]/.test(from))) return false;
    from = from.replace(/^(?:~|\$HOME|\$\{HOME\})(?=\/|$)/, HOME);
    // Where the line was meant to be typed is not known: the person chooses the folder.
    if (/^(?:\$PWD|\$\{PWD\}|\$\(pwd\)|`pwd`|%cd%|\.{1,2})(?:\/|$)/i.test(from)) { say('folder', from); from = ''; }
    else if (/[$`~]/.test(from) && w.shell) return false;
    form.folders?.push({ id: id++, kind: from === '' || from.startsWith('/') ? 'folder' : 'volume', from, inside, readOnly: parts[2] === 'ro' });
    return true;
  };
  const variable = (w: Word): boolean => {
    const cut = w.text.indexOf('=');
    const name = cut < 0 ? w.text : w.text.slice(0, cut);
    if (!carried(name) || (own && cut >= 0)) return false;
    const value = cut < 0 || w.shell ? '' : w.text.slice(cut + 1);
    if (cut < 0 || w.shell) say('value', name);
    const was = env.findIndex((e) => e.name === name);
    if (was >= 0) env.splice(was, 1);
    env.push({ name, value });
    return true;
  };
  /** One option with its value. `as`: the words it was written with. */
  const option = (name: string, value: Word, as: Word[]) => {
    const v = value.text;
    if (name === '--publish' && port(v)) return;
    if (name === '--volume' && folder(value)) return;
    if (name === '--env' && variable(value)) return;
    if (name === '--name' && !form.name) { form.name = v; return; }
    if (name === '--restart') { restart = v === 'no' ? 'no' : v.startsWith('on-failure') ? 'failure' : 'always'; return; }
    if ((name === '--network' || name === '--net') && !form.network) { form.network = v; return; }
    if (name === '--memory' && !form.memory) { form.memory = v; return; }
    if (name === '--cpus' && !form.cpus) { form.cpus = v; return; }
    if (name === '--stop-timeout' && !own && !form.stop && stopOk(v)) { form.stop = v; return; }
    if (value.shell) say('shell', v);
    keep(...as);
  };
  const flag = (name: string, as: string) => {
    if (name === '--rm') return;
    if (own) keep(plain(as));
    else if (name === '--detach' || name === '--interactive' || name === '--tty') kept.push(as);
    else keep(plain(as));
  };

  let i = 0;
  for (; i < words.length; i++) {
    const w = words[i] as Word;
    if (!w.text.startsWith('-') || w.text === '-') break;
    if (w.text === '--') { i++; break; }
    if (w.text.startsWith('--')) {
      const eq = w.text.indexOf('=');
      const name = eq < 0 ? w.text : w.text.slice(0, eq);
      if (FLAGS.has(name)) { flag(name, w.text); continue; }
      if (eq >= 0) { option(name, { text: w.text.slice(eq + 1), shell: w.shell }, [w]); continue; }
      const v = words[++i];
      if (!v) { keep(w); break; }
      option(name, v, [w, v]);
      continue;
    }
    // -itp 80:80, -p80:80, -eA=1: flags first, then one option whose value is the rest or the next word.
    for (let k = 1; k < w.text.length; k++) {
      const c = w.text[k] as string;
      const name = LONG[c] ?? `-${c}`;
      if (FLAGS.has(name)) { flag(name, `-${c}`); continue; }
      const rest = w.text.slice(k + 1).replace(/^=/, '');
      const v: Word | undefined = rest ? { text: rest, shell: w.shell } : words[++i];
      if (v) option(name, v, [plain(`-${c}`), v]);
      else keep(plain(`-${c}`));
      break;
    }
  }
  const image = words[i];
  if (!image) return null;
  form.image = image.text;
  const args = words.slice(i + 1);
  form.args = asWritten(args);
  const open = args.find((w) => w.shell) ?? (image.shell ? image : undefined);
  if (open) say('shell', open.text);
  if (kept.length) notes.unshift({ code: 'kept', what: kept.join(' ') });
  if (got.rest) say('after', got.rest);
  form.extra = extra.join(' ');
  return { form, env, notes, ...(restart ? { restart } : {}) };
}
