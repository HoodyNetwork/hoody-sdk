// The Hoody AI explainer: the `?` opens the base URL of the Hub's platform, the `computer-` key rule and a first request
// with the free model; the host follows the platform; a switch row keeps "Hoody AI" as its name with the `?` beside it.
import { SettingSwitch } from '@kit';
import { providers } from '@core';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import strings from '../strings.en.json';
import { CreateAiHelp, HoodyAiExplainer, HoodyAiHelp, HoodyAiTip } from './HoodyAiHelp';
import { hoodyAiBaseUrl, hoodyAiCurl, hoodyAiHost } from './HoodyAiHelp.pure';

afterEach(cleanup);

const HELP = strings['hoodyai.help'];

describe('hoodyAiHost', () => {
  it.each([
    ['api.hoody.com', 'ai.hoody.com'],
    ['api.sub.hoody.com', 'ai.hoody.com'],
    ['API.HOODY.COM', 'ai.hoody.com'],
    ['api.example.org', 'ai.hoody.com'],
    ['api.evilhoody.com', 'ai.hoody.com'],
    ['hoody.com', 'ai.hoody.com'],
    ['', 'ai.hoody.com'],
  ])('%s gives %s', (api, host) => {
    expect(hoodyAiHost({ api })).toBe(host);
  });

  it('the base URL is the OpenAI-compatible /api/v1 of that host', () => {
    expect(hoodyAiBaseUrl({ api: 'api.hoody.com' })).toBe('https://ai.hoody.com/api/v1');
  });

  it('the example posts to chat/completions with a computer- key and the free model', () => {
    const curl = hoodyAiCurl('https://ai.hoody.com/api/v1', providers.FREE);
    expect(curl).toContain('curl https://ai.hoody.com/api/v1/chat/completions');
    expect(curl).toContain('-H "Authorization: Bearer computer-dev"');
    expect(curl).toContain('-H "Content-Type: application/json"');
    expect(curl).toContain('"model": "hoody-ai/hoody-free"');
    // The body is valid JSON.
    const body = /-d '(.*)'$/.exec(curl)?.[1] ?? '';
    expect(JSON.parse(body)).toEqual({ model: 'hoody-ai/hoody-free', messages: [{ role: 'user', content: 'Say hello' }] });
  });
});

describe('HoodyAiHelp', () => {
  it('the ? opens the base URL, the computer- rule and the example', async () => {
    const user = userEvent.setup();
    render(<HoodyAiHelp />);
    await user.click(screen.getByRole('button', { name: HELP }));
    const pop = await screen.findByRole('dialog', { name: HELP });
    expect(within(pop).getByRole('heading', { name: strings['hoodyai.title'] })).toBeTruthy();
    const text = pop.textContent ?? '';
    expect(text).toContain('https://ai.hoody.com/api/v1');
    expect(text).toContain('any key starting with computer-, such as computer-dev');
    expect(text).toContain('Authorization: Bearer computer-dev');
    expect(text).toContain('hoody-ai/hoody-free');
    expect(text).toContain(strings['hoodyai.where']);
  });

  it('the create drawer keeps the endpoint, key rule and example in a shorter popover', async () => {
    const user = userEvent.setup();
    render(<CreateAiHelp />);
    await user.click(screen.getByRole('button', { name: HELP }));
    const pop = await screen.findByRole('dialog', { name: HELP });
    expect(pop.textContent).toContain(strings['create.aiBase']);
    expect(pop.textContent).toContain('https://ai.hoody.com/api/v1');
    expect(pop.textContent).toContain('Authorization: Bearer computer-dev');
    expect(pop.textContent).toContain('hoody-ai/hoody-free');
  });

  it('beside a switch: the switch keeps the label as its name, the ? is its own button', () => {
    render(<SettingSwitch label="Hoody AI" help="Programs on it can call Hoody AI." info={<HoodyAiHelp />} isSelected onChange={() => {}} />);
    expect(screen.getByRole('switch', { name: 'Hoody AI' })).toBeTruthy();
    expect(screen.getByRole('button', { name: HELP })).toBeTruthy();
  });

  it('in the Settings card: pointing at the ? says what it is, and its one step opens the explainer', async () => {
    const user = userEvent.setup();
    render(<HoodyAiTip about="Hoody AI" text={strings['feat.ai.help']} />);
    await user.hover(screen.getByRole('button', { name: 'About Hoody AI' }));
    expect(await screen.findByText(strings['feat.ai.help'])).toBeTruthy();
    expect(screen.queryByText('https://ai.hoody.com/api/v1')).toBeNull();
    await user.click(screen.getByRole('button', { name: strings['hoodyai.how'] }));
    const pop = await screen.findByRole('dialog', { name: HELP });
    expect(pop.textContent).toContain('https://ai.hoody.com/api/v1');
    expect(pop.textContent).toContain(strings['hoodyai.where']);
  });

  it('the in-page form shows the same words', () => {
    render(<HoodyAiExplainer />);
    expect(document.body.textContent).toContain(strings['hoodyai.what']);
  });
});
