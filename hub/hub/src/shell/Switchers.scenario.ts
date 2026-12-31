// Behaviour contract of the shell's account trigger (AccountMenu), run on the web and in the terminal
// (src/term/scenario). The web draws the menu inside the component (react-aria MenuTrigger); the
// terminal draws every shell menu in one overlay (src/term/shell/Menus.tsx) that the trigger opens through the menu
// store, so the shared case holds what both do: a button named Account menu that opens its menu.
import { scenarios } from '../kit/scenario-types';
import { AccountMenu, PhoneContext } from './Switchers';

const account = scenarios('AccountMenu', AccountMenu, {
  ignored: {
    compact: 'look only: the web trigger drops its chevron in a narrow top bar; the terminal trigger draws none',
    social: 'web only: the rows stand in for the two marks the web top bar has no room for (SocialLinks.tsx); the terminal bar never draws those marks',
    skills: 'web only: the row stands in for the Skills / SDK button a phone\'s top bar has no room for; the terminal bar draws no such button',
    context: 'web only: the switchers as rows, for a design whose top bar has none; no design draws in a terminal, whose bar always keeps them',
    onSearch: 'web only: a row for a design whose top bar has no search; the terminal bar always keeps its search',
    parts: 'web only: what a design\'s top bar leaves out; no design draws in a terminal',
    ask: 'web only: a row for a design whose top bar has no button to the AI; the terminal bar always keeps it',
  },
  unsupported: {
    onOpenShortcuts: "the terminal's Keyboard shortcuts row lives in the shell overlay (term/shell/Menus.tsx), not in the trigger; covered by src/term/app/shell.term.test.tsx 'account shortcuts'",
  },
  cases: [
    {
      name: 'the account button opens its menu',
      props: {},
      steps: [{ press: { role: 'button', name: 'Account menu' } }],
      expect: { nodes: [{ target: { role: 'button', name: 'Account menu' }, states: { expanded: true } }] },
    },
  ],
});

// The phone's chip. In a design whose bar has no switchers it is the sheet alone, which the account menu opens; the terminal has neither.
const phone = scenarios('PhoneContext', PhoneContext, {
  ignored: { inMenu: 'web only: a design whose top bar has no switchers; a terminal keeps both in its bar and draws no chip' },
  unsupported: {},
  cases: [
    { name: 'in a design without switchers there is no chip', props: { inMenu: true }, steps: [], expect: { nodes: [{ target: { role: 'button' }, absent: true }] } },
  ],
});

export default [account, phone];
