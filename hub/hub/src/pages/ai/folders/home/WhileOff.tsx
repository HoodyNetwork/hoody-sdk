// Repository, Memory and Automations of a folder whose computer does not run: the same line with Start as in the place of its chats
// (ComputerNotice), in place of a failed read. The word is the computer's own refusal of the repository read (stoppedHere.ts); after a
// start that read answers and the tab comes back by itself.
import { computerHandle } from '@core';
import type { ReactNode } from 'react';
import { ComputerNotice } from '../../parts/ComputerBand';
import { useStoppedHere } from '../../parts/stoppedHere';
import { useRepoStatus, type FolderAt } from '../data';
import type { AccountComputer } from '../folder';
import s from './home.module.css';

export function WhileOff({ at, computer, children }: { at: FolderAt; computer: AccountComputer; children: ReactNode }) {
  const status = useRepoStatus(at);
  const off = useStoppedHere(at.target.container.id, computer.name, computerHandle(computer), { error: status.error, reading: status.isPending, refetch: () => void status.refetch() });
  return off ? <div className={s.alone}><ComputerNotice state={off} /></div> : <>{children}</>;
}
