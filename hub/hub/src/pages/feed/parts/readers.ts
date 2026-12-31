// Who receives what the person writes in a Feed, said under every field they write in: the people behind the models, and the chat of
// the Bot that is told the answer. '' where nothing is known (an older agent names no models): the field then says nothing.
import { useStrings } from '@kit';
import { createContext, useContext } from 'react';
import { readersOf } from '../models';
import strings from '../strings.en.json';
import type { Models } from '../types';
import first from './First.strings.en.json';
import { listed } from './SettingsModels';

const Readers = createContext('');
export const ReadersProvider = Readers.Provider;

/** The sentence for these models. `bot`: the Bot whose chat gets the words too. */
export function useReadersSaid(models: Models | null, bot = ''): string {
  const t = useStrings(strings);
  if (!models) return '';
  const names = listed().format(readersOf(models));
  return bot ? t('own.readersBot', { bot, names }) : t('own.readers', { names });
}

/** The sentence for a Feed that is not started: nothing goes out before Start. */
export function useReadersLater(models: Models | null): string {
  const t = useStrings(first);
  return models ? t('readers', { names: listed().format(readersOf(models)) }) : '';
}

/** For a field: the sentence as its description, or nothing. */
export function useReaders(): { description?: string } {
  const said = useContext(Readers);
  return said ? { description: said } : {};
}
