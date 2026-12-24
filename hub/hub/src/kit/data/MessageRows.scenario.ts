// A message row's parts on both surfaces: the words a person reads in the list, and "Mark all read".
import { scenarios } from '../scenario-types';
import { MarkAllRead, MessageLead, MessageLine, MessageRowBody, MessageTitle, MessageWhen } from './MessageRows';

const lead = scenarios('MessageLead', MessageLead, {
  ignored: {
    unread: "drawn by the row instead: the table's mark column (messageRowMark) or MessageRowBody draws the dot, and the title is bold",
    unreadLabel: 'the words for the web dot; this part draws no dot in the terminal',
  },
  unsupported: {},
  cases: [
    {
      name: 'unread: the dot has its words for a screen reader',
      props: { unread: true, unreadLabel: 'New message' },
      only: { platform: 'web', why: 'the terminal draws nothing here (the next case)' },
      steps: [],
      expect: { nodes: [{ target: { text: 'New message' } }] },
    },
    {
      name: 'the terminal draws nothing: the row itself has the dot',
      props: { unread: true, unreadLabel: 'New message' },
      only: { platform: 'term', why: 'the web draws the dot here (the case before)' },
      steps: [],
      expect: { neverShown: ['New message'] },
    },
  ],
});

const title = scenarios('MessageTitle', MessageTitle, {
  ignored: {
    marks: 'drawn at the start of the second line instead (MessageLine): a terminal title is one line',
    oneLine: 'a terminal title in words is always one line',
    unread: 'read: look only: bold while unread, quiet once read; the words are the same',
    open: "read: look only: the open row's title is drawn in ink",
  },
  unsupported: {},
  cases: [
    {
      name: 'the title is said, unread and read',
      props: { unread: true, children: 'Your server is ready' },
      steps: [{ expect: { nodes: [{ target: { text: 'Your server is ready' } }] } }, { rerender: { unread: false } }],
      expect: { nodes: [{ target: { text: 'Your server is ready' } }] },
    },
  ],
});

const line = scenarios('MessageLine', MessageLine, {
  ignored: {
    whole: 'a terminal line takes the lines it needs: it is always whole',
    endsIn: 'the direction of a cut text; a terminal line is not cut',
  },
  unsupported: {},
  cases: [
    {
      name: 'the quiet words are said',
      props: { children: 'From Ada, about the invoice' },
      steps: [],
      expect: { nodes: [{ target: { text: 'From Ada, about the invoice' } }] },
    },
  ],
});

const when = scenarios('MessageWhen', MessageWhen, {
  ignored: { title: 'the exact time under the pointer; the opened entry says it in the terminal' },
  unsupported: {},
  cases: [
    {
      name: 'the time is said as the page gives it',
      props: { children: '10:42' },
      steps: [],
      expect: { nodes: [{ target: { text: '10:42' } }] },
    },
  ],
});

const body = scenarios('MessageRowBody', MessageRowBody, {
  ignored: {
    unreadLabel: 'the words for the web dot; the terminal row draws a dot without a name and the title in bold',
    whenTitle: 'the exact time under the pointer; the opened entry says it in the terminal',
    open: "read: look only: the open row's title is drawn in ink",
  },
  unsupported: {},
  cases: [
    {
      name: 'title, second line and time are all said',
      props: { title: 'Backup finished', line: 'atlas, 3 files', when: '10:42' },
      steps: [],
      expect: { nodes: [{ target: { text: 'Backup finished' } }, { target: { text: 'atlas, 3 files' } }, { target: { text: '10:42' } }] },
    },
    {
      name: 'an unread row has the dot, a read one does not',
      props: { unread: true, title: 'Backup finished' },
      only: { platform: 'term', why: "the web's dot is a drawn mark with words for a screen reader (MessageLead's first case)" },
      steps: [{ expect: { nodes: [{ target: { text: '•' } }] } }, { rerender: { unread: false } }],
      expect: { nodes: [{ target: { text: '•' }, absent: true }, { target: { text: 'Backup finished' } }] },
    },
  ],
});

const markAll = scenarios('MarkAllRead', MarkAllRead, {
  unsupported: {},
  cases: [
    {
      name: 'says how many, and a press marks them; with none left there is no button',
      props: (s) => ({ count: 25, onPress: s.fn('onPress') }),
      steps: [{ press: { role: 'button', name: 'Mark all read (25)' } }, { rerender: { count: 0 } }],
      expect: { calls: { onPress: 1 }, nodes: [{ target: { role: 'button' }, absent: true }] },
    },
    {
      name: 'a press that reaches further says so in its own words',
      props: (s) => ({ count: 3, label: 'Mark the whole Inbox read', onPress: s.fn('onPress') }),
      steps: [{ press: { role: 'button', name: 'Mark the whole Inbox read (3)' } }],
      expect: { calls: { onPress: 1 } },
    },
    {
      name: 'disabled: a press does nothing and the reason is said',
      props: (s) => ({ count: 3, isDisabled: true, disabledReason: 'Still reading the list.', onPress: s.fn('onPress') }),
      steps: [{ press: { role: 'button', name: 'Mark all read (3)' }, force: true }],
      expect: { calls: { onPress: 0 }, nodes: [{ target: { role: 'button', name: 'Mark all read (3)' }, states: { disabled: true }, description: 'Still reading the list.' }] },
    },
    {
      name: 'busy: a second press does nothing',
      props: (s) => ({ count: 3, busy: true, onPress: s.fn('onPress') }),
      steps: [{ press: { role: 'button', name: /Mark all read \(3\)/ }, force: true }],
      expect: { calls: { onPress: 0 } },
    },
  ],
});

export default [lead, title, line, when, body, markAll];
