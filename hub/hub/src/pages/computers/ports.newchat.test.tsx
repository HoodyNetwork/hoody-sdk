// An empty Ports & addresses names the agent only where the computer has one, and then the conversation with that agent opens
// from there. Only a terminal draws this list in the page, so the part is drawn by itself here.
import { afterEach, expect, it, vi } from 'vitest';
import type * as kitModule from '@kit';
import { interpolate } from '@kit';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { links as aiLinks } from '../ai/links';
import { computers } from './fixtures';
import page from './page';
import { Ports } from './parts/Ports';
import strings from './strings.en.json';

const hidden = new Set<string>();
vi.mock('@kit', async (importOriginal) => {
  const orig = await importOriginal<typeof kitModule>();
  return { ...orig, usePageLink: (id: string) => (hidden.has(id) ? null : orig.usePageLink(id)) };
});
afterEach(() => hidden.clear());

const SLOW = { timeout: 15_000 };
const ATLAS = computers.find((c) => c.name === 'atlas')!;
const show = (c = ATLAS) => {
  const One = () => <Ports c={c} onOverlay={() => undefined} />;
  return renderPage({ ...page, load: async () => ({ default: One }) } as typeof page, { path: '/computers', state: 'portsEmpty' });
};
const button = () => screen.queryByRole('button', { name: strings['use.agent.action'] });

it('with the Hoody Kit: New chat stands under the words and opens the conversation', async () => {
  const r = await show();
  const empty = (await screen.findByText(strings['ports.emptyBodyAgent'], undefined, SLOW)).closest('section') as HTMLElement;
  const seen: string[] = [];
  const stop = r.router.subscribe('onBeforeNavigate', (e) => { seen.push(e.toLocation.pathname); });
  await userEvent.click(within(empty).getByRole('button', { name: strings['use.agent.action'] }));
  await waitFor(() => expect(seen).toContain(new URL(aiLinks.newChat, 'https://hub.test').pathname), SLOW);
  stop();
}, 40_000);

it('without the Hoody Kit there is no agent to ask, and no such button', async () => {
  await show({ ...ATLAS, hoody_kit: false });
  expect(await screen.findByText(interpolate(strings['ports.emptyBody'], { name: ATLAS.name }), undefined, SLOW)).toBeInTheDocument();
  expect(button()).toBeNull();
}, 40_000);

it('where the AI page is not served there is no such button', async () => {
  hidden.add('ai');
  await show();
  expect(await screen.findByText(interpolate(strings['ports.emptyBody'], { name: ATLAS.name }), undefined, SLOW)).toBeInTheDocument();
  expect(button()).toBeNull();
}, 40_000);
