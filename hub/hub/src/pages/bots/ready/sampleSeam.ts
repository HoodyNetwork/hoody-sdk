// The seam between this page and its sample data (samplePlay.ts, fixtures only): the Bots page's fixtures.ts installs it
// when it loads, and catalogue.ts, texts.ts and create.ts ask here. So no live module imports a fixture module (as
// pages/notes/fixtureApiSeam.ts). The sample has a catalogue of its own: the real one changes with every newly measured
// Bot, and no test, terminal frame or picture may change with it.
import { useSyncExternalStore } from 'react';
import type { BotTail } from '@kit';
import type { BotLink } from '../data';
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

let hears: ((botKey: string, text: string) => void) | null = null;

/** Called by fixtures.ts only: what the sample does with a message sent to one of its Bots. */
export function installSampleHears(fn: (botKey: string, text: string) => void): void {
  hears = fn;
}

/** A message a sample Bot has taken (data.ts useSay, only while fixtures are on). */
export const sampleHears = (botKey: string, text: string): void => hears?.(botKey, text);

/** The reply a sample Bot is writing now, as its session would tell it; `useSampleTail` draws it, and nothing else writes it. */
const tails = new Map<string, BotTail>();
const tailHeard = new Set<() => void>();
const hearTail = (fn: () => void) => { tailHeard.add(fn); return () => { tailHeard.delete(fn); }; };

/** Called by fixtures.ts only. null: its row is in the log. */
export function tellSampleTail(botKey: string, tail: BotTail | null): void {
  if (tail) tails.set(botKey, tail); else tails.delete(botKey);
  for (const fn of tailHeard) fn();
}

/** What that Bot writes in the sample; null outside it, and while it writes nothing. */
export const useSampleTail = (botKey: string): BotTail | null => useSyncExternalStore(hearTail, () => tails.get(botKey) ?? null);

let stops: ((botKey: string) => void) | null = null;

/** Called by fixtures.ts only: what the sample does once a Bot took a Stop. */
export function installSampleStops(fn: (botKey: string) => void): void {
  stops = fn;
}

/** A Stop a sample Bot has taken (stopMarks.ts, only while fixtures are on). */
export const sampleStops = (botKey: string): void => stops?.(botKey);

let decides: ((botKey: string, approve: boolean) => void) | null = null;

/** Called by fixtures.ts only: how a sample Bot goes on after a decision. */
export function installSampleDecides(fn: (botKey: string, approve: boolean) => void): void {
  decides = fn;
}

/** A decision a sample Bot has taken (data.ts useChange, only while fixtures are on). */
export const sampleDecides = (botKey: string, approve: boolean): void => decides?.(botKey, approve);

let saves: ((botKey: string, patch: Readonly<Record<string, unknown>>) => void) | null = null;

/** Called by fixtures.ts only: what the sample keeps of a save in a Bot's settings. */
export function installSampleSaves(fn: (botKey: string, patch: Readonly<Record<string, unknown>>) => void): void {
  saves = fn;
}

/** A settings save a sample Bot has taken (data.ts useChange, only while fixtures are on). */
export const sampleSaves = (botKey: string, patch: Readonly<Record<string, unknown>>): void => saves?.(botKey, patch);

let letsIn: ((chatId: string, feedAnswer?: 'yes' | 'no') => void) | null = null;

/** Called by fixtures.ts only: how the sample goes on once a group was let in, or its Feed's question answered. */
export function installSampleLetsIn(fn: (chatId: string, feedAnswer?: 'yes' | 'no') => void): void {
  letsIn = fn;
}

/** A group of a sample chat app that was let in or answered for (data.ts useChange, only while fixtures are on). */
export const sampleLetsIn = (chatId: string, feedAnswer?: 'yes' | 'no'): void => letsIn?.(chatId, feedAnswer);

/** What a Create sent, as far as the sample shows it afterwards. `model`: its spec, a plan's too. */
export interface SampleOrder {
  readonly id: string;
  readonly name: string;
  readonly computerId: string;
  readonly model: string;
  readonly effort: string;
  readonly instructions: string;
  readonly yolo: boolean;
  readonly withLink: boolean;
}
type Makes = (order: SampleOrder) => { botKey: string; link: BotLink | null } | null;
let makes: Makes | null = null;

/** Called by fixtures.ts only: how the sample makes the Bot that was asked for. */
export function installSampleMakes(fn: Makes): void {
  makes = fn;
}

/** The new Bot of a Create in the sample (only while fixtures are on); null: the state shown has a fixed answer of its own. */
export const sampleMakes: Makes = (order) => makes?.(order) ?? null;

type First = (botKey: string) => { outcome: 'pending' } | { outcome: 'failed'; code: string; status: number } | null;
let first: First | null = null;

/** Called by fixtures.ts only: how the first message to a new Bot ends where it does not arrive. */
export function installSampleFirst(fn: First): void {
  first = fn;
}

/** The end that the state shown gives a first message (data.ts useSay, only while fixtures are on); null: it arrives. */
export const sampleFirst: First = (botKey) => first?.(botKey) ?? null;

const NONE: readonly ReadyBot[] = [];

/** Asked only while fixtures are on. Before fixtures.ts loaded: no Bot, and an Add that says it is not built. */
export const readySample = (): ReadySample =>
  sample ?? { bots: () => NONE, made: () => Promise.reject(new Error('No sample is loaded.')), create: () => Promise.resolve({ state: 'refused', code: 'not_built_yet' }), agent: () => 'ready' };
