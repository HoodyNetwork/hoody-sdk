// Is it really that server? The key a server shows is asked for before anything is sent to it, on the computer the connection goes
// through, and compared with what that computer knows already: the known hosts of its own user, the same list ssh itself keeps.
//   - `known`: it shows the key it had the last time. `new`: never seen there. `changed`: another key than the one written there.
//     `none`: not to be told (it goes through a jump, does not answer, or the computer lacks the tools); a password or a key typed
//     in the form then stays there (SshForm), and only a connection without one goes on, checked by ssh itself.
//   - trustHostKey writes the key there, in place of an older one, once the person said yes.
//   - Two fixed commands on pipes, for the host, the port and the user of the form (sshRules' signs only) and a public key. No
//     password and no private key is ever part of them.
import { api, defineRoute, isRecord } from '@core';
import type { BoardComputer } from '../computers';
import type { Ssh } from '../sshRules';
import { boardTarget } from '../termSessions';
import { OWN_USER } from './sshAs';

/** A public key as ssh writes it: its kind and its base64. */
export type HostKey = string;
export type HostCheck =
  | { readonly s: 'none' }
  | { readonly s: 'known'; readonly key: HostKey | null }
  | { readonly s: 'new' | 'changed'; readonly key: HostKey; readonly print: string };

/** The kinds the terminal can hold a connection to, the best first. */
const KINDS = ['ssh-ed25519', 'ecdsa-sha2-nistp256', 'ssh-rsa'] as const;
const KEY = /^(?:ssh-ed25519|ecdsa-sha2-nistp256|ssh-rsa) [A-Za-z0-9+/]+={0,2}$/;

const HEAD = /^h='[A-Za-z0-9._:[\]-]+'; p=\d{1,5}; u='[A-Za-z0-9._-]+'\n/;
// What ssh itself would make of the name: the person's own ssh settings may give another address or lead through a jump.
const RESOLVE = [
  "c=$(ssh -G -p \"$p\" -l \"$u\" -- \"$h\" 2>/dev/null)",
  "printf '%s\\n' \"$c\" | grep -qiE '^proxy(jump|command) ' && exit 3",
  "h=$(printf '%s\\n' \"$c\" | sed -n 's/^hostname //p' | tr 'A-Z' 'a-z' | tr -d '[]')",
  "n=$(printf '%s\\n' \"$c\" | sed -n 's/^hostkeyalias //p')",
  '[ -n "$h" ] || exit 3',
  '[ -n "$n" ] || { n=$h; [ "$p" = 22 ] || n="[$h]:$p"; }',
].join('\n');
const CHECK = [
  RESOLVE,
  "ssh-keygen -F \"$n\" 2>/dev/null | grep -v '^#' | sed 's/^/K /'",
  "ssh-keyscan -T 5 -p \"$p\" \"$h\" 2>/dev/null | grep -v '^#' | while read -r _ t b; do",
  "echo \"S $t $b $(printf '%s %s\\n' \"$t\" \"$b\" | ssh-keygen -lf - 2>/dev/null | cut -d' ' -f2)\"",
  'done',
].join('\n');
const TRUST = [
  RESOLVE,
  'umask 077; mkdir -p ~/.ssh; f=~/.ssh/known_hosts',
  'ssh-keygen -R "$n" >/dev/null 2>&1',
  '[ -s "$f" ] && [ -n "$(tail -c1 "$f")" ] && echo >> "$f"',
  'printf \'%s %s\\n\' "$n" "$k" >> "$f"',
].join('\n');
const KEY_LINE = /^k='(?:ssh-ed25519|ecdsa-sha2-nistp256|ssh-rsa) [A-Za-z0-9+/]+={0,2}'\n/;

const head = (x: Ssh): string => `h='${x.host}'; p=${x.port}; u='${x.user}'\n`;
/** Only these two commands, with only those signs in them. */
export function isHostKeyCommand(command: unknown): boolean {
  if (typeof command !== 'string') return false;
  const m = HEAD.exec(command);
  if (!m) return false;
  const rest = command.slice(m[0].length);
  if (rest === CHECK) return true;
  const k = KEY_LINE.exec(rest);
  return k !== null && rest.slice(k[0].length) === TRUST;
}

export const hostKeyRoute = defineRoute<unknown>({
  method: 'POST', path: '/api/v1/terminal/execute', scope: 'kit', kit: 'terminal', index: 0, query: ['ephemeral'],
  body: ['command', 'mode', 'wait', 'timeout', 'cwd', 'user'], maxBytes: 256 << 10, timeoutMs: 20_000,
  guard: (r) => isHostKeyCommand((r.body as { command?: unknown } | null)?.command),
});

async function run(computer: BoardComputer, command: string): Promise<{ out: string; code: number | null }> {
  const raw = await api(hostKeyRoute, { index: 0, target: boardTarget(computer), recovers: true, query: { ephemeral: true }, body: { command, mode: 'raw', wait: true, timeout: 15, cwd: '/', user: OWN_USER } });
  if (!isRecord(raw) || typeof raw.stdout_b64 !== 'string') throw new Error('BAD_ANSWER');
  return { out: atob(raw.stdout_b64), code: typeof raw.exit_code === 'number' ? raw.exit_code : null };
}

/** What the check printed: `K` a line of the known hosts, `S` a key the server shows and its fingerprint. */
export function readHostCheck(out: string): HostCheck {
  const known: string[] = [];
  const shown = new Map<string, { key: HostKey; print: string }>();
  let any = false;
  for (const line of out.split('\n')) {
    const w = line.trim().split(/\s+/);
    if (w[0] === 'K') {
      // A line may begin with a mark. One that takes a key back never makes it known; one for an issuer of keys is ssh's own matter.
      if (w[1] === '@cert-authority') return { s: 'none' };
      if (w[1]?.startsWith('@')) { any = true; continue; }
      if (w[3]) { any = true; known.push(`${w[2]} ${w[3]}`); }
    } else if (w[0] === 'S' && w[1] && w[2]) shown.set(w[1], { key: `${w[1]} ${w[2]}`, print: w[3]?.startsWith('SHA256:') ? w[3] : '' });
  }
  if (!shown.size) return { s: 'none' };
  const same = [...shown.values()].filter((x) => known.includes(x.key)).map((x) => x.key);
  if (same.length) return { s: 'known', key: KINDS.map((k) => same.find((x) => x.startsWith(k + ' '))).find((x) => x !== undefined && KEY.test(x)) ?? null };
  const best = KINDS.map((k) => shown.get(k)).find((x) => x !== undefined && x.print !== '' && KEY.test(x.key));
  return best ? { s: any ? 'changed' : 'new', ...best } : { s: 'none' };
}

export async function checkHostKey(computer: BoardComputer, ssh: Ssh): Promise<HostCheck> {
  try {
    const r = await run(computer, head(ssh) + CHECK);
    return r.code === 3 ? { s: 'none' } : readHostCheck(r.out);
  } catch { return { s: 'none' }; }
}

/** Written down for the next time. That it was not stops nothing: this connection is held to the key anyway. */
export async function trustHostKey(computer: BoardComputer, ssh: Ssh, key: HostKey): Promise<void> {
  if (!KEY.test(key)) return;
  await run(computer, `${head(ssh)}k='${key}'\n${TRUST}`).catch(() => undefined);
}
