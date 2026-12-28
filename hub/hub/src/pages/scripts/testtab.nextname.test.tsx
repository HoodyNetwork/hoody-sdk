// Vitest: "Save as test" empties the name field once the test is saved, and only of the name it saved: the field stays open
// meanwhile, and the next test's name typed into it stays.
import { CoreQueryProvider, queryClient } from '@core';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { setTarget } from '@core/ctx';
import { boot, onFetch, R1, settle, TARGET } from '@core/test/env';

const world = vi.hoisted(() => ({ saved: [] as string[], answer: (() => undefined) as () => void }));
vi.mock('./data', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  useTests: () => ({ data: { revision: 'abcdef0123456789', cases: [] }, refetch: async () => undefined }),
  useRunTest: () => ({ held: null, mutateAsync: async () => ({ outcome: 'done' }) }),
  useTestsPut: () => ({
    pending: false, held: () => [], readBack: async () => false, dismissHeld: async () => true,
    mutateAsync: (v: { cases: { name: string }[] }) => new Promise((done) => {
      world.saved.push(v.cases.at(-1)!.name);
      world.answer = () => done({ outcome: 'done', data: { revision: 'b' } });
    }),
  }),
}));

import { TestTab, type TestForm } from './parts/TestTab';
import strings from './strings.en.json';
import type { CompScripts, ScriptItem } from './types';

const item = { id: 'atlas.1111~a.ts', compId: 'c1', compName: 'atlas', compHandle: 'atlas.1111', path: 'default/1/a.ts', name: 'a', route: '/a', description: '', status: 'working', schedule: null, keyed: false, calls: 0, managed: null } as unknown as ScriptItem;
const comp = { id: 'c1', name: 'atlas', handle: 'atlas.1111', state: 'on', serverName: 'sv1', realmIds: [R1], origin: 'https://x', err: null, caps: { tests: true } } as unknown as CompScripts;
const flush = async () => { for (let i = 0; i < 20; i++) await settle(); };
const nameBox = () => screen.getByRole('textbox', { name: strings['test.saveName'] }) as HTMLInputElement;
const typeName = (value: string) => { fireEvent.change(nameBox(), { target: { value } }); };
const save = () => act(async () => { fireEvent.click(screen.getByRole('button', { name: strings['test.saveAs'] })); await flush(); });
const answer = () => act(async () => { world.answer(); await flush(); });

beforeEach(() => {
  boot({ realm: R1 });
  queryClient.clear();
  onFetch(() => ({ status: 200, body: { data: {} } }));
  setTarget(TARGET);
  world.saved = [];
});

describe('the name of a saved test', () => {
  it('goes from the field once it is saved', async () => {
    render(<TestTab item={item} comp={comp} />, { wrapper: CoreQueryProvider });
    typeName('Oslo');
    await save();
    await answer();
    expect(world.saved).toEqual(['Oslo']);
    expect(nameBox().value).toBe('');
  });

  it('the next name, typed while it is saved, stays', async () => {
    render(<TestTab item={item} comp={comp} />, { wrapper: CoreQueryProvider });
    typeName('Oslo');
    await save();
    typeName('Bergen');
    await answer();
    expect(world.saved).toEqual(['Oslo']);
    expect(nameBox().value).toBe('Bergen');
  });

  it('saved after the tab was left: the kept form does not bring the name back', async () => {
    const form: { current: TestForm | null } = { current: null };
    const { unmount } = render(<TestTab item={item} comp={comp} form={form} />, { wrapper: CoreQueryProvider });
    typeName('Oslo');
    await save();
    unmount();
    expect(form.current?.name).toBe('Oslo');
    await answer();
    expect(form.current?.name).toBe('');
  });
});
