// Vitest: the demo page's item form asks before an address of this page without it takes what was typed; an untouched one
// goes at once.
import { afterEach, beforeEach } from 'vitest';
import { keepsWords, typed } from '@app/testing.kept';
import { cleanup } from '@app/testing';
import { resetAttempts } from './data';
import page from './page';
import strings from './strings.en.json';

beforeEach(() => resetAttempts());
afterEach(() => cleanup());

keepsWords(page, [
  { what: 'a new item', at: '/demo?edit=new', without: '/demo', title: strings['edit.newTitle'], ...typed(strings['edit.name'], 'fresh') },
]);
