// One mapping from a computer row (as the API lists it) to a ComputerPicker row, so every page that adopts the picker
// shows the same state words, place and flag. The caller passes the realm it knows (or none) and may
// pass its own value for the row (a handle) instead of the id. A row's colour goes through as the API keeps it (the
// picker's mark normalises it), so a caller that spreads its API row gets the mark with no edit of its own.
import { useCallback } from 'react';
import { computerPresentation,computerShownState, serverDisplay, type ComputerShownState, type ServerPresentation } from '@core';
import { countryFlag } from '../format';
import type { RealmColor } from '../data/Display';
import { useComputerStateWord } from '../data/ComputerRow.pure';
import type { ShellComputer } from '../../shell/context';
import type { ComputerChoice } from './ComputerPicker';

/** Where a state sits in the picker's order: everything that cannot be used and does not come back by a Start goes to
 *  the folded group (failed, not known, expired). */
const KIND: Readonly<Record<ComputerShownState, NonNullable<ComputerChoice['stateKind']>>> = {
  running: 'running', starting: 'starting', stopped: 'stopped', paused: 'stopped',
  failed: 'attention', unknown: 'attention', expired: 'attention', gone: 'attention', reinstalled: 'attention',
};

export interface ComputerChoiceRow {
  readonly id: string;
  readonly name: string;
  readonly status?: unknown;
  readonly server_expired?: unknown;
  readonly server_name?: string;
  readonly placement?: ServerPresentation;
  readonly server_display_name?: string | null;
  readonly server?: unknown;
  readonly city?: string;
  readonly country?: string;
  readonly color?: string | null;
}

/** A computer of the shell's own list (useShellData) as a picker row: a page that picks from that list needs no read. */
export function listedChoice(c: ShellComputer, realm?: ComputerChoice['realm'] | null): ComputerChoice {
  return {
    id: c.id,
    name: c.name,
    ...(c.running !== undefined ? { running: c.running } : {}),
    ...(c.state ? { shown: c.state, stateKind: KIND[c.state] } : {}),
    ...(c.location ? { place: c.location } : {}),
    ...(c.flag ? { flag: c.flag } : {}),
    ...(c.color ? { color: c.color } : {}),
    ...(realm ? { realm } : {}),
  };
}

/** `(row, extra) => ComputerChoice`: the state every computer row shows (core computerShownState), place as
 *  "city · server", the country's flag, the computer's colour. `extra` adds the realm, a value other than the id, or why a row is off. */
export function useComputerChoice(): (row: ComputerChoiceRow, extra?: { id?: string; realm?: { id?: string; name: string; color?: RealmColor }; disabledReason?: string }) => ComputerChoice {
  const word = useComputerStateWord();
  // One function for as long as the language stands: a page that makes its rows from it keeps them between renders.
  return useCallback((row, extra) => {
    const shown = computerShownState(row);
    const facts = row.placement ?? computerPresentation(row);
    const display = serverDisplay(facts);
    const city = facts.city;
    const place = display.named && city ? [city, display.label].join(' · ') :
      row.server_name || facts.id || facts.display || city || row.server ? display.label : '';
    const flag = countryFlag(row.country);
    return {
      id: extra?.id ?? row.id,
      ...(extra?.id !== undefined && extra.id !== row.id ? { computer: row.id } : {}),
      name: row.name,
      running: shown === 'running',
      shown,
      state: word(shown),
      stateKind: KIND[shown],
      ...(place ? { place } : {}),
      ...(city ? { city } : {}),
      ...(facts.id && row.server_expired !== true ? { serverId: facts.id } : {}),
      ...(flag ? { flag } : {}),
      ...(typeof row.color === 'string' ? { color: row.color } : {}),
      ...(extra?.realm ? { realm: extra.realm } : {}),
      ...(extra?.disabledReason ? { disabledReason: extra.disabledReason } : {}),
    };
  }, [word]);
}
