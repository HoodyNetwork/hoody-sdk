// Vitest: what a finished chat said last, for its row in "Finished today" (result.ts).
import { describe, expect, it } from 'vitest';
import { lastWords, resultRoutes } from './result';

const said = (text: string) => lastWords(async (route) => (route === resultRoutes.count
  ? { turns_total: 1 }
  : { messages: [{ role: 'assistant', blocks: [{ kind: 'text', text }] }] }));

describe('lastWords', () => {
  it('the answer as one plain line', async () => {
    expect(await said('## Done\n\n- one\n- **two**')).toBe('Done one two');
  });
  it('without the agent\'s own closing line about an answer that was stopped or failed; nothing before it is nothing said', async () => {
    expect(await said('One, two\n\n[response interrupted: cancelled by the user]')).toBe('One, two');
    expect(await said('[response interrupted: cancelled by the user]')).toBe('');
    expect(await said('Half\n[response failed: transport_dropped]')).toBe('Half');
    expect(await said('It said [response interrupted: cancelled by the user] and more')).toContain('response interrupted');
  });
});
