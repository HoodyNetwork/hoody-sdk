// New chat hands a start the thinking level that was picked beside the model, for a Hoody model and for Claude Code; Antigravity's rides
// in its own field.
import { describe, expect, it } from 'vitest';
import { startOptsOf, type Choices } from './logic';

describe('New chat hands the start its level', () => {
  const c: Choices = { agent: { kind: 'general' }, folder: '', approvals: 'default', runsWith: 'hoody', model: 'openai/gpt-5' };
  it('only when one is picked', () => {
    expect(startOptsOf({ ...c, level: 'high' })).toMatchObject({ model: 'openai/gpt-5', effort: 'high' });
    expect(startOptsOf({ ...c, runsWith: 'claude', model: '', level: 'max' })).toMatchObject({ claude: { model: '' }, effort: 'max' });
    expect(startOptsOf({ ...c, level: '' })).not.toHaveProperty('effort');
    expect(startOptsOf(c)).not.toHaveProperty('effort');
  });
  it('Antigravity keeps to its own field', () => {
    const o = startOptsOf({ ...c, runsWith: 'antigravity', model: '', effort: 'low', level: 'high' });
    expect(o).toMatchObject({ antigravity: { model: '', effort: 'low' } });
    expect(o).not.toHaveProperty('effort');
  });
});
