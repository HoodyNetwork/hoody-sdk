// One accent per view: each page of AI has its own main action in yellow, never a second one. New stands in the Hub's menu, a plain
// button; the page New waits for words, so nothing there is yellow.
import { waitFor } from '@testing-library/react';
import { beforeAll, expect, it } from 'vitest';
import { loadFixtures } from '@app/fixtures';
import { cleanup, renderPage, screen } from '@app/testing';
import { links } from './links';
import page from './page';
import strings from './strings.en.json';
import newChatStrings from './new/NewChat.strings.en.json';
import agentStrings from './agents/strings.en.json';
import skillStrings from './knowledge/skills/add.strings.en.json';

const SLOW = { timeout: 5000 };

beforeAll(async () => {
  await Promise.all([import('./view'), import('./agents/AgentsView'), import('./auto/workflows/List'), import('./knowledge/skills/List'), loadFixtures('ai')]);
}, 120_000);

const accents = () => [...document.querySelectorAll('[data-variant="primary"]')].map((x) => x.textContent);

it.each([
  ['Models & keys', links.list, strings['connect.open']],
  ['Agents', links.agents, agentStrings['create.open']],
  ['Automations', links.workflows, 'New workflow'],
  ['Knowledge', links.skills, skillStrings.add],
])('%s: its own main action is the one accent', async (_name, path, action) => {
  cleanup();
  await renderPage(page, { path });
  await waitFor(() => expect(accents()).toEqual([action]), SLOW);
});

it('New: no accent before there is something to send', async () => {
  cleanup();
  await renderPage(page, { path: links.newChat });
  await screen.findByPlaceholderText(newChatStrings.placeholder, undefined, SLOW);
  expect(accents()).toEqual([]);
});
