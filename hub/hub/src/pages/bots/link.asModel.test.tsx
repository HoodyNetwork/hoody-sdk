// Vitest: "As a model" on the Link tab. The two base URLs end as each kind of app wants them (the most common mistake), every value has
// its own Copy, no settings file holds a key, and the card's own address has no Copy, as it is the wrong one for most apps.
import { renderPage, screen, userEvent, within } from '@app/testing';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { linkCard } from './linkUse.testing';
import page from './page';
import { appFile, MODEL_APPS, modelBase, type ModelApp } from './parts/link/asModel';
import w from './parts/link/asModel.strings.en.json';
import linkWords from './parts/link/Link.strings.en.json';
import strings from './strings.en.json';

beforeAll(async () => {
  await import('./view');
}, 30000);

const CHIEF = 'c-atlas~a1b2c3d4e5f60718293a4b5c~chief';
const BOT_URL = 'https://atlas-blog-bot.hoody.bot/';

describe('the settings of each app', () => {
  it('OpenAI ends in /v1, Anthropic does not; no plain https address gives none', () => {
    expect(modelBase(BOT_URL, 'openai')).toBe('https://atlas-blog-bot.hoody.bot/v1');
    expect(modelBase(BOT_URL, 'anthropic')).toBe('https://atlas-blog-bot.hoody.bot');
    expect(modelBase('http://nope', 'openai')).toBe('');
  });

  it.each(MODEL_APPS.filter((a) => a.id !== 'webui'))('$name: its own kind of address, the model, and only the name of the key', ({ id, door }) => {
    const { code } = appFile(id as Exclude<ModelApp, 'webui'>, BOT_URL, 'atlas-blog-bot', 'Atlas "blog"');
    expect(code.match(/https:\/\/atlas-blog-bot\.hoody\.bot[^\s"]*/g)).toEqual([modelBase(BOT_URL, door)]);
    expect(code).toContain('HOODY_BOT_KEY');
    expect(code).not.toMatch(/hbk_/);
  });

  it('OpenCode: valid JSON, also with quotes in the Bot\'s name', () => {
    const o = JSON.parse(appFile('opencode', BOT_URL, 'atlas-blog-bot', 'Atlas "blog"').code) as { model: string; provider: { hoody: { models: Record<string, { name: string }> } } };
    expect(o.model).toBe('hoody/atlas-blog-bot');
    expect(o.provider.hoody.models['atlas-blog-bot']!.name).toBe('Atlas "blog"');
  });
});

describe('the card', () => {
  const open = async () => {
    await renderPage(page, { path: `/bots?sel=${encodeURIComponent(CHIEF)}&tab=link` });
    const card = within(await linkCard());
    await userEvent.click(card.getByRole('radio', { name: w.name }));
    return card;
  };

  it('two addresses and their models, each copied whole; the address over them has no Copy', async () => {
    const card = await open();
    const write = vi.spyOn(navigator.clipboard, 'writeText');
    for (const [door, end] of [['openai', '/v1'], ['anthropic', '']] as const) {
      const kind = strings[`addr.kind.${door}`];
      const one = within(card.getByRole('region', { name: kind }));
      await userEvent.click(one.getByRole('button', { name: w.copyBase.replace('{{kind}}', kind) }));
      expect(write).toHaveBeenLastCalledWith(expect.stringMatching(new RegExp(`^https://[a-z-]+\\.hoody\\.bot${end}$`)));
      await userEvent.click(one.getByRole('button', { name: w.copyModel.replace('{{kind}}', kind) }));
      expect(write).toHaveBeenLastCalledWith(expect.stringMatching(/^[a-z-]+$/));
    }
    expect(card.queryByRole('button', { name: linkWords.copy })).toBeNull();
  });

  it('a long settings file shows its start, Show all the rest, and Copy takes the whole at once', async () => {
    const card = await open();
    const write = vi.spyOn(navigator.clipboard, 'writeText');
    const whole = (await import('./parts/link/asModel')).appFile('opencode', BOT_URL, 'atlas-blog-bot', 'x').code.split('\n').length;
    const lines = () => card.getByRole('region', { name: 'OpenCode' }).textContent!;
    expect(lines()).not.toContain('"models"');
    await userEvent.click(card.getByRole('button', { name: w.copyFile.replace('{{app}}', 'OpenCode') }));
    expect((write.mock.lastCall![0] as string).split('\n')).toHaveLength(whole);
    await userEvent.click(card.getByRole('button', { name: w.all }));
    expect(lines()).toContain('"models"');
    expect(card.getByRole('button', { name: w.less })).toBeInTheDocument();
  });

  it('each app shows its settings, Open WebUI its steps, and New key opens the window', async () => {
    const card = await open();
    await userEvent.click(card.getByRole('radio', { name: 'Hermes' }));
    expect(card.getByText(w.file.replace('{{file}}', '~/.hermes/config.yaml'))).toBeInTheDocument();
    await userEvent.click(card.getByRole('radio', { name: 'Open WebUI' }));
    expect(card.getByRole('group', { name: w['webui.steps'] })).toBeInTheDocument();
    await userEvent.click(card.getByRole('button', { name: w['key.newFor'] }));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
  });
});
