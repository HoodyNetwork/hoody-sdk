// The agent sign-in row says the same in a browser and in a terminal: how long an agent stays signed in, which numbers
// it takes and from when a change applies.
import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { hostEnv } from '@core';
import { AgentSection } from './parts/AgentSection';
import strings from './strings.en.json';

afterEach(() => vi.restoreAllMocks());

describe('the agent sign-in row', () => {
  it.each([['a browser', true], ['a terminal', false]] as const)('in %s it says both sentences, once each', (_where, browser) => {
    vi.spyOn(hostEnv(), 'browserPage', 'get').mockReturnValue(browser);
    render(<AgentSection value="30" onChange={() => undefined} />);
    for (const k of ['ag.rowHelp', 'ag.help'] as const) expect(screen.getByText(strings[k], { exact: false })).toBeInTheDocument();
  });
});
