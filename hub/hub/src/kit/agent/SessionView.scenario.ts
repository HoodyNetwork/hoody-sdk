// Behaviour contract of the transcript (web and terminal), on the scripted source: what was said and
// answered is shown; a waiting approval decides only through the button pressed; nothing is decided by itself.
import { createElement as h } from 'react';
import { scenarios } from '../scenario-types';
import { SessionView, type SessionViewProps } from './SessionView';
import { DEMO_SCRIPT, scriptedSource } from './scriptedSource.fixture';
import { GATE_ARM } from './gateArm';
import strings from './Conversation.strings.en.json';
import sv from './SessionView.strings.en.json';
import slim from './slim/slim.strings.en.json';

type S = { fn(n: string): (...a: unknown[]) => void };
/** The demo chat played to its end, with the source's decide reported to the spy `decide` (the choice only). */
function demo(s: S, script = DEMO_SCRIPT): SessionViewProps {
  const src = scriptedSource(script);
  src.drain();
  const decide = src.decide.bind(src);
  src.decide = (ref, d) => { s.fn('decide')(d.choice); return decide(ref, d); };
  return { source: src, size: 'l', typing: true };
}
const mount = (C: (p: SessionViewProps) => ReturnType<typeof SessionView>, p: SessionViewProps) => { GATE_ARM.ms = 0; return h(C, p); };

export default scenarios('SessionView', SessionView, {
  ignored: {},
  unsupported: {},
  cases: [
    {
      // (the web counts the steps, the terminal has the words the agent gave them)
      name: 'the message, the steps and the answer are shown',
      props: (s) => demo(s, DEMO_SCRIPT.filter((x) => x.k !== 'gate')),
      mount,
      steps: [],
      expect: { nodes: [{ target: { text: /restart the web one/ } }, { target: { role: 'button', name: /Looked at 3 files|3 steps/ } }, { target: { text: /What runs on atlas/ } }, { target: { role: 'button', name: strings['agent.deny'] }, absent: true }] },
    },
    {
      name: 'web: a waiting approval is shown with the answer above it, its wider choice behind More choices',
      only: { platform: 'web', why: 'the terminal shows the wider choice and what it covers at once (the case below)' },
      props: (s) => demo(s),
      mount,
      steps: [
        {
          expect: {
            nodes: [
              { target: { text: /What runs on atlas/ } },
              { target: { role: 'button', name: strings['agent.allowOnce'] } },
              { target: { role: 'button', name: strings['agent.deny'] } },
              { target: { role: 'button', name: strings['agent.allowSession'] }, absent: true },
            ],
          },
        },
        { press: { role: 'button', name: slim['gate.more'] } },
      ],
      expect: {
        calls: { decide: 0 },
        nodes: [
          { target: { text: /Allow for this session: every later command/ } },
          { target: { role: 'button', name: strings['agent.allowSession'] } },
        ],
      },
    },
    {
      // (the card says what its wider choice covers, so in a terminal of 24 rows the message above the answer is scrolled away)
      name: 'terminal: a waiting approval is shown with the answer above it',
      only: { platform: 'term', why: 'the web keeps the wider choice behind More choices (the case above)' },
      props: (s) => demo(s),
      mount,
      steps: [],
      expect: {
        nodes: [
          { target: { text: /What runs on atlas/ } },
          { target: { text: /Allow for this session: every later command/ } },
          { target: { role: 'button', name: strings['agent.allowOnce'] } },
          { target: { role: 'button', name: strings['agent.allowSession'] } },
          { target: { role: 'button', name: strings['agent.deny'] } },
        ],
      },
    },
    {
      name: 'Deny on the card decides deny',
      covers: ['source'],
      props: (s) => demo(s),
      mount,
      steps: [{ press: { role: 'button', name: strings['agent.deny'] } }],
      expect: { calls: { decide: [['deny']] } },
    },
    {
      name: 'Allow once on the card decides once',
      props: (s) => demo(s),
      mount,
      steps: [{ press: { role: 'button', name: strings['agent.allowOnce'] } }],
      expect: { calls: { decide: [['once']] } },
    },
    {
      name: 'nothing pressed: nothing decided',
      props: (s) => demo(s),
      mount,
      steps: [],
      expect: { calls: { decide: 0 } },
    },
    {
      name: 'Edit under a message the agent did not take gives its text back to the host',
      covers: ['onTakeBack'],
      props: (s) => {
        const src = scriptedSource([{ k: 'unsent', text: 'Restart the web service' }]);
        src.drain();
        return { source: src, size: 'l', typing: true, onTakeBack: s.fn('onTakeBack') };
      },
      mount,
      steps: [{ press: { role: 'button', name: sv['sv.edit'] } }],
      expect: { calls: { onTakeBack: [['Restart the web service']] } },
    },
    {
      name: 'Show edits on an answer that changed files asks the host',
      covers: ['onReview'],
      props: (s) => {
        const src = scriptedSource([{ k: 'user', text: 'Fix the page' }, { k: 'reply', text: 'Done.', files: 2 }]);
        src.drain();
        return { source: src, size: 'l', typing: true, onReview: s.fn('onReview') };
      },
      mount,
      steps: [{ press: { role: 'button', name: /Show edits/ } }],
      expect: { calls: { onReview: 1 } },
    },
    {
      name: 'Switch model on the credit card asks the host',
      covers: ['onSwitchModel'],
      props: (s) => {
        const src = scriptedSource([{ k: 'line', text: 'This model needs credit.', tone: 'bad' }]);
        src.drain();
        // (the line as the credit card: its links added here, one copy per snapshot the source publishes)
        const base = src.snapshot.bind(src);
        let seen: ReturnType<typeof base> | null = null, shown = base();
        src.snapshot = () => {
          const now = base();
          if (now !== seen) { seen = now; shown = { ...now, blocks: now.blocks.map((b) => b.k === 'line' ? { ...b, credit: { switchHref: '/ai/models', upgradeHref: '/billing' } } : b) }; }
          return shown;
        };
        return { source: src, size: 'l', typing: true, onSwitchModel: s.fn('onSwitchModel') };
      },
      mount,
      steps: [{ press: { role: 'button', name: sv['sv.switchModel'] } }],
      expect: { calls: { onSwitchModel: 1 } },
    },
  ],
});
