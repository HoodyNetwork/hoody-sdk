// Pause and Stop everything under what works now: the same control as in the menu of AI & Bots (pages/ai/menu/Foot.tsx). That file is a
// contribution: a load without that page shows no control, and nothing here waits for it.
import type { ReactNode } from 'react';
import { lazyPanel } from '@kit/lazyPanel';
import s from './now.module.css';

interface Props { onStop: () => void }

const load = Object.values(import.meta.glob<{ AgentsControl: (p: Props) => ReactNode }>('../../../pages/ai/menu/Foot.tsx'))[0];
// The window is whole without it: left out when its file does not arrive, and asked for again as the window opens.
const Control = load && lazyPanel(load, 'AgentsControl', { failed: 'nothing' });

export function NowControl({ onStop }: Props) {
  return Control ? <div className={s.control}><Control onStop={onStop} /></div> : null;
}
