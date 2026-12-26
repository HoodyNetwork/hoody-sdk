// The seam between this page and its sample data (samplePlay.ts, fixtures only): the Bots page's fixtures.ts installs it
// when it loads, and catalogue.ts, texts.ts and create.ts ask here. So no live module imports a fixture module (as
// pages/notes/fixtureApiSeam.ts). The sample has a catalogue of its own: the real one changes with every newly measured
// Bot, and no test, terminal frame or picture may change with it.
import type { AgentNow } from './agentNow';
import type { ReadyBot } from './catalogue';
import type { CreateBotFromTemplate } from './create';

export interface ReadySample {
  /** The Bots this fixture state shows (the same array while that does not change). */
  readonly bots: () => readonly ReadyBot[];
  /** What a file of made/ holds, by its name. */
  readonly made: (name: string) => Promise<unknown>;
  /** Plays the outcome of Add that the fixture state names. */
  readonly create: CreateBotFromTemplate;
  /** What the agent says about its sign-in at a press. */
  readonly agent: () => AgentNow;
}

let sample: ReadySample | null = null;

/** Called by fixtures.ts only. */
export function installReadySample(s: ReadySample): void {
  sample = s;
}

const NONE: readonly ReadyBot[] = [];

/** Asked only while fixtures are on. Before fixtures.ts loaded: no Bot, and an Add that says it is not built. */
export const readySample = (): ReadySample =>
  sample ?? { bots: () => NONE, made: () => Promise.reject(new Error('No sample is loaded.')), create: () => Promise.resolve({ state: 'refused', code: 'not_built_yet' }), agent: () => 'ready' };
