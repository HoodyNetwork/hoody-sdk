import { providers } from '@core';

/** A model's id as a name: the Hub's one rule (core/providers/written.ts). */
export const writtenId = providers.writtenId;

/** A model the computer gives no name for is called by the last part of its id: "GPT-5 mini", not "openai/gpt-5-mini". A real name stays as it is. */
export const plainName = (label: string): string => (/^[\w.-]+\/\S+$/.test(label) ? providers.writtenModel(label) : label);
