// Vitest (New script): the first step while the agent can't build. The box and the examples stay, one notice says why with Try
// again, the one main button goes on with the code, and an idea is offered only while ideas can be set up.
import { cleanup, renderPage, screen, userEvent, waitFor } from '@app/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import page from './page';
import { clearDrafts } from './new/draft';
import { mintDraft } from './new/Flow';
import strings from './strings.en.json';

const SLOW = { timeout: 14_000 };
const PATH = '/scripts/new/aaaaaaaaaa';
const silent = strings['flow.what.agentSilent'].replace('{{computer}}', 'atlas');
const box = () => screen.getByRole<HTMLTextAreaElement>('textbox', { name: strings['flow.what.describe'] });

beforeEach(() => { clearDrafts(); mintDraft('aaaaaaaaaa'); });
afterEach(cleanup);

describe('New script while the agent does not answer', () => {
  it('says it once, offers Try again, and its one main button goes on with the code', async () => {
    const r = await renderPage(page, { state: 'agentSilent', path: PATH });
    expect(await screen.findAllByText(silent, undefined, SLOW)).toHaveLength(1);
    expect(screen.getByRole('button', { name: strings['flow.what.again'] })).toBeTruthy();
    expect(screen.queryByRole('button', { name: strings['flow.what.ideaCard'] })).toBeNull();
    expect(screen.queryByRole('button', { name: strings['flow.continue'] })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: strings['flow.what.writeCard'] }));
    await waitFor(() => expect(r.router.state.location.searchStr).toContain('step=where'), SLOW);
  });

  it('keeps the box, what is typed in it and the examples; the keys do not go on without the agent', async () => {
    const r = await renderPage(page, { state: 'agentSilent', path: PATH });
    await screen.findByText(silent, undefined, SLOW);
    await userEvent.type(box(), 'Count sign-ups{Control>}{Enter}{/Control}');
    expect(box().value).toBe('Count sign-ups');
    expect(r.router.state.location.searchStr).not.toContain('step=');
    await userEvent.click(screen.getByRole('button', { name: strings['new.ex.summary'] }));
    expect(box().value).toBe(`Count sign-ups\n\n${strings['new.ex.summary.fill']}`);
    expect(screen.getByRole('button', { name: strings['flow.what.moreExamples'] })).toBeTruthy();
  });

  it('the words are still there after the code was chosen and the person came back', async () => {
    const r = await renderPage(page, { state: 'agentSilent', path: PATH });
    await screen.findByText(silent, undefined, SLOW);
    await userEvent.type(box(), 'Count sign-ups');
    await userEvent.click(screen.getByRole('button', { name: strings['flow.what.writeCard'] }));
    await waitFor(() => expect(r.router.state.location.searchStr).toContain('step=where'), SLOW);
    r.router.history.back();
    await waitFor(() => expect(box().value).toBe('Count sign-ups'), SLOW);
  });

  it('with ideas still there, an idea is offered beside it, and Describe it leads back to the box', async () => {
    await renderPage(page, { state: 'aiDown', path: PATH });
    expect(await screen.findByText(silent, undefined, SLOW)).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: strings['flow.what.ideaCard'] }));
    expect(await screen.findByRole('radiogroup', { name: strings['new.pickIdea'] }, SLOW)).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: strings['flow.what.aiCard'] }));
    await waitFor(() => expect(box()).toBeEnabled(), SLOW);
  });
});
