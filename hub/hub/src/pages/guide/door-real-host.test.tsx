// Vitest: a door's command on screen is the command Copy gives. The SSH door shows the computer's real SSH host and the
// CLI door its (shortened) id, never the computer's name, which would read complete but fail if typed.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@app/testing';
import { DoorPanel } from './parts/DoorPanel';
import { maskAddress, type GuideFacts } from './logic';

const ID = 'c0ffee00c0ffee00c0ffee01';
const PROJECT = 'b0a7b0a7b0a7b0a7b0a7b0a7';
const HOST = `${PROJECT}-${ID}-ssh.n12.computers.hoody.com`;
const facts: GuideFacts = {
  known: true,
  computer: { id: ID, name: 'atlas', project: PROJECT, node: 'n12', state: 'running', ssh: HOST },
  domain: 'hoody.com',
  botLabel: null,
  docsBase: 'https://docs.hoody.com',
  realm: { name: '', all: false },
};

const panel = (selected: 'ssh' | 'cli') => render(<DoorPanel doors={['cli', 'ssh']} selected={selected} onSelect={() => {}} facts={facts} label="Doors" />);
const region = (): string => document.querySelector('[role="region"]')?.textContent ?? '';

describe('Guide door panel: the screen shows the real command', () => {
  afterEach(() => cleanup());

  it('SSH: the real host (ids shortened), not "ssh <name>"', () => {
    panel('ssh');
    const shown = `ssh ${maskAddress(HOST, [ID, PROJECT])}`;
    expect(region()).toContain(shown);
    expect(region()).not.toContain('ssh atlas');
    expect(screen.queryAllByText((_, el) => el?.textContent === 'ssh atlas')).toHaveLength(0);
  });

  it('CLI: the computer id (shortened), not the name', () => {
    panel('cli');
    expect(region()).toContain(`-c ${maskAddress(ID, [ID])}`);
    expect(region()).not.toContain('-c atlas');
  });
});
