// Vitest: the agent has no app of its own, so no Apps string sends a person to "the Agent app"; a bare "the Agent"
// would read as the Hub's own panel, which is called Agent.
import { describe, expect, it } from 'vitest';
import strings from './strings.en.json';

describe('Apps strings name no Agent app', () => {
  it('agent_app_words_apps_github_pane', () => {
    expect(Object.entries(strings).filter(([, v]) => v.includes('the Agent app'))).toEqual([]);
    expect(strings['gh.cantAnswer']).toBe("This request can't be answered here. Press Stop, then start again.");
  });
});
