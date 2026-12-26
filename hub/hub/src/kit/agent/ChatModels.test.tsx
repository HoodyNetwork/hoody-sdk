// Vitest: the short list of a running chat's settings. Claude, Gemini and ChatGPT stand there at once; a press on one that is not
// connected opens what it needs and picks nothing; the whole list comes under the rows on "More models", or at once.
import { render, screen, userEvent } from '@app/testing';
import { bootFixtureCore, fixtureWorld, providers, type Target } from '@core';
import { beforeEach, expect, it, vi } from 'vitest';
import { evidence7k } from '../pickers/fixtures/evidence7k';
import pick from '../pickers/ModelPick.strings.en.json';
import type { ModelCatalogue } from '../pickers/useModelCatalogue';
import { ChatModels, type ChatModelsProps } from './ChatModels';

const evidence = evidence7k('freeOnly');
const catalogue: ModelCatalogue = {
  evidence, scope: evidence.scope, reading: false, failedAt: null, retrying: false, retry: () => undefined, pressRetry: () => undefined, setup: null,
  attempt: () => ({ id: 1, minSeq: 1, alive: () => true, end: () => undefined }),
};
vi.mock('../pickers/useModelCatalogue', async (orig) => ({ ...(await orig<Record<string, unknown>>()), useModelCatalogue: () => catalogue }));

const atlas = fixtureWorld.computer('atlas');
const target: Target = { project: { id: atlas.project_id }, container: { id: atlas.id, server_name: atlas.server_name } };
const draw = (over: Partial<ChatModelsProps> = {}) => {
  const onPick = vi.fn<(spec: string) => void>();
  render(<ChatModels target={target} computer="atlas" realm="global" label="Model" value={providers.FREE} onPick={onPick} onConnected={() => undefined} all={<p>The whole list</p>} {...over} />);
  return onPick;
};

beforeEach(() => { bootFixtureCore({ rules: [] }); });

it('shows Claude, Gemini and ChatGPT at once, with the chat\'s own model chosen', () => {
  draw();
  expect(screen.getByRole('radio', { name: /^Hoody Free/ })).toBeChecked();
  for (const name of [/^Claude/, /^Gemini/, /^(ChatGPT|OpenAI)/]) expect(screen.getByRole('radio', { name })).toBeEnabled();
});

it('a press on one that is not connected opens its key field under it, and picks nothing', async () => {
  const onPick = draw();
  await userEvent.click(screen.getByRole('radio', { name: /^Claude/ }));
  expect(await screen.findByLabelText(/API key/)).toBeInTheDocument();
  expect(screen.getByRole('radio', { name: /^Claude/ })).toBeChecked();
  expect(onPick).not.toHaveBeenCalled();
});

it('from that press on nothing picked before counts, and the caller knows that something stands there to fill in', async () => {
  const onConnecting = vi.fn();
  const onSetup = vi.fn<(on: boolean) => void>();
  draw({ onConnecting, onSetup });
  expect(onSetup).not.toHaveBeenCalled();
  await userEvent.click(screen.getByRole('radio', { name: /^Claude/ }));
  expect(onConnecting).toHaveBeenCalledTimes(1);
  expect(onSetup).toHaveBeenLastCalledWith(true);
  await userEvent.click(screen.getByRole('radio', { name: /^Hoody Free/ }));
  expect(onSetup).toHaveBeenLastCalledWith(false);
});

it('a model chosen in the whole list meanwhile is the newer choice: the row that was being connected lets go', async () => {
  const list = (listPicks: number) => <ChatModels target={target} computer="atlas" realm="global" label="Model" value={providers.FREE} onPick={() => undefined} onConnected={() => undefined} all={<p>The whole list</p>} listPicks={listPicks} />;
  const view = render(list(0));
  await userEvent.click(screen.getByRole('radio', { name: /^Claude/ }));
  expect(await screen.findByLabelText(/API key/)).toBeInTheDocument();
  view.rerender(list(1));
  expect(screen.queryByLabelText(/API key/)).toBeNull();
  expect(screen.getByRole('radio', { name: /^Hoody Free/ })).toBeChecked();
});

it('"More models" adds the whole list under the rows, which stay', async () => {
  draw();
  expect(screen.queryByText('The whole list')).toBeNull();
  await userEvent.click(screen.getByRole('button', { name: pick['row.more'] }));
  expect(screen.getByText('The whole list')).toBeInTheDocument();
  expect(screen.getByRole('radio', { name: /^Claude/ })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: pick['row.more'] })).toBeNull();
});

it('"More models" takes nothing away: a key half typed stays in its field', async () => {
  draw();
  await userEvent.click(screen.getByRole('radio', { name: /^Claude/ }));
  await userEvent.type(await screen.findByLabelText(/API key/), 'half');
  await userEvent.click(screen.getByRole('button', { name: pick['row.more'] }));
  expect(screen.getByText('The whole list')).toBeInTheDocument();
  expect(screen.getByLabelText(/API key/)).toHaveValue('half');
});

it('the whole list is there at once where it says why the models could not be read', () => {
  draw({ allOpen: true });
  expect(screen.getByText('The whole list')).toBeInTheDocument();
});
