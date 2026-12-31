// What an unfolded row reads besides the page's own reads: the last lines a program wrote.
import { coreSource, defineRoute, stringOrEmpty as str, subjectOf, targetOf, type Subject } from '@core';
import { scrubSecrets } from '@kit';
import type { Computer } from '../../../types';

export const programLogRoute = defineRoute({ method: 'GET', path: '/api/v1/daemon/programs/:id/logs', scope: 'kit', kit: 'daemon', index: 1, query: ['type', 'lines', 'port'] });
type LogIn = Subject & { program: string; type: 'stdout' | 'stderr'; port?: number };

const LINES = 8;
const source = coreSource('computers', {
  reads: {
    programLog: {
      route: programLogRoute,
      input: (p: LogIn) => (p.id && p.project && p.server ? { target: targetOf(p), params: { id: p.program }, query: { type: p.type, lines: LINES, ...(p.port ? { port: p.port } : {}) } } : {}),
      select: (raw) => scrubSecrets(str((raw as { logs?: unknown } | null)?.logs)).split('\n').map((l) => l.trimEnd()).filter(Boolean).slice(-LINES),
    },
  },
});

/** The last lines of a program: of its errors, or of its normal output. */
export function useLastLines(c: Computer, program: string, errors: boolean, on: boolean, port?: number) {
  const s = subjectOf(c);
  return source.useQuery<string[], LogIn>('programLog', { ...s, program, type: errors ? 'stderr' : 'stdout', ...(port ? { port } : {}) }, { enabled: on && !!s.id && !!s.project && !!s.server });
}
