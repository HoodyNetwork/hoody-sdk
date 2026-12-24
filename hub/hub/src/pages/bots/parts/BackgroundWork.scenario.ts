// Behaviour contract of the Bot's tasks at work in the background (web and terminal): both say the same words, from the
// open tasks once read (waiting and working only, each once), else from the Bot's own count; nothing at work draws no words.
// The web line is also a button that opens the panel of open tasks (its links, its stale and unread notes), proved by
// background.work.test.tsx and background.work.spec.ts; the terminal draws the words only, with nothing to press, so it
// reads none of the panel's props (BackgroundWork.term.tsx).
import { scenarios } from '../../../kit/scenario-types';
import type { Delegate } from '../data';
import strings from '../strings.en.json';
import { BackgroundWork } from './BackgroundWork';

const count = (s: string, n: number) => s.replace('{{count}}', String(n));
// "1 task needs approval · 1 working" and "2 active tasks", from the words the line says.
const BOTH = strings['bg.both_one'].replace('{{waiting}}', count(strings['bg.approval_one'], 1)).replace('{{count}}', '1');
const ACTIVE = count(strings['bg.active_other'], 2);
const PANEL = 'the terminal draws the words only: no panel, no link, no note (BackgroundWork.term.tsx)';
const at = '2026-10-08T10:00:00Z';
const task = (sessionId: string, title: string, state: Delegate['state'], asks: Delegate['asks'] = []): Delegate => ({
  sessionId, title, state, computerId: 'c-atlas', model: 'hoody-ai/hoody-free', waitingOn: asks[0]?.summary ?? null, startedAt: at, asks,
});
const WAITING = task('s-wait', 'Deploy the staging site', 'waiting', [{ id: 'g1', kind: 'approval', summary: 'bash: ./deploy.sh staging' }]);
const WORKING = task('s-work', 'Fix the failing checkout tests', 'working');
const IDLE = task('s-idle', 'Plan the backup job', 'idle');
const links = { taskHref: (sid: string) => `#/bots?wsel=${sid}`, aiHref: () => '', tasksHref: '#/bots?tab=work' };

export default scenarios('BackgroundWork', BackgroundWork, {
  ignored: { stale: PANEL, readAt: PANEL, unreadFailed: PANEL, taskHref: PANEL, onOpenTask: PANEL, aiHref: PANEL, tasksHref: PANEL },
  cases: [
    {
      name: 'a task waiting on an approval and one working say both; the idle one is not counted',
      steps: [],
      props: { tasks: [WAITING, WORKING, IDLE], busyCount: 0, ...links },
      expect: { nodes: [{ target: { text: BOTH } }] },
    },
    {
      name: 'while the list is unread the Bot\'s own count says how many are active',
      steps: [],
      props: { tasks: undefined, busyCount: 2, ...links },
      expect: { nodes: [{ target: { text: ACTIVE } }] },
    },
    {
      name: 'nothing at work draws no words',
      steps: [],
      props: { tasks: [IDLE], busyCount: 0, ...links },
      expect: { nodes: [{ target: { text: /task/ }, absent: true }] },
    },
  ],
});
