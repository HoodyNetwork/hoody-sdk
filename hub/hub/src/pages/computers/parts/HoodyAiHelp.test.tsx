// The Hoody AI explainer: the `?` opens the base URL of the Hub's platform, the `computer-` key rule and a first request
// with the free model; the host follows the platform; a switch row keeps "Hoody AI" as its name with the `?` beside
// it; and no word of it names the upstream provider.
import { SettingSwitch } from '@kit';
import { providers } from '@core';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import strings from '../strings.en.json';
import { CreateAiHelp, HoodyAiExplainer, HoodyAiHelp } from './HoodyAiHelp';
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
    expect(text).not.toMatch(/openrouter/i);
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

  it('the in-page form shows the same words', () => {
    render(<HoodyAiExplainer />);
    expect(document.body.textContent).toContain(strings['hoodyai.what']);
    expect(document.body.textContent).not.toMatch(/openrouter/i);
  });

  it('no string of it names the upstream provider', () => {
    // The API page's "Hoody AI endpoint" way, read from disk (a page imports another page's links.ts only).
    const apiStrings = JSON.parse(readFileSync(join(__dirname, '..', '..', 'api', 'strings.en.json'), 'utf8')) as Record<string, string>;
    const own = [
      ...Object.entries(strings).filter(([k]) => k.startsWith('hoodyai.')),
      ...Object.entries(apiStrings).filter(([k]) => k.startsWith('setup.ai') || k.startsWith('ai.')),
    ];
    expect(own.length).toBeGreaterThanOrEqual(10);
    for (const [, v] of own) expect(v).not.toMatch(/openrouter/i);
  });
});
