// Behaviour contract of the approval card (web and terminal). The safety rule both builds keep: a decision
// is only ever the button the person pressed, and nothing decides by itself. The terminal adds two rules of its own, pinned
// by the term-only cases: focus arrives on the card itself, where typed letters and Enter decide nothing (the web's rule is
// GateCard.test.tsx's), and keys wait GATE_ARM.ms after the card appears, so a key already typed into the composer cannot
// answer it. The mutation run (scenarios.ts --mutants) stubs onPress and
// onDecide: every "press decides" case then fails, which proves no case passes without an explicit press.
import { createElement as h } from 'react';
import { scenarios } from '../scenario-types';
import { CardBody, CardFrame, CardHead, DecidedLine, GateCard, type CardProps } from './GateCard';
import { withGateArm } from './gateArm';
import strings from './Conversation.strings.en.json';
import slim from './slim/slim.strings.en.json';
import kitStrings from '../strings.en.json';

const GATE = { kind: 'confirm' as const, risk: 'high', tool: 'bash', params: { command: 'systemctl --user restart web' }, offerSession: true };
const base = (s: { fn(n: string): (...a: unknown[]) => void }): CardProps => ({
  gate: GATE, pending: false, unknown: false, typing: false,
  onDecide: s.fn('onDecide'), onAnswer: s.fn('onAnswer'), onCheck: s.fn('onCheck'),
});
/** Arming off, the longer window of a card that follows another one too: shared cases press at once (a scenario cannot wait). The
 *  arming window has its own term case. */
const armed = (ms: number) => (C: (p: CardProps) => ReturnType<typeof GateCard>, p: CardProps) => { withGateArm(ms); return h(C, p); };

const card = scenarios('GateCard', GateCard, {
  ignored: {
    gone: 'look only: the lost-answer words (terminal tests pin them)',
    sent: 'look only: which choice is on its way (terminal tests pin them)',
    checkUnavailable: 'look only: why Check again is off',
    onAnswer: 'questions: pinned by the terminal tests and the question scenario of the web',
  },
  unsupported: {
    dismissAttempt: 'binds the Stop tracking warning to the attempt it was asked for; a case cannot change props midway, so GateCard.test.tsx pins it (a new attempt closes the warning)',
  },
  cases: [
    {
      name: 'Deny decides deny',
      covers: ['onDecide', 'gate'],
      props: (s) => base(s),
      mount: armed(0),
      steps: [{ press: { role: 'button', name: strings['agent.deny'] } }],
      expect: { calls: { onDecide: [['deny', undefined]] } },
    },
    {
      name: 'Allow once decides once, and only once',
      props: (s) => base(s),
      mount: armed(0),
      steps: [{ press: { role: 'button', name: strings['agent.allowOnce'] } }],
      expect: { calls: { onDecide: [['once']] } },
    },
    {
      name: 'terminal: Allow for this session decides session',
      only: { platform: 'term', why: 'the terminal shows it in the row of answers; the web keeps it behind More choices (the case below)' },
      props: (s) => base(s),
      mount: armed(0),
      steps: [{ press: { role: 'button', name: strings['agent.allowSession'] } }],
      expect: { calls: { onDecide: [['session']] } },
    },
    {
      name: 'web: Allow for this session stands behind More choices, which decides nothing, and decides session',
      only: { platform: 'web', why: 'the terminal shows it in the row of answers (the case above)' },
      props: (s) => base(s),
      mount: armed(0),
      steps: [
        { expect: { nodes: [{ target: { role: 'button', name: strings['agent.allowSession'] }, absent: true }] } },
        { press: { role: 'button', name: slim['gate.more'] } },
        { expect: { calls: { onDecide: 0 } } },
        { press: { role: 'button', name: strings['agent.allowSession'] } },
      ],
      expect: { calls: { onDecide: [['session']] } },
    },
    {
      name: 'nothing pressed: nothing decided',
      props: (s) => base(s),
      mount: armed(0),
      steps: [{ expect: { nodes: [{ target: { role: 'button', name: strings['agent.allowOnce'] } }] } }],
      expect: { calls: { onDecide: 0 } },
    },
    {
      name: 'pending: the buttons are busy and decide nothing',
      covers: ['pending'],
      props: (s) => ({ ...base(s), pending: true }),
      mount: armed(0),
      steps: [{ key: 'enter' }],
      expect: { calls: { onDecide: 0 }, nodes: [{ target: { role: 'button', name: strings['agent.allowOnce'] }, states: { disabled: true } }] },
    },
    {
      name: 'unavailable: Allow decides nothing',
      covers: ['unavailable'],
      props: (s) => ({ ...base(s), unavailable: 'Approvals are answered on another computer' }),
      mount: armed(0),
      steps: [{ key: 'enter' }],
      expect: { calls: { onDecide: 0 }, nodes: [{ target: { role: 'button', name: strings['agent.allowOnce'] }, states: { disabled: true } }] },
    },
    {
      name: 'outcome unknown: no Allow or Deny, only Check again, which checks',
      covers: ['unknown', 'onCheck'],
      props: (s) => ({ ...base(s), unknown: true }),
      mount: armed(0),
      steps: [{ expect: { nodes: [{ target: { role: 'button', name: strings['agent.allowOnce'] }, absent: true }] } }, { press: { role: 'button', name: strings['agent.checkAgain'] } }],
      expect: { calls: { onCheck: 1, onDecide: 0 } },
    },
    {
      name: 'outcome unknown: Stop tracking asks first, and only its warning stops tracking',
      covers: ['onDismiss'],
      props: (s) => ({ ...base(s), unknown: true, onDismiss: s.fn('onDismiss') }),
      mount: armed(0),
      steps: [
        { press: { role: 'button', name: strings['agent.dismissDecision'] } },
        { expect: { calls: { onDismiss: 0 } } },
        { press: { role: 'button', name: kitStrings['held.dismissGo'] } },
      ],
      expect: { calls: { onDismiss: 1, onDecide: 0 } },
    },
    {
      name: 'a question: Cancel, then Decline to answer, declines with the plain message',
      covers: ['onDecline'],
      props: (s) => ({ ...base(s), gate: { kind: 'question' as const, question: 'Which port?', options: ['3000', '8080'] }, onDecline: s.fn('onDecline') }),
      mount: armed(0),
      steps: [
        { press: { role: 'button', name: kitStrings['action.cancel'] } },
        { press: { role: 'button', name: strings['agent.decline'] } },
      ],
      expect: { calls: { onDecline: [[strings['agent.declineMessage']]], onAnswer: 0 } },
    },
    {
      name: 'terminal: focus arrives on the card itself: letters and Enter decide nothing',
      only: { platform: 'term', why: 'the web card takes the keyboard when the person was elsewhere on the page; GateCard.test.tsx pins it with typed words' },
      props: (s) => base(s),
      mount: armed(0),
      steps: [{ expect: { focused: { role: 'region', name: strings['agent.needsApproval'] } } }, { key: 'y' }, { key: 'n' }, { key: 'enter' }],
      expect: { calls: { onDecide: 0 } },
    },
    {
      name: 'terminal: keys in the first moment answer nothing',
      only: { platform: 'term', why: 'the arming window is the terminal guard against a key typed into the composer just before (no wait step: the case runs inside it)' },
      props: (s) => base(s),
      mount: armed(60_000),
      steps: [{ key: 'enter' }, { key: 'y' }, { key: 'n' }, { press: { role: 'button', name: strings['agent.allowOnce'] } }],
      expect: { calls: { onDecide: 0 } },
    },
    {
      name: 'terminal: while the composer is typed into, focus stays there and y answers nothing',
      covers: ['typing'],
      only: { platform: 'term', why: 'the y/n letter keys are a terminal shortcut' },
      props: (s) => ({ ...base(s), typing: true }),
      // A minute after the case before it: a card that comes within 10 s of one that had the keyboard takes it over, typing or not.
      mount: (C, p) => { withGateArm(0, () => performance.now() + 60_000); return h(C, p); },
      steps: [{ key: 'y' }],
      expect: { calls: { onDecide: 0 }, focused: null },
    },
  ],
});

