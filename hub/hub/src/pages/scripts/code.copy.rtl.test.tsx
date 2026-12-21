// The Code tab's Copy code on an Arabic page: the script is stored text, copied byte for byte. A directional mark the
// script holds (here around a flag, the very shape an RTL page isolates in its own text) is part of the code and stays.
import { CoreQueryProvider, queryClient } from '@core';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { boot, R1, settle } from '@core/test/env';
import { installLanguage } from '@kit/lang';
import { CodeTab } from './parts/CodeTab';
import type { EditorState } from './parts/useEditor';
import strings from './strings.en.json';
import type { CompScripts, ScriptItem } from './types';

const LRI = String.fromCharCode(0x2066);
const PDI = String.fromCharCode(0x2069);
const CODE = `// run with ${LRI}--port${PDI} 8080\nexport default async function handler() {\n  return "ok";\n}\n`;
const item = { id: 'atlas.1111~x', compId: 'c1', compName: 'atlas', compHandle: 'atlas.1111', path: 'default/1/hook.ts', name: 'hook.ts', route: '/x', description: '', status: null, schedule: null, keyed: false, calls: null, failed: null, managed: null, ownershipUnknown: false, group: 'ok' } as unknown as ScriptItem;
const comp = { id: 'c1', name: 'atlas', handle: 'atlas.1111', state: 'on', serverName: 'sv1', realmIds: [R1], origin: 'https://x', err: null, caps: {}, agent: {}, rows: [], summary: {}, instances: {}, aliases: [], deleted: [] } as unknown as CompScripts;
const ed = {
  file: { isPending: false, isError: false, data: { revision: 'r3', content: CODE }, refetch: () => undefined },
  text: CODE, setText: () => undefined, save: async () => undefined, canWrite: true, locked: false, dirty: false, changes: [],
  verdict: null, conflict: false, note: null, setNote: () => undefined, out: null, dismiss: () => undefined, keepMine: async () => undefined, loadTheirs: async () => undefined,
  versions: { isPending: false, data: [] }, restoreVersion: async () => undefined,
} as unknown as EditorState;

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  installLanguage('en', null, []);
});

it('Copy code on an Arabic page puts the script on the clipboard byte for byte, its own marks included', async () => {
  installLanguage('ar', {}, ['ar']);
  const writeText = vi.fn(async () => undefined);
  vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
  boot({ realm: R1 });
  queryClient.clear();
  await act(async () => { render(<CodeTab item={item} comp={comp} ed={ed} />, { wrapper: CoreQueryProvider }); await settle(); });
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: strings['code.copy'] })); await settle(); });
  expect(writeText).toHaveBeenCalledWith(CODE);
});
