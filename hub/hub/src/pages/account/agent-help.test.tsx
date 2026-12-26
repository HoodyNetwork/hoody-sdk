// The agent sign-in setting says the same in a browser and in a terminal: whose sign-ins it is about, which numbers it
// takes and from when a change applies. In a browser the first is the card's own line, in a terminal it is the row's help.
import { render, screen } from '@testing-library/react';
import { bootFixtureCore, hostEnv } from '@core';
import { renderPage } from '@app/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import page from './page';
import { AgentSection } from './parts/AgentSection';
import strings from './strings.en.json';

afterEach(() => vi.restoreAllMocks());

describe('the agent sign-in row', () => {
  it('in a browser the card says both sentences, once each', async () => {
    bootFixtureCore();
    await renderPage(page, { path: '/account?section=agent-sign-in' });
    for (const k of ['ag.rowHelp', 'ag.help'] as const) expect(await screen.findByText(strings[k], { exact: false }, { timeout: 8000 })).toBeInTheDocument();
  });

  it('in a terminal the row says both sentences, once each', () => {
    vi.spyOn(hostEnv(), 'browserPage', 'get').mockReturnValue(false);
    render(<AgentSection value="30" onChange={() => undefined} />);
    for (const k of ['ag.rowHelp', 'ag.help'] as const) expect(screen.getByText(strings[k], { exact: false })).toBeInTheDocument();
  });
});
