// Fixture data only: the Bot Support of the sample, beside its chat (pages/bots/fixtures.ts). The last deploy of my-app ran out of
// memory, and it asks what the chat leaves open: the limit, the restart, the answer to Sam. Nothing here is real, nothing is sent.
import { Chief, type Growing } from '../chief/fixtures';
import type { Tale, Work } from '../story/fixtures';
import { terminal, text } from '../things/fixtures';

const LIMITS = { a: '2 GB', b: '1.5 GB' } as const;
const settings = (limit: string): string => `# my-app: build settings\n\n- memory: 1 GB\n+ memory: ${limit}\n\nBuild passed in 48 seconds. my-app was not restarted.`;
const raised = (limit: string): Work => ({ ms: 3000, done: `The build has ${limit} of memory now.`, body: 'It passed in 48 seconds. Nothing was restarted.', file: 'build-settings.txt', text: settings(limit), name: 'Build settings' });
const plain = (done: string, body: string): Work => ({ ms: 3000, done, body, file: '', text: '' });

const ANSWER = ['Hi Sam,', '', 'The last deploy of my-app stopped because the build ran out of memory. The version from yesterday stayed online the whole time.', '', 'I am raising the limit. You can deploy again after that.'];
const SHORT = 'Hi Sam, the build ran out of memory. my-app stayed online. You can deploy again once the limit is raised.';

/** The report, a sheet of paper (794 x 1123). `isWhole`: with its last part. */
const report = (isWhole: boolean): string => `<!DOCTYPE html>
<html lang="en" data-sheet><head><meta charset="utf-8"><title>Deploy report</title><style>
*{box-sizing:border-box;margin:0}body{width:794px;height:1123px;overflow:hidden;background:#fff;color:#14231f;font-family:Arial,Helvetica,sans-serif;display:flex;flex-direction:column}
header{height:300px;padding:0 56px;background:#0d4f4a;color:#fff;display:flex;flex-direction:column;justify-content:center}h1{font-size:62px;line-height:1.05;letter-spacing:-2px}header p{margin-top:16px;font-size:27px}
section{margin:0 56px;padding:32px 0}section+section{border-top:3px solid #14231f}h2{font-size:36px;color:#0d4f4a}section p{margin-top:10px;font-size:26px;line-height:1.35}
.bars{display:flex;align-items:flex-end;gap:16px;height:230px;margin-top:22px;border-top:4px dashed #c2412d;position:relative}.bars i{flex:1;background:#7fb8b1}.bars i:last-of-type{background:#c2412d}.bars b{position:absolute;top:-36px;right:0;font-size:22px;color:#c2412d}
</style></head><body><header><h1>Why the deploy<br>failed</h1><p>my-app, build step</p></header>
<section><h2>Memory during the build</h2><div class="bars"><b>limit: 1 GB</b><i style="height:22%"></i><i style="height:31%"></i><i style="height:45%"></i><i style="height:58%"></i><i style="height:74%"></i><i style="height:89%"></i><i style="height:100%"></i></div></section>
<section><h2>What happened</h2><p>The build needed 1.4 GB and was stopped at 1 GB. The version before it stayed online.</p></section>
${isWhole ? '<section><h2>What helps</h2><p>A higher limit, and a message before memory runs out.</p></section>' : ''}</body></html>`;

const TALES: readonly Tale[] = [
  {
    id: 'memory', kind: 'question', topic: 'facts', title: 'Give the build 2 GB of memory?', body: 'It needed 1.4 GB and was stopped at 1 GB.',
    show: terminal('$ npm run build', 'memory  0.6 GB of 1 GB', 'memory  0.9 GB of 1 GB', 'memory  1.0 GB of 1 GB', 'Killed: out of memory'),
    choices: [['Yes, 2 GB'], ['Try 1.5 GB first'], ['Keep 1 GB']],
    starts: ({ id, text: words }) => (id === 'a' || id === 'b' ? raised(LIMITS[id]) : id === 'c' ? plain('The build stays at 1 GB.', 'I split it into two smaller steps, and it passed.') : plain('The build is set up with your words.', words)),
  },
  {
    id: 'restart', kind: 'question', topic: 'order', title: 'When may I restart my-app?', body: 'You asked me to check first. It takes about ten seconds.', choices: [['Now'], ['Tonight at 2:00'], ['Not yet']],
    starts: ({ id }) => (id === 'a' ? plain('my-app is restarted.', 'It was away for nine seconds.') : id === 'b' ? plain('The restart is set for 2:00 tonight.', 'You hear from me when it is done.') : null),
  },
  {
    id: 'sam', kind: 'question', topic: 'words', title: 'Send Sam this answer?', show: text(...ANSWER), choices: [['Send it'], ['Make it shorter']],
    starts: ({ id }) => (id === 'b' ? { ms: 3000, done: 'The answer is shorter now.', body: 'Three sentences.', file: 'answer-to-sam.txt', text: SHORT, name: 'Answer to Sam' } : id === 'a' ? plain('Sam has your answer.', 'It went out on Telegram.') : plain('The answer to Sam has your words.', 'It is not sent yet.')),
  },
  {
    id: 'warn', kind: 'idea', title: 'I could warn you before memory runs out.', body: 'One message when a build uses more than 80 percent.',
    starts: () => plain('The warning is switched on.', 'It looks at every build from now on.'),
  },
];

/** Its Feed has an end: each answer becomes a finished thing, and while no card waits the report is being written. */
export class Deploy extends Chief {
  override readonly before = [];
  override readonly growing: Growing = {
    title: 'Your deploy report', what: 'a report on the failed deploy', show: { kind: 'page', text: report(false) },
    work: { ms: 0, done: 'Your deploy report is ready.', body: 'What happened and what helps, on one page.', file: 'deploy-report.html', text: report(true), name: 'Deploy report' },
  };
  private turn = 0;

  override next(): Tale | null {
    return TALES[this.turn++] ?? null;
  }
  override called(): null {
    return null;
  }
  override retold(id: string): Tale | null {
    return TALES.find((x) => x.id === id) ?? null;
  }
}
