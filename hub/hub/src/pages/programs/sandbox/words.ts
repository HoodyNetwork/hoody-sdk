// A stored block in plain words, one line per limit, for the panel. Only what the block says: never what the
// running process does (the daemon does not report that).
import type { StringKey, Translate } from '@kit';
import type { HostPart, PortSpec, SandboxBlock } from './block';
import type strings from './strings.en.json';

type T = Translate<typeof strings>;
type Key = StringKey<typeof strings>;

// Inner fields come as the computer sent them: anything but a list reads as none.
const arr = (v: unknown): readonly (string | PortSpec)[] => (Array.isArray(v) ? (v as (string | PortSpec)[]) : []);
const list = (xs: unknown) => arr(xs).map(String).join(', ');

/** "50/s" is "50 a second", "600/m" is "600 a minute"; anything else as it is. */
const pace = (t: T, v: string): string => {
  const m = /^([0-9]+)\/([sm])$/.exec(v);
  return m ? t(m[2] === 's' ? 'sb.s.aSecond' : 'sb.s.aMinute', { n: m[1] ?? '' }) : v;
};

/** The limits of one part of the block, under the name the editor gives that part. */
export interface BlockGroup {
  readonly name: 'sb.ed.files' | 'sb.ed.network' | 'sb.ed.resources' | 'sb.ed.docker';
  readonly lines: readonly string[];
  /** The same limits as the panel's row says them: a long rule in a few words, every other line as in `lines`. */
  readonly brief: readonly string[];
  /** Only what a person set there, worded to stand one after the other in a line; what follows from it is left out. */
  readonly said: readonly string[];
}

const UNIT = { K: ' KB', M: ' MB', G: ' GB' } as const;
/** A stored size as people write it: 512M is "512 MB". Anything else as it is. */
const size = (v: string): string => String(v).replace(/^([0-9]+)([KMG])$/, (_, n: string, u: keyof typeof UNIT) => n + UNIT[u]);

/** The rules of a part whose whole sentence the panel's row shortens, in their order. */
export const longLines = (g: BlockGroup): readonly string[] => g.lines.filter((line) => !g.brief.includes(line));

/** The limits the block sets, by the editor's parts and in its order; a part without a limit is left out. */
export function blockGroups(t: T, b: SandboxBlock): readonly BlockGroup[] {
  const files: string[] = [];
  const fs = b.filesystem;
  if (fs?.read_only_root) files.push(arr(fs.writable).length ? t('sb.w.ro', { paths: list(fs.writable) }) : t('sb.w.roAll'));
  if (arr(fs?.hidden).length) files.push(t('sb.w.hidden', { paths: list(fs?.hidden) }));
  const network: string[] = [];
  const short: string[] = [];
  const set: string[] = [];
  const net = (line: string, brief = line, chosen = true) => {
    network.push(line);
    short.push(brief);
    if (chosen) set.push(brief);
  };
  const n = b.network;
  if (n?.mode === 'none') net(t('sb.w.netNone'));
  if (n?.mode === 'restricted') net(arr(n.connect_ports).length ? t('sb.w.netRestrictedTo', { ports: list(n.connect_ports) }) : t('sb.w.netRestricted'));
  // bind_ports limits listening only in restricted mode (Landlock TCP rules); elsewhere it only names
  // ports, and the words say listening is not limited.
  if (n?.bind_ports) {
    const ports = arr(n.bind_ports);
    if (n.mode === 'restricted') net(ports.length ? t('sb.w.listen', { ports: list(ports) }) : t('sb.w.listenNone'));
    else if (ports.length) net(t('sb.w.ports', { ports: list(ports) }), t('sb.s.ports', { ports: list(ports) }));
  }
  // Inbound rules: new IPv4 TCP connections from outside; replies pass, and the computer's own and
  // the platform's connections pass unless turned off; the rate is a meter per source address.
  const inbound = arr(n?.ingress_allow_from).length > 0 || !!n?.ingress_rate_limit;
  if (arr(n?.ingress_allow_from).length) net(t('sb.w.inbound', { list: list(n?.ingress_allow_from) }), t('sb.s.inbound', { list: list(n?.ingress_allow_from) }));
  if (n?.ingress_rate_limit) net(t('sb.w.rate', { rate: String(n.ingress_rate_limit) }), t('sb.s.rate', { rate: pace(t, String(n.ingress_rate_limit)) }));
  if (inbound) {
    if (n?.ingress_allow_platform === false) net(t('sb.w.noLocal'));
    else net(t('sb.w.platform'), t('sb.s.platform'), false);
  }
  if (inbound && n?.mode !== 'restricted') net(t('sb.w.otherPorts'), t('sb.s.otherPorts'), false);
  if (n?.udp === 'deny') net(t('sb.w.udp'));
  const resources: string[] = [];
  const p = b.process;
  if (p?.max_memory) resources.push(t('sb.w.memory', { v: size(p.max_memory) }));
  if (p?.max_pids !== undefined) resources.push(t('sb.w.pids', { v: p.max_pids }));
  if (p?.max_open_files !== undefined) resources.push(t('sb.w.files', { v: p.max_open_files }));
  if (p?.max_cpu) resources.push(t('sb.w.cpu', { v: p.max_cpu }));
  if (p?.max_file_size) resources.push(t('sb.w.fileSize', { v: size(p.max_file_size) }));
  const own = resources.length;
  if (p?.private_tmp) resources.push(p.tmp_size ? t('sb.w.tmpSize', { v: size(p.tmp_size) }) : t('sb.w.tmp'));
  // After another limit it goes on in the same sentence.
  const inLine = own && p?.private_tmp ? [...resources.slice(0, own), p.tmp_size ? t('sb.s.tmpSize', { v: size(p.tmp_size) }) : t('sb.s.tmp')] : resources;
  const docker = p?.keep_docker_group === true ? [t('sb.w.docker')] : [];
  const groups: readonly BlockGroup[] = [
    { name: 'sb.ed.files', lines: files, brief: files, said: files },
    { name: 'sb.ed.network', lines: network, brief: short, said: set },
    { name: 'sb.ed.resources', lines: resources, brief: resources, said: inLine },
    { name: 'sb.ed.docker', lines: docker, brief: docker, said: docker },
  ];
  return groups.filter((g) => g.lines.length > 0);
}

/** One line per limit the block sets, in the editor's order, then Docker access when the block keeps it. ['Restricts nothing'] for a block that sets none. */
export function blockLines(t: T, b: SandboxBlock): string[] {
  const out = blockGroups(t, b).flatMap((g) => g.lines);
  return out.length ? out : [t('sb.w.nothing')];
}

/** The missing host parts in words ("the sandbox runtime, the firewall tool"). */
export function partsText(t: T, parts: readonly HostPart[]): string {
  return parts.map((p) => t(`sb.part.${p}` as Key)).join(t('sb.partsJoin'));
}
