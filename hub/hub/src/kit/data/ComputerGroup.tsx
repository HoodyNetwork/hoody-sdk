// A list grouped by computer, the same on every page: ComputerGroup is the kit's AreaGroup with the computer's own square, flag
// and lamp; ComputersAway is the one quiet line at the end for the computers that have nothing to show now, each with one action.
import { cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react';
import { restartView, type Target } from '@core';
import { shownStateOf, useComputerLight, useShellData } from '../../shell/context';
import shellStrings from '../../shell/strings.en.json';
import { TextButton } from '../controls/Link';
import { AreaGroup, AreaRest, AreaRestRow, type AreaGroupProps } from '../layouts/AreaGroup';
import { ActionMenu } from '../overlays/Menu';
import type { MenuAction } from '../overlays/Menu.model';
import { useComputerPower } from '../pick/useComputerPower';
import { useRestartComputer } from '../states/RestartComputer';
import { useStrings } from '../strings';
import { useComputerStateSays, useComputerStateWord } from './ComputerRow.pure';
import { ComputerSquare } from './ComputerSquare';
import strings from './ComputerGroup.strings.en.json';
import namedStrings from './UnreadComputers.strings.en.json';
import s from './ComputerGroup.module.css';

export { ComputerSquare };

export interface ComputerGroupProps extends Omit<AreaGroupProps, 'face' | 'flag' | 'lamp' | 'lampLabel' | 'name' | 'id'> {
  /** The page it stands on, for the browser's memory. */
  page: string;
  /** `color` and `flag`: where the page read them itself (computers of another realm); else the Hub's own list names them. */
  computer: { id: string; name: string; color?: string | undefined; flag?: string | undefined };
}

export function ComputerGroup({ page, computer, tip, ...rest }: ComputerGroupProps) {
  const says = useComputerStateSays();
  const at =useShellData().computers.find((c) => c.id === computer.id);
  // Not known, or not in the Hub's own list: the page has its things, so it runs.
  const state = shownStateOf(at) ?? 'running';
  const light = useComputerLight()(state, computer.id);
  const lamp = light === 'running' ? 'working' : light === 'failed' || light === 'expired' ? 'failed' : undefined;
  return <AreaGroup {...rest} id={`${page}.${computer.id}`} name={computer.name} face={<ComputerSquare name={computer.name} color={computer.color ?? at?.color} off={state !== 'running'} />} flag={computer.flag ?? at?.flag}
    lamp={lamp} lampLabel={says(light)} mark={<span className={s.quiet} data-state={light} role="img" aria-label={says(light)} />} tip={tip ?? at?.location} />;
}

export interface AwayComputer {
  id: string;
  name: string;
  color?: string | undefined;
  /** Its address for Start and Restart; null while it is not known. */
  target: Target | null;
  /** Its state in a word or two; for `start` the Hub's own word for it (Paused, Failed) where the Hub knows it. */
  state: string;
  /** The same in a sentence, while the pointer rests on it. */
  why?: string;
  /** `start`: Start, Resume of a paused one, or Restart of any other. `update`: the restart that brings the new version. Or the page's own. */
  action?: 'start' | 'update' | ReactElement | null;
  /** Any other way, in the row's "...": beside the action there is only one thing to press. */
  also?: readonly MenuAction[] | undefined;
  onReady?: () => unknown;
}

interface RowProps { computer: AwayComputer; state: string; tip: string | undefined; face: ReactNode; more: ReactNode }

/** A paused one goes on where it was. A restart would end what is open on it. */
function ResumeRow({ computer: c, state, tip, face, more }: RowProps) {
  const tn = useStrings(namedStrings);
  const power = useComputerPower();
  const op = power.going(c.id, 'paused');
  const way = power.way(c.id, 'paused');
  return <AreaRestRow name={c.name} state={op ? power.word(op) : state} tip={op ? undefined : tip} face={face} more={more}
    action={way && <TextButton aria-label={tn('on', { action: way.label, name: c.name })} onPress={way.onPress}>{way.label}</TextButton>} />;
}

/** A row with Start or Restart. A restart that waits, or that ended without what was wanted, says so under the name. */
function RestartRow({ computer: c, state, tip, face, more }: RowProps) {
  const t = useStrings(strings);
  const says = useRestartComputer({ computer: { id: c.id, name: c.name }, target: c.target, look: 'text', ...(c.onReady ? { onReady: c.onReady } : {}) });
  const word = useComputerStateWord();
  const listed = useShellData().computers.find((x) => x.id === c.id);
  const starts = listed?.lifecycle === 'stopped';
  // It runs again and the page has not read that yet: nothing to press, least of all a restart.
  const back = c.action === 'start' && says.at === 'ask' && shownStateOf(listed) === 'running';
  // The name stands at the row's start, so the button says only what it does; a screen reader hears both.
  const button = says.at === 'ask' && isValidElement<{ children?: ReactNode; 'aria-label'?: string }>(says.button)
    ? cloneElement(says.button, { 'aria-label': String(says.button.props.children) }, t(c.action === 'update' ? 'update' : starts ? 'start' : 'restart'))
    : says.button;
  const label = isValidElement<{ children?: ReactNode }>(says.button) ? says.button.props.children : null;
  // Not what the button says already. At rest (no right to restart) the state stands alone.
  const waits = says.before === undefined ? null : [says.before, says.line].find((x) => x && x !== label) ?? null;
  const ended = says.at === 'ended' && says.line && restartView(c.id).at !== 'idle' ? `${state} · ${says.line}` : null;
  const words = waits ?? ended;
  return <AreaRestRow name={c.name} state={words ?? (back ? word('running') : state)} tip={words || back ? undefined : tip} face={face} more={more} action={<>{!back && button}{says.question}</>} />;
}

/** `off`: none of them runs, so the line can say that; else it says that they are not ready. */
export function ComputersAway({ page, computers, off }: { page: string; computers: readonly AwayComputer[]; off: boolean }) {
  const t = useStrings(strings);
  const ts = useStrings(shellStrings);
  const word = useComputerStateWord();
  const listed = useShellData().computers;
  if (!computers.length) return null;
  const dotted = computers.some((c) => c.also?.length);
  return (
    <AreaRest id={`${page}.away`} title={t(off ? 'away.off' : 'away.mixed', { count: computers.length })}>
      {computers.map((c) => {
        const at = listed.find((x) => x.id === c.id);
        const shown = c.action === 'start' ? shownStateOf(at) : undefined;
        const differs = shown !== undefined && shown !== 'stopped' && shown !== 'running';
        const row = { state: differs ? word(shown) : c.state, tip: differs ? undefined : c.why, face: <ComputerSquare name={c.name} color={c.color ?? at?.color} off />,
          more: !dotted ? undefined : c.also?.length ? <ActionMenu items={c.also} size="sm" label={ts('nav.actions', { name: c.name })} /> : null };
        if (shown === 'paused') return <ResumeRow key={c.id} computer={c} {...row} />;
        return c.action === 'start' || c.action === 'update'
          ? <RestartRow key={c.id} computer={c} {...row} />
          : <AreaRestRow key={c.id} name={c.name} {...row} action={c.action} />;
      })}
    </AreaRest>
  );
}
