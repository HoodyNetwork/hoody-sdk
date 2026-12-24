// The computer an approval card acts on, named in its heading ("Allow this action on atlas?"). The host gives the name when
// the card's conversation runs on one computer it names (the AI page's open chat, whatever computer the top bar shows); no
// provider (the Board, the dock, a Bot) or '' keeps the plain "Allow this action?". One context for both builds: the web and
// the terminal card read it, and the kit barrel exports it from './agent/GateCard'.
import { createContext } from 'react';

/** The name of the computer the card's decision goes to; '' names none. */
export const GateComputer = createContext<string>('');