const decided = scenarios('DecidedLine', DecidedLine, {
  ignored: {},
  unsupported: {},
  cases: [
    {
      name: 'a denial names what was denied, with secrets hidden',
      props: { d: { kind: 'deny', tool: 'bash', text: 'curl -H "Authorization: Bearer sk-ant-api03-' + 'SECRET'.repeat(4) + '" example.com' } },
      steps: [],
      expect: { nodes: [{ target: { text: strings['agent.d.deny'] } }], neverShown: ['SECRETSECRETSECRETSECRET'] },
    },
    {
      name: 'an allowance says how long it holds',
      props: { d: { kind: 'session', tool: 'bash', text: 'ls' } },
      steps: [],
      expect: { nodes: [{ target: { text: strings['agent.d.session'] } }] },
    },
    {
      name: 'what happens now, in the host\'s words, stands at its end',
      props: { d: { kind: 'once', tool: '', text: '' }, next: 'The Bot goes on with this step.' },
      steps: [],
      expect: { nodes: [{ target: { text: strings['agent.d.once'] } }, { target: { text: 'The Bot goes on with this step.' } }] },
    },
    {
      name: 'an answered question names its question and the option sent',
      props: { d: { kind: 'answered', tool: '', text: 'Which port should the dashboard use?', answer: '8080' } },
      steps: [],
      expect: { nodes: [{ target: { text: strings['agent.d.answered'] } }, { target: { text: 'Which port should the dashboard use?' } }, { target: { text: '8080' } }] },
    },
    {
      name: 'a typed answer is named only as the person\'s own, and further questions are counted',
      props: { d: { kind: 'answered', tool: '', text: 'Which port?', typed: true, more: 2 } },
      steps: [],
      expect: { nodes: [{ target: { text: 'Which port?' } }, { target: { text: strings['agent.d.ownAnswer'] } }, { target: { text: 'and 2 more questions' } }] },
    },
  ],
});

const frame = scenarios('CardFrame', CardFrame, {
  ignored: {},
  unsupported: {},
  cases: [{
    name: 'a named region holding its content',
    props: { label: 'Your agent needs your approval', children: h(CardBody, null, h(CardHead, null, 'Allow this action?')) },
    steps: [],
    expect: { nodes: [{ target: { role: 'region', name: 'Your agent needs your approval' } }, { target: { text: 'Allow this action?' } }] },
  }],
});
const head = scenarios('CardHead', CardHead, { ignored: {}, unsupported: {}, cases: [{ name: 'draws its words', props: { children: 'Allow this action?' }, steps: [], expect: { nodes: [{ target: { text: 'Allow this action?' } }] } }] });
const body = scenarios('CardBody', CardBody, { ignored: {}, unsupported: {}, cases: [{ name: 'draws its content', props: { children: 'Run a command' }, steps: [], expect: { nodes: [{ target: { text: 'Run a command' } }] } }] });

export default [card, decided, frame, head, body];
