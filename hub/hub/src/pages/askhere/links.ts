// "Ask an agent about this": one message box a page puts on the thing it shows (a computer, a VM, a program, a browser, a script). This
// folder is no page (it has no page.ts); like a page's, its links.ts is the only file others import.
export { AskBot, type AskBotProps, type AskedBot } from './AskBot';
export { AskHere, type AskHereProps, type AskedThing } from './AskHere';
export { AskOnCurrent } from './AskOnCurrent';
