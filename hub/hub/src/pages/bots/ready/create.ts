// Add: makes a ready-made Bot on a computer. This file is only its shape and its door. The work itself (look at the
// computer, put the files there, make the Bot, read everything back, send the first message) is the SDK's helper, pinned
// into this folder (templates.helper.ts); live.ts hands it this page's calls. Both load with the first Add. What a Bot is
// made with lies in made/ (see texts.ts).
import { fixtureModeActive } from '@core';
import { readySample } from './sampleSeam';

export type AddStep = 'look' | 'files' | 'bot' | 'check' | 'first_message';

/** What is told about one step. A step that is not reached is not told. unknown: no answer came to it, and the step
 *  `check` reads back what is there; that is no error. */
export interface AddStepNews {
  step: AddStep;
  state: 'begun' | 'done' | 'refused' | 'unknown';
  code?: string;
}

export interface AddInput {
  template: string;
  version: string;
  answers: Readonly<Record<string, string>>;
  computerId: string;
  botId: string;
  name: string;
  model: string;
  /** How hard that model thinks; absent: its own setting, and nothing is sent. */
  effort?: string;
}

/** The levels a model takes, where the agent named them in its refusal of another one. */
export type RefusedLevel = { readonly efforts?: readonly string[] };

export type AddResult =
  /** Everything is there. programsMissing: programs it needs and this computer does not have; it is ready all the same.
   *  helpersUnset: an older agent did not take the Bot's model for its helpers, so they may run on another one. */
  | { state: 'ready'; botKey: string; programsMissing: readonly string[]; helpersUnset?: true }
  /** Nothing was made, or it was taken back (AGENT_TOO_OLD can come after the start). field = id of the question. */
  | { state: 'refused'; code: string; field?: string }
  /** Broken off. missing: 'bot', 'file <name>', 'any file type', 'first message'. botKey = null while there is no Bot.
   *  checked false: nothing could be read back at the end, so something in missing may be there after all. */
  | {
      state: 'unfinished';
      botKey: string | null;
      checked: boolean;
      missing: readonly string[];
      programsMissing: readonly string[];
      helpersUnset?: true;
      firstMessage: { text: string; state: 'sent' | 'not_sent' | 'unknown' };
      status?: number;
      code?: string;
      /** It broke off because the model does not have the thinking level: going on leaves the level out. */
      level?: RefusedLevel;
    };

/** `onStep` is told when a step begins and how it ended, not always in the order of AddStep: a Bot made again in a folder
 *  that was used before comes as look, bot, files, check. The same call with the same botId goes on where it stopped and
 *  never makes a second Bot. It sends the first message again too, under the same key, so the Bot gets it only once; after
 *  about a day it does not send it any more and answers unknown. An empty optional answer is handed over empty. */
export type CreateBotFromTemplate = (input: AddInput, onStep: (news: AddStepNews) => void, signal: AbortSignal, goesOn?: boolean) => Promise<AddResult>;

const createLive: CreateBotFromTemplate = async (input, onStep, signal, goesOn) => (await import('./live')).createLive(input, onStep, signal, goesOn);

export const createBotFromTemplate: CreateBotFromTemplate = (input, onStep, signal, goesOn) =>
  (fixtureModeActive() ? readySample().create : createLive)(input, onStep, signal, goesOn);
