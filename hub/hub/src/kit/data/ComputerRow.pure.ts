// What ComputerRow's web and terminal sides share: the tone of each state, its words, and the shape of a row. No JSX.
import { useMemo } from 'react';
import type { ComputerShownState } from '@core';
import { useStrings } from '../strings';
import type { Tone } from './Display';
import strings from './ComputerRow.strings.en.json';

/** One tone per state. Running, a state that needs a look (failed, expired) and one the Hub could not read have a colour;
 *  every other state is a plain fact, and its word says it. */
export const COMPUTER_STATE_TONE: Readonly<Record<ComputerShownState, Exclude<Tone, 'accent'>>> = {
  running: 'ok',
  failed: 'danger',
  starting: 'neutral',
  stopped: 'neutral',
  paused: 'neutral',
  unknown: 'warn',
  expired: 'danger',
  gone: 'neutral',
  reinstalled: 'neutral',
};

/** `(state) => word`: the one word for each state of a computer, in the Hub's language. */
export function useComputerStateWord(): (state: ComputerShownState) => string {
  const t = useStrings(strings);
  return useMemo(() => (state: ComputerShownState) => t(`state.${state}`), [t]);
}

/** The words that occur in one list, each once: ComputerStatePill's `columnLabels`, so the states of its rows start in one
 *  line. A row without a known state adds none. */
export function useComputerStateWords(states: readonly (ComputerShownState | undefined)[]): string[] {
  const word = useComputerStateWord();
  return [...new Set(states.filter((s) => s !== undefined).map(word))];
}

/** Terminal only: cells a text that gives way in a short row keeps. With none left the terminal stops cutting it and
 *  draws it whole over what follows (the computer's state). */
export const TEXT_MIN = 3;

/** A computer as a row shows it. */
export interface ComputerRowItem {
  /** Stable identity of the row in a list. */
  id: string;
  /** The computer's name, shown as given. */
  name: string;
  /** Its colour as the API keeps it; anything that is not a hex colour draws no colour. */
  color?: string | null;
  /** Its state (core computerShownState). */
  state: ComputerShownState;
  /** Where it runs ("Singapore · Swift Otter"). Leave it out where the page already names the server. */
  place?: string;
  /** The country of `place` (a code or its flag). */
  flag?: string;
  /** The computer's page. Without it the name is text. */
  href?: string;
}
