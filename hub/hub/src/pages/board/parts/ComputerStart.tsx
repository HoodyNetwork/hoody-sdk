// "cedar is stopped" with "Start cedar", in one line: on an empty Board, in "Start with a ready Board" and in Add a tile.
// A stopped computer starts by the kit's own Start (useRestartComputer), as on every page: it says how far it is and what went
// wrong. What that does not know (paused, a change whose answer was lost, a computer the shell's list does not hold) goes by
// the Board's own power (lifecycle.ts), as on its tiles.
import type { Ref } from 'react';
import { computerState } from '@core';
import { Band, Button, Outcome, useRestartComputer, useShellData } from '@kit';
import type { BoardComputer } from '../computers';
import { boardTarget } from '../termSessions';
import type { Power } from './lifecycle';
import { useT } from './text';
import { HeldCard, type HeldFromLink } from './Tile';

export interface ComputerStartProps {
  /** Not running. */
  computer: BoardComputer;
  power: Power | null;
  heldFrom: HeldFromLink | null;
  /** It runs: read the Board's computers again. */
  onReady: () => void;
  hostRef?: Ref<HTMLDivElement> | undefined;
}

export function ComputerStart({ computer, power, heldFrom, onReady, hostRef }: ComputerStartProps) {
  const t = useT();
  const says = useRestartComputer({ computer: { id: computer.id, name: computer.name }, target: boardTarget(computer), look: 'sm', onReady });
  const listed = useShellData().computers.find((c) => c.id === computer.id);
  const vars = { computer: computer.name };
  const paused = String(computer.status ?? '').toLowerCase() === 'paused';
  const state = computerState(computer.status);
  const line = () => {
    // A stopped computer is starting until the Board opens on it; the kit's last step calls every way back a restart.
    if (says.at === 'working') return <Band size="table" actions={says.button}>{says.before ?? (state === 'stopped' || state === 'starting' ? t('tile.startingTitle', vars) : says.title)}</Band>;
    if (power?.pending && power.heldOp) return <HeldCard power={power} name={computer.name} computer={computer.name} actions={null} t={t} heldFrom={heldFrom} />;
    if (power?.busy || state === 'starting') return <Band size="table">{t(paused ? 'tile.resumingTitle' : 'tile.startingTitle', vars)}</Band>;
    if (state !== 'stopped') return <Band size="table" tone="warn">{t('tile.attentionTitle', vars)}</Band>;
    const shared = !paused && listed?.lifecycle === 'stopped';
    const title = t(paused ? 'tile.pausedTitle' : 'tile.stoppedTitle', vars);
    if (shared && says.at === 'ended') return <Band size="table" tone="warn" actions={says.button}>{title}. {says.line}</Band>;
    return (
      <>
        <Band
          size="table"
          actions={shared ? says.button : power?.op ? <Button size="sm" variant="primary" onPress={power.run}>{t(power.op === 'resume' ? 'tile.resume' : 'tile.start')}</Button> : undefined}
        >
          {title}
        </Band>
        {power?.outcome && <Outcome outcome={power.outcome} />}
      </>
    );
  };
  return <div ref={hostRef} data-computer-start="">{line()}</div>;
}
