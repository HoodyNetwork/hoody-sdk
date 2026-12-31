// A chat that names no model still says whose AI answers: the plan it runs on is known from its list row, before any read.
import { bootFixtureCore, fixtureWorld } from '@core';
import { render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import '@app/fixtures';
import { targetOf } from '../engine';
import { ChatModelBox } from './ModelBox';

const atlas = fixtureWorld.computers.find((c) => c.name === 'atlas')!;

it.each([['claude', /Claude/], ['antigravity', /Google/], [null, /^Model/]] as const)('a chat of %s without a model by name', (member, says) => {
  bootFixtureCore({});
  render(
    <main id="hub-main">
      <ChatModelBox target={targetOf('p1', atlas.id, atlas.server_name)} session="s-1" realm="global" name="" spec="" member={member} waits={false} reading={null} onNewChat={vi.fn()} />
    </main>,
  );
  expect(screen.getByRole('button').textContent?.trim()).toMatch(says);
});
