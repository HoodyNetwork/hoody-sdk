// Vitest: a program's state and its group have the same words here and on Programs. Programs' words lead; a page keeps its
// own strings file, so this is what holds the two together.
import { describe, expect, it } from 'vitest';
import programs from '../../../../programs/strings.en.json';
import here from './strings.en.json';

/** The words of Programs' list, where this Hub has them (its groups of the person's own programs). */
const run = Object.values(import.meta.glob<{ default: Record<string, string> }>('../../../../programs/run/strings.en.json', { eager: true }))[0]?.default;

describe('a computer\'s programs and Programs say the same', () => {
  it.each([
    ['state.works', 'state.running'], ['state.failed', 'state.fatal'], ['state.starting', 'state.starting'], ['state.stopping', 'state.stopping'],
    ['state.stopped', 'state.stopped'], ['state.restarting', 'state.restarting'], ['state.unknown', 'state.unknown'], ['group.system', 'group.system'], ['kit', 'group.system'],
  ] as const)('%s', (mine, theirs) => {
    expect(here[mine]).toBe(programs[theirs]);
  });

  it.runIf(run !== undefined)('the groups with and without an address', () => {
    expect(here['group.web']).toBe(run?.['group.web']);
    expect(here['group.inside']).toBe(run?.['group.quiet']);
  });
});
