// Vitest: a topic another page contributes stands under that page's title, never a capitalised page id; its answer is
// closed until its question is pressed, or until the address names it.
import { describe, expect, it, vi } from 'vitest';
import { renderPage, screen, userEvent, within } from '@app/testing';
import page from './page';
import strings from './strings.en.json';

vi.mock('@kit', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  useContributions: () => ({
    widgets: [],
    guideTopics: [{ pageId: 'ai', pageTitle: 'Ask the agent', id: 'models', title: 'Pick a model', body: 'Models are listed in the picker.' }],
  }),
}));

describe('guide topics', () => {
  it('names the contributing page by its title', async () => {
    await renderPage(page, { path: '/guide#topics' });
    const topics = await screen.findByRole('region', { name: strings['topics.title'] });
    expect(within(topics).getByText('Ask the agent')).toBeInTheDocument();
    expect(within(topics).queryByText('Ai')).toBeNull();
  });

  it('opens an answer on press', async () => {
    await renderPage(page, { path: '/guide#topics' });
    const question = await screen.findByRole('button', { name: 'Pick a model' });
    expect(question).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(question);
    expect(question).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('Models are listed in the picker.')).toBeVisible();
  });

  it('a link to one topic opens it', async () => {
    await renderPage(page, { path: '/guide#guide-topic-ai-models' });
    expect(await screen.findByRole('button', { name: 'Pick a model' })).toHaveAttribute('aria-expanded', 'true');
    expect(document.getElementById('guide-topic-ai-models')).toContainElement(screen.getByText('Models are listed in the picker.'));
  });
});
