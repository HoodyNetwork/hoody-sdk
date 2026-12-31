// Fixtures only: what the sample computer answers to the Docker form's two reads (reads.ts), and one image it keeps.
import { answers, fixtureWorld, reply, type FixtureRule } from '@core';
import { removeRoute } from '../../parts/remove';
import { sandboxRoutes } from '../../sandbox/routes';
import { EMPTY_DOCKER, keptOf, type Whole } from './docker.pure';
import { dockerDropRoute, dockerReadRoute } from './reads';

const b64 = (text: string): string => btoa(text);
const ran = (stdout: string, stderr = '', exit_code = 0) => answers.ok({ stdout_b64: b64(stdout), stderr_b64: b64(stderr), exit_code, completion: 'exited' }, 120);

const keys = (list: readonly string[]) => Object.fromEntries(list.map((k) => [k, {}]));
const image = (ports: readonly string[], folders: readonly string[] = []) => ({ ExposedPorts: keys(ports), Volumes: keys(folders) });
/** What these images say of themselves (docker buildx imagetools inspect, December 2026). */
const IMAGES: Record<string, object> = {
  postgres: image(['5432/tcp'], ['/var/lib/postgresql']),
  'postgres:17': image(['5432/tcp'], ['/var/lib/postgresql/data']),
  redis: image(['6379/tcp'], ['/data']),
  'redis:7': image(['6379/tcp'], ['/data']),
  nginx: image(['80/tcp']),
  'nginx:1.29': image(['80/tcp']),
  mysql: image(['3306/tcp', '33060/tcp'], ['/var/lib/mysql']),
  rabbitmq: image(['4369/tcp', '5671/tcp', '5672/tcp', '15691/tcp', '15692/tcp', '25672/tcp'], ['/var/lib/rabbitmq']),
};
/** Images on the computer already. */
const HERE = new Set(['redis']);

const LISTENING = ['0.0.0.0:3000', '0.0.0.0:8001', '0.0.0.0:5432', '127.0.0.1:9229', '[::]:22'];

const PG: Whole = {
  ...EMPTY_DOCKER, image: 'postgres:17', name: 'postgres', memory: '512m',
  ports: [{ id: 1, host: '5433', inside: '5432', reach: 'here' }],
  folders: [{ id: 1, kind: 'volume', from: 'postgres-data', inside: '/var/lib/postgresql/data', readOnly: false }],
};
const kept = () => ({
  id: 50, name: 'postgres', command: keptOf(PG, ['POSTGRES_PASSWORD', 'TZ']), user: 'user', enabled: true, boot: true, hoody_kit: false, autorestart: 'unexpected' as unknown,
  environment: { POSTGRES_PASSWORD: 'FAKE-never-shown', TZ: 'UTC' } as Record<string, string>, ready_port: undefined as number | undefined, stop_wait_seconds: undefined as number | undefined,
});
/** What the sample computer's Docker holds now, and what was sent about the image it keeps (the 'docker-kept' state). */
export const dockerWorld = { /** KB, as `df` says it. */ free: 40_000_000, /** Whether a started container runs; null: Docker does not say. */ runs: true as boolean | null, listening: [] as string[], containers: [] as string[], volumes: [] as string[], program: kept(), removed: false, edits: [] as Record<string, unknown>[], dropped: [] as string[] };
export function resetDockerWorld(): void {
  Object.assign(dockerWorld, { free: 40_000_000, runs: true, listening: [], containers: [], volumes: [], program: kept(), removed: false, edits: [], dropped: [] });
}

/** Program 50 is postgres, kept by Run a program: its read, its edit, its removal, and its data's. */
export const keptRules: FixtureRule[] = [
  reply(sandboxRoutes.program, () => answers.ok({ success: true, program: structuredClone(dockerWorld.program) }), { when: (req) => /\/programs\/50(?:\?.*)?$/.test(req.path) }),
  reply(sandboxRoutes.edit, (req) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    dockerWorld.edits.push(body);
    Object.assign(dockerWorld.program, body);
    return answers.ok({ success: true, program: structuredClone(dockerWorld.program) });
  }, { when: (req) => /\/programs\/edit\/50(?:\?.*)?$/.test(req.path) }),
  reply(removeRoute, () => {
    dockerWorld.removed = true;
    return answers.ok({ success: true, id: 50 });
  }, { when: (req) => /\/programs\/remove\/50(?:\?.*)?$/.test(req.path) }),
  reply(dockerDropRoute, (req) => {
    dockerWorld.dropped.push(String((req.body as { command?: unknown } | null)?.command ?? '').split('\n').pop() ?? '');
    return ran('postgres-data\n');
  }, { when: (req) => String((req.body as { command?: unknown } | null)?.command ?? '').startsWith('n=') }),
];

const SAYS = { up: 'DOCKER\nUP\n', down: 'DOCKER\nDOWN\n', denied: 'DOCKER\nDENIED\n', none: '' };

export const dockerRules = ({ docker = 'up' }: { docker?: keyof typeof SAYS } = {}): FixtureRule[] => [
  reply(dockerReadRoute, (req) => {
    const command = String((req.body as { command?: unknown } | null)?.command ?? '');
    if (command.startsWith('docker ps ')) return dockerWorld.runs === null ? ran('', 'timeout', 1) : ran(dockerWorld.runs ? '0a1b2c3d4e5f\n' : '');
    // Where the computer in use has none, one other has it.
    if (command.startsWith('command -v docker')) {
      const says = SAYS[req.target?.container.id === fixtureWorld.computers.find((c) => c.name === 'cedar')?.id ? 'up' : docker];
      const all = (mark: string, list: readonly string[]) => list.map((x) => `${mark} ${x}\n`).join('');
      return ran(`${says}${all('C', dockerWorld.containers)}${all('V', dockerWorld.volumes)}F ${dockerWorld.free}\n${all('L', [...LISTENING, ...dockerWorld.listening])}`);
    }
    const name = /^r='?([^'\n]+)/.exec(command)?.[1] ?? '';
    const known = IMAGES[name];
    if (known) return HERE.has(name) ? ran(`HERE\n${JSON.stringify(known)}\n`) : ran(`HUB\n${JSON.stringify({ 'linux/amd64': { config: known } })}\n`);
    if (name.includes('/')) return ran('HUB\n', 'ERROR: pull access denied, repository does not exist or may require authorization\n', 1);
    return ran('HUB\n', `ERROR: docker.io/library/${name}: not found\n`, 1);
  }, { when: (req) => /^(?:command -v docker|docker ps |r=)/.test(String((req.body as { command?: unknown } | null)?.command ?? '')) }),
];
