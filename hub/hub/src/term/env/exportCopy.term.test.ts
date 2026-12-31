// Export in the terminal (kit/agent/exportHost.term.ts) writes no file: the whole text goes through the session's own clipboard.
import { expect, test } from 'bun:test';
import { canSave, copyAll } from '../../kit/agent/exportHost.term';
import { beginTermSession } from './session';

test('the terminal copies the entire text through its own clipboard', async () => {
  const copied: string[] = [];
  const session = beginTermSession({ copy: text => { copied.push(text); } });
  try {
    expect(canSave).toBe(false);
    expect(await copyAll('Prompt\nHelper result')).toBe(true);
    expect(copied).toEqual(['Prompt\nHelper result']);
  } finally { session.end(); }
});
