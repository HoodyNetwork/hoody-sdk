// Vitest: "Ask the assistant" over an open script asks before an address of this page without the script takes what was
// typed; an untouched one goes at once.
import { afterEach } from 'vitest';
import { keepsWords, typed } from '@app/testing.kept';
import { cleanup } from '@app/testing';
import page from './page';
import strings from './strings.en.json';

afterEach(() => cleanup());

keepsWords(page, [
  { what: 'words for the assistant', at: '/scripts?sel=atlas.00a1~weather.ts&ai=1', without: '/scripts', title: strings['ai.title'], ...typed(strings['ai.ask']) },
]);
