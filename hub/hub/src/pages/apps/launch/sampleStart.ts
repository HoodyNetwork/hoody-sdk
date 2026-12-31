// The sample Hub only (never in a real build): an app that takes long to show its window, so its page can be looked at.
// display-8511 of any sample computer waits for ever; display-8512 gets its window after ten seconds.
import { arriving } from '../parts/arrival';
import { ops } from '../parts/ops';
import { fromHandle } from '../parts/recent';
import type { HoldComputer } from './match.pure';
import type { Placement } from './placement';

export function sampleStart(computer: HoldComputer, at: Placement): void {
  if (at.kind !== 'display' || (at.session !== 8511 && at.session !== 8512)) return;
  const n = at.session;
  const key = `sample-start-${computer.id}-${n}`;
  if (ops.get().runs.has(key)) return;
  const tag = '1'.repeat(16);
  const row = fromHandle({ v: 1, terminal_id: n, incarnation: 'c'.repeat(32), command_id: 7, display: n, launch_tag: tag, opens_in: 'window', computer: { project: computer.project_id, computer_id: computer.id } } as Parameters<typeof fromHandle>[0], { name: 'Firefox', catalogId: 'firefox', app: 'firefox' }, Date.now());
  if (!row) return;
  ops.addLaunch({ key, name: 'Firefox', catalogId: 'firefox', app: 'firefox', opensIn: 'screen', state: 'running', code: '', terminal: n, handle: tag, source: '', command: '', settings: [], urls: { terminal: `https://terminal-${n}.example.invalid/` }, startedAt: Date.now(), computer: computer.id });
  ops.bind(key, row);
  arriving(key, Date.now() - (n === 8511 ? 28_000 : 0));
  if (n === 8512) setTimeout(() => ops.patch(key, { state: 'ready' }), 10_000);
}
