// In the head of a terminal: which shell runs in it and which folder it is in. Another shell asks first (ShellDialog); another folder
// leaves this terminal as it is and opens a new one there.
import { ToolbarScope, useStrings } from '@kit';
import { FolderPick, PlainPick } from '@kit/pick';
import { BOARD_SHELLS } from '@core';
import { useMemo } from 'react';
import { STANDARD_HOME, useTargetFolderReads } from '../../files/links';
import type { BoardComputer } from '../computers';
import { boardTarget, type TermSession } from '../termSessions';
import s from './terminalPick.module.css';
import strings from './terminalPick.strings.en.json';

export interface ShellFieldsProps {
  computer: BoardComputer;
  session: TermSession;
  /** Asks, then changes the shell; null: this terminal has none to change. */
  onShell: ((shell: string) => void) | null;
  /** Opens a new terminal in a folder; null: none can be made now. */
  onFolder: ((folder: string) => void) | null;
  /** A phone's head. */
  narrow: boolean;
}

export function ShellFields({ computer, session, onShell, onFolder, narrow }: ShellFieldsProps) {
  const t = useStrings(strings);
  // The list of computers is read again and again: the same computer stays the same target.
  const target = useMemo(() => boardTarget(computer), [computer.id, computer.project_id, computer.server_name]); // eslint-disable-line react-hooks/exhaustive-deps
  const reads = useTargetFolderReads(target);
  const { shell, cwd, ssh, offered } = session;
  // Over ssh the shell and the folder are the other machine's, and a program's own terminal has none to choose.
  if (ssh || !offered) return null;
  const shells = shell && !BOARD_SHELLS.includes(shell) ? [shell, ...BOARD_SHELLS] : BOARD_SHELLS;
  return (
    <div className={narrow ? `${s.fields} ${s.close}` : s.fields}>
      {shell ? (
        <div className={s.whole}>
          <ToolbarScope size="32">
            <PlainPick<string>
              label={t('shell')} size="toolbar" value={shell} isDisabled={!onShell} options={shells.map((x) => ({ value: x, label: x }))}
              onChange={(v) => { if (v !== shell) onShell?.(v); }}
            />
          </ToolbarScope>
        </div>
      ) : null}
      {cwd ? (
        <div className={s.folder}>
          <ToolbarScope size="32">
            <FolderPick
              absolute act={t('new')} shown={cwd === STANDARD_HOME ? '~' : undefined} label={t('elsewhere')} size="toolbar" value={cwd} reads={reads} computer={computer.id} computerName={computer.name} isDisabled={!onFolder}
              onChange={(path) => onFolder?.(path)}
            />
          </ToolbarScope>
        </div>
      ) : null}
    </div>
  );
}
