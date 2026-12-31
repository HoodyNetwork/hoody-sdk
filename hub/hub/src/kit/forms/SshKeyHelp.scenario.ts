// Behaviour contract of SshKeyHelp and SshKeyFinish, run on the web and in the terminal (src/term/scenario).
// Shared: the fold (closed by default, opened by its header), the system choice and the commands it
// shows. Not shared on purpose: "Make one here" (the web makes a key in the browser and downloads it to the person's
// machine; the terminal hands that off, since a key made there would be written where the Hub runs).
import { scenarios } from '../scenario-types';
import { SshKeyFinish, SshKeyHelp } from './SshKeyHelp';

const fold = { role: 'button', name: 'How do I get a key?' };
const terminalWay = { role: 'button', name: "I'd rather use the terminal" };
const radio = (name: string) => ({ role: 'radio', name });
const MAKE_HERE = 'the terminal never makes a key (it would be written where the Hub runs, not on the machine the person connects from): Make one here is a hand-off to the web Hub';

export default [
  scenarios('SshKeyHelp', SshKeyHelp, {
    ignored: { onKey: MAKE_HERE, value: MAKE_HERE, saveLabel: MAKE_HERE, finishesAfterSave: MAKE_HERE, sentKeys: MAKE_HERE },
    unsupported: {
      // The commands themselves (they name the computer's file and the host) are held by SshKeyHelp.term.test.tsx.
      host: 'names the key file and the connect line inside the commands: held by SshKeyHelp.term.test.tsx',
      computer: 'names the key file and the connect line inside the commands: held by SshKeyHelp.term.test.tsx',
    },
    cases: [
      {
        name: 'closed by default: one fold header, no commands',
        props: { computer: 'web1', os: 'linux' },
        steps: [],
        expect: { nodes: [{ target: fold, states: { expanded: false } }, { target: radio('Linux'), absent: true }] },
      },
      {
        name: 'defaultExpanded opens it on the given system',
        only: { platform: 'term', why: 'the terminal shows its steps at once: they are the only way there. The web keeps them behind a button of their own (the case below)' },
        props: { computer: 'web1', os: 'windows', defaultExpanded: true },
        steps: [],
        expect: { nodes: [{ target: fold, states: { expanded: true } }, { target: radio('Windows'), states: { checked: true } }, { target: { role: 'region', name: 'Make the key' } }] },
      },
      {
        name: 'defaultExpanded opens it with one way at a time: the terminal steps take the place of Make one here, on the given system',
        only: { platform: 'web', why: 'on the web making a key in the browser is the way that is open: the terminal steps wait behind their own button' },
        props: { computer: 'web1', os: 'windows', defaultExpanded: true },
        steps: [{ expect: { nodes: [{ target: fold, states: { expanded: true } }, { target: radio('Windows'), absent: true }] } }, { click: terminalWay }],
        expect: { nodes: [{ target: terminalWay, absent: true }, { target: { role: 'region', name: 'Or use a terminal' } }, { target: radio('Windows'), states: { checked: true } }] },
      },
    ],
  }),
  scenarios('SshKeyFinish', SshKeyFinish, {
    ignored: {},
    unsupported: {},
    cases: [
      {
        name: 'the given system is chosen; its move step names the file',
        props: { file: 'hoody-web1-ab12', host: 'web1.example.test', os: 'mac' },
        steps: [],
        expect: { nodes: [{ target: radio('macOS'), states: { checked: true } }, { target: { text: 'IdentitiesOnly=yes web1.example.test' } }] },
      },
      {
        name: 'choosing Windows shows the PowerShell move',
        props: { file: 'hoody-web1-ab12', os: 'linux' },
        steps: [{ click: radio('Windows') }],
        expect: { nodes: [{ target: radio('Windows'), states: { checked: true } }, { target: { text: 'Move-Item' } }] },
      },
      {
        name: 'savedOn says which computer uses the key now',
        props: { file: 'hoody-web1-ab12', os: 'linux', savedOn: 'web1' },
        steps: [],
        expect: { nodes: [{ target: { text: 'web1 now uses the key you made here.' } }, { target: radio('Linux'), states: { checked: true } }] },
      },
    ],
  }),
];
