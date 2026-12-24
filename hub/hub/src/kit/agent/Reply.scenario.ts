// Behaviour contract of a reply's parts (web and terminal): prose keeps what the model wrote readable and
// never shows a hidden key or a script link; long code folds behind a button that opens it; the footer copies the reply.
import { scenarios } from '../scenario-types';
import { FoldedCode, MessageCopy, Prose, ReplyBox, ReplyFooter } from './Reply';
import strings from './Conversation.strings.en.json';

const TEXT = '## Ports\n\nThe **web** one listens on `3000`. See [the list](https://example.com/services).\n\n- first\n- second';
const LONG = Array.from({ length: 30 }, (_, i) => `line ${i + 1}`).join('\n');
const CODE = 'Run this:\n\n```sh\nnpm test\n```';

const prose = scenarios('Prose', Prose, {
  ignored: {
    presentation: 'look only: how a browser lays the prose out in a conversation column (the reading measure, the heading sizes, the person\'s plate, number columns at the end edge); the terminal draws one layout for every presentation and the words are the same',
  },
  unsupported: {},
  cases: [
    {
      name: 'headings, emphasis, lists and a link read as text',
      props: { text: TEXT },
      steps: [],
      expect: { nodes: [{ target: { text: 'Ports' } }, { target: { text: /listens on/ } }, { target: { text: /the list/ } }, { target: { text: /second/ } }] },
    },
    {
      name: 'web: the link is a link',
      only: { platform: 'web', why: 'a terminal link is an OSC 8 span inside the line (the terminal opens it), not a node of its own' },
      props: { text: TEXT },
      steps: [],
      expect: { nodes: [{ target: { role: 'link', name: /the list/ } }] },
    },
    {
      name: 'terminal: the link names its site after the words',
      only: { platform: 'term', why: 'where a terminal hides OSC 8 the site still shows; the web shows it on hover' },
      props: { text: TEXT },
      steps: [],
      expect: { nodes: [{ target: { text: /the list \(example\.com\)/ } }] },
    },
    {
      name: 'a key in the text is hidden and a script link is not a link',
      props: { text: 'Use sk-ant-api03-' + 'SECRET'.repeat(4) + ' and [click](javascript:alert(1)).' },
      steps: [],
      expect: { neverShown: ['SECRETSECRETSECRETSECRET', 'javascript:'] },
    },
    {
      name: 'a finished reply: its code offers Copy',
      props: { text: CODE },
      steps: [],
      expect: { nodes: [{ target: { text: /npm/ } }, { target: { role: 'button', name: /copy/i } }] },
    },
    {
      name: 'unfinished: a reply still being written offers no Copy of its code',
      props: { text: CODE, unfinished: true },
      steps: [],
      expect: { nodes: [{ target: { text: /npm/ } }, { target: { role: 'button', name: /copy/i }, absent: true }] },
    },
  ],
});

const folded = scenarios('FoldedCode', FoldedCode, {
  ignored: {},
  unsupported: {},
  cases: [
    {
      name: 'a long block folds; the button opens it all',
      props: { text: LONG, lang: 'txt' },
      steps: [{ expect: { neverShown: ['line 30'] } }, { press: { role: 'button', name: /more lines/ } }],
      expect: { nodes: [{ target: { text: /line 30/ } }, { target: { role: 'button', name: new RegExp(strings['agent.showLess']) } }] },
    },
    {
      name: 'whole: never folded',
      props: { text: LONG, lang: 'txt', whole: true },
      steps: [],
      expect: { nodes: [{ target: { text: /line 30/ } }, { target: { role: 'button', name: /more lines/ }, absent: true }] },
    },
    {
      name: 'lang names the block, and Copy is offered',
      props: { text: 'npm test', lang: 'sh' },
      steps: [],
      expect: { nodes: [{ target: { text: /Shell/ } }, { target: { role: 'button', name: /copy/i } }] },
    },
    {
      name: 'noCopy: no Copy (a reply still being written)',
      props: { text: 'npm test', lang: 'sh', noCopy: true },
      steps: [],
      expect: { nodes: [{ target: { text: /npm/ } }, { target: { role: 'button', name: /copy/i }, absent: true }] },
    },
  ],
});

const box = scenarios('ReplyBox', ReplyBox, {
  ignored: {}, unsupported: {},
  cases: [{ name: 'holds the reply', props: { children: 'Done.' }, steps: [], expect: { nodes: [{ target: { text: 'Done.' } }] } }],
});

const footer = scenarios('ReplyFooter', ReplyFooter, {
  ignored: {},
  unsupported: {},
  cases: [{
    name: 'offers Copy',
    props: { text: 'Done.', cost: 0.01, at: Date.UTC(2026, 10, 11, 9, 30) },
    steps: [],
    expect: { nodes: [{ target: { role: 'button', name: new RegExp(strings['agent.copy']) } }] },
  }, {
    // (the time in the Hub's language: digits either side of a colon, whatever the clock style)
    name: 'writes the time it was answered',
    props: { text: 'Done.', cost: null, at: Date.UTC(2026, 10, 11, 9, 30) },
    steps: [],
    expect: { nodes: [{ target: { text: /\d:\d\d/ } }] },
  }, {
    // Below a hundredth of a cent: Usage's money() writes "<$0.0001", where the old footer wrote "$0.0000".
    name: 'writes a cost as Usage writes it',
    props: { text: 'Done.', cost: 0.00001, at: null },
    steps: [],
    expect: { nodes: [{ target: { text: '<$0.0001' } }] },
  }],
});

const messageCopy = scenarios('MessageCopy', MessageCopy, {
  ignored: { at: 'look only: where a browser puts the icon (under the message, beside the bubble, in the sender line); the terminal always draws it in the sender line' },
  unsupported: {},
  cases: [{
    name: 'offers Copy on a message',
    props: { text: 'List the files', at: 'line' },
    steps: [],
    expect: { nodes: [{ target: { role: 'button', name: new RegExp(strings['agent.copy']) } }] },
  }],
});

export default [prose, folded, box, footer, messageCopy];
