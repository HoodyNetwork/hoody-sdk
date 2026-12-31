// How a computer is, as a piece of a list's row: its dot and its word. A change pressed in this Hub stands there at once; the list
// itself learns of it later. One that runs and gave no answer says so; what can be done with it still goes by its state.
import type { ComputerShownState } from '@core';
import { useComputerLight } from '../../shell/context';
import { useComputerStateWord } from '../data/ComputerRow';
import { useComputerStateSays, type ComputerLight } from '../data/ComputerRow.pure';
import type { PickBit, PickTone } from './pick.pure';
import { useComputerPower } from './useComputerPower';

export const STATE_TONE: Readonly<Record<ComputerLight, PickTone>> = {
  running: 'ok', starting: 'soon', stopped: 'off', paused: 'off', failed: 'bad', unknown: 'wait', silent: 'wait', expired: 'bad', gone: 'off', reinstalled: 'off',
};
/** The tip over the dot names the computer: a bare "Running" could mean anything. */
const SAID = { start: 'starting', stop: 'stopping', restart: 'restarting' } as const;

export function useStateBits(): (id: string | undefined, shown: ComputerShownState | undefined) => PickBit[] {
  const word = useComputerStateWord();
  const power = useComputerPower();
  const lightOf = useComputerLight();
  const says = useComputerStateSays();
  return (id, shown) => {
    const going = id ? power.going(id, shown) : undefined, light = lightOf(shown, id);
    if (going) return [{ text: power.word(going), tone: 'soon', tip: going === 'resume' ? power.word(going) : says(SAID[going]) }];
    return light ? [{ text: word(light), tone: STATE_TONE[light], tip: says(light) }] : [];
  };
}
