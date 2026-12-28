import { describe, expect, it } from 'vitest';
import { agentCreateBody, agentCreated, agentNameValid } from './create';

describe('agent creation', () => {
  it('uses the daemon’s definition format and keeps an unset model and tools out, and a level that has no model', () => {
    const draft = { name: '  team-notes ', description: 'Notes for the team', instructions: ' Summarize decisions. ', model: '', effort: 'high', tools: '' };
    expect(agentCreateBody(draft)).toEqual({
      name: 'team-notes', frontmatter: { description: 'Notes for the team' }, system_prompt: 'Summarize decisions.',
    });
    expect(agentCreateBody({ ...draft, model: 'provider/example', tools: 'read_file、grep，read_file،bash' }).frontmatter)
      .toEqual({ description: 'Notes for the team', model: 'provider/example', effort: 'high', tools: ['read_file', 'grep', 'bash'] });
    expect(agentNameValid('team-notes_1')).toBe(true);
    expect(agentNameValid('../other')).toBe(false);
    expect(agentNameValid('a'.repeat(129))).toBe(false);
  });

  it.each([
    [{ status: 'ok', path: '/home/ada/.hoody/agents/team-notes.md' }, true],
    [{ status: 'error', path: '/home/ada/.hoody/agents/team-notes.md' }, false],
    [{ path: '/home/ada/.hoody/agents/team-notes.md' }, false],
    [{ status: 'ok', path: 12 }, false],
    [{ status: 'ok', path: '/home/ada/.hoody/agents/other.md' }, false],
    [{ status: 'ok', path: '/home/ada/.hoody/agents/team-notes.md', is_error: true }, false],
  ])('checks the status and file identity in %j', (answer, done) => {
    expect(agentCreated(answer, 'team-notes')).toBe(done);
  });
});
