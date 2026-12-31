// Vitest: a new memory, an edited one and a workflow's run form ask before an address of the same tab without their project,
// memory or workflow takes what was typed; an untouched one goes at once.
import { afterEach, beforeAll } from 'vitest';
import { keepsWords, press, typed } from '@app/testing.kept';
import { cleanup } from '@app/testing';
import run from './auto/workflows/Run.strings.en.json';
import calm from './calm.strings.en.json';
import memory from './knowledge/memory/Memory.strings.en.json';
import page from './page';

beforeAll(async () => {
  await Promise.all([import('./view'), import('./tab'), import('./knowledge/memory/Memory'), import('./auto/workflows/List')]);
}, 120_000);
afterEach(() => cleanup());

const MEMORY = '/ai/knowledge/memory';
const PROJECT = `${MEMORY}?project=${encodeURIComponent('v1:5h0p')}`;
const FLOWS = '/ai/auto/workflows';

keepsWords(page, [
  { what: 'a new memory', at: PROJECT, without: MEMORY, title: memory['create.title'], enter: () => press('button', memory['create.new']), ...typed(calm['memory.what']) },
  {
    what: 'a memory being edited', at: `${PROJECT}&sel=m1`, without: PROJECT, title: memory['edit.title'],
    enter: () => press('button', memory.edit), ...typed(new RegExp(`^${memory['edit.content']}`)),
  },
  {
    what: "a workflow's message", at: `${FLOWS}?sel=fix-ci`, without: FLOWS, title: run['run.title'].replace('{{name}}', 'fix-ci'),
    enter: () => press('button', new RegExp(`^${run['run.button']}…?$`)), ...typed(run['run.prompt']),
  },
]);
