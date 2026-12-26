// Settings > Helpers, what a helper may work as: says what an agent is to this Bot, leads to the Agents page (unsaved changes ask
// first), says in a tip which agent is the default and whose model counts, shows what each agent is good for, and never offers one
// Hoody refuses for a helper.
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { act, configure, fireEvent, render, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { setTarget } from '@core/ctx';
import { links as ai } from '../../ai/links';
import type { HelperAgents as Agents } from '../data';
import page from '../page';
import strings from '../strings.en.json';
import { HelperAgents } from './HelperModels';
import words from './HelperAgents.strings.en.json';

const LISTED = [
  { name: 'general', model: '', description: 'The everyday working agent' },
  { name: 'writer', model: '' },
  { name: 'freehand', model: '', description: 'Draws', productOwned: true },
  { name: 'github-installer', model: '', productOwned: true },
  { name: 'hub-designer', model: '', productOwned: true },
  { name: 'script-writer', model: '', productOwned: true },
];
const agents: Agents = { helperModel: '', botModel: '', agents: LISTED };
const onPicked = vi.fn();
function Held({ any = false, picked = [] as string[], list = agents as Agents | null, elsewhere = false }) {
  const [ids, setIds] = useState<readonly string[]>(picked);
  return <HelperAgents agents={list} anyAgent={any} onAnyAgent={() => undefined} picked={ids} onPicked={(x) => { onPicked(x); setIds(x); }} elsewhere={elsewhere} disabled={false} />;
}
const group = () => screen.getByRole('group', { name: strings['agents.label'] });
const offered = () => within(group()).getAllByRole('checkbox');

describe('the agents a helper may work as', () => {
  it('says in one sentence what an agent is to this Bot, with the way to the list of them; no promise about its model', () => {
    render(<Held any />);
    expect(screen.getByRole('switch', { name: new RegExp(strings['agents.any']) })).toBeChecked();
    expect(screen.getByText(new RegExp(words.what.replace(/[.?]/g, '\\$&')))).toBeInTheDocument();
    expect(screen.getByRole('link', { name: words.see }).getAttribute('href')).toMatch(new RegExp(`${ai.agents}$`));
    expect(screen.queryByText(/the helper uses that one/)).toBeNull();
    expect(screen.queryByRole('group', { name: strings['agents.label'] })).toBeNull();
  });

  it('a Bot on another computer or realm gets no link: the AI page would list the shown one\'s agents', () => {
    render(<Held any elsewhere />);
    expect(screen.queryByRole('link', { name: words.see })).toBeNull();
  });

  it.each([true, false])('whose model counts is one press away: the helpers\' own choice wins over an agent\'s (any agent: %s)', async (any) => {
    render(<Held any={any} />);
    await userEvent.click(screen.getByRole('button', { name: `About ${strings['agents.any']}` }));
    expect(screen.getByRole('dialog').textContent).toContain(words.model);
    expect(words.model).toBe('A model chosen for the helpers wins over an agent\'s own.');
  });

  it('where agents are picked, which one a helper works as by itself is one press away', async () => {
    render(<Held />);
    await userEvent.click(screen.getByRole('button', { name: `About ${strings['agents.label']}` }));
    expect(screen.getByRole('dialog').textContent).toContain(words.default);
  });

  it('each agent shows what it is good for; the ones Hoody refuses for a helper are not offered, script-writer is', () => {
    render(<Held />);
    for (const name of [/^general/, /^writer/, /^script-writer/]) expect(within(group()).getByRole('checkbox', { name })).toBeInTheDocument();
    expect(within(group()).getByText('The everyday working agent')).toBeInTheDocument();
    for (const never of ['freehand', 'github-installer', 'hub-designer']) expect(within(group()).queryByText(never), never).toBeNull();
    expect(offered()).toHaveLength(3);
  });

  it('one already picked stays, ticked: a refused one, and one the realm no longer lists; untick takes it away', async () => {
    onPicked.mockClear();
    render(<Held picked={['freehand', 'gone-one', 'writer']} />);
    for (const kept of [/freehand/, /gone-one/]) expect(within(group()).getByRole('checkbox', { name: kept })).toBeChecked();
    expect(within(group()).queryByText('hub-designer')).toBeNull();
    await userEvent.click(within(group()).getByRole('checkbox', { name: /freehand/ }));
    expect(onPicked).toHaveBeenLastCalledWith(['gone-one', 'writer']);
  });

  it('a list that could not be read keeps what is ticked and says so', () => {
    render(<Held list={null} picked={['writer']} />);
    expect(screen.getByText(strings['agents.readFailed'])).toBeInTheDocument();
    expect(within(group()).getByRole('checkbox', { name: /writer/ })).toBeChecked();
  });
});

describe('the way to the Agents page out of the settings drawer', () => {
  const SLOW = 120_000;
  configure({ asyncUtilTimeout: 60_000 });
  const open = async () => {
    const r = await renderPage(page, { state: 'idle', realm: 'all', path: '/bots?sel=c-atlas~a1b2c3d4e5f60718293a4b5c~chief&settings=workers' });
    const d = await screen.findByRole('dialog', {}, { timeout: 90_000 });
    // The link stands only while the top bar shows this Bot's own computer.
    act(() => setTarget({ project: { id: 'p-atlas' }, container: { id: 'c-atlas' } }));
    fireEvent.click(await within(d).findByRole('button', { name: new RegExp(`^${strings['experts.title']}`) }));
    return { r, d, link: await within(d).findByRole('link', { name: words.see }) };
  };

  it('with nothing changed it goes there', async () => {
    const { r, link } = await open();
    await userEvent.click(link);
    await waitFor(() => expect(r.router.state.location.pathname).toBe(ai.agents));
  }, SLOW);

  it('with an unsaved change it asks first, and staying keeps the drawer', async () => {
    const { r, d, link } = await open();
    fireEvent.click(within(d).getByRole('switch', { name: new RegExp(strings['agents.any']) }));
    await waitFor(() => expect(within(d).getByText(strings['agents.pickOne'])).toBeInTheDocument());
    await userEvent.click(link);
    expect(await screen.findByText('Discard changes?')).toBeInTheDocument();
    expect(r.router.state.location.pathname).toBe('/bots');
  }, SLOW);
});
