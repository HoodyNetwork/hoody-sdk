// Vitest: the API page's questions stand behind the "?" of its first screen, closed, and how to stop a key leads to the keys.
import { describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, within } from '@app/testing';
import { openAnswer, openQuestions } from '@kit/layouts/faq.testkit';
import { pageFaq } from './faq';
import page from './page';
import strings from './strings.en.json';

const { items } = pageFaq(((k: keyof typeof strings) => strings[k]) as never);

describe('API questions', () => {
  it('are questions with short answers, and at most one link each', () => {
    const of = (group: string) => items.filter((i) => i.group === group).map((i) => i.id);
    expect(items.map((i) => i.id)).toEqual(['find', 'sdk', 'cli', 'key', 'stop', 'inPage', 'refused', 'cost', 'tooMany', 'again']);
    expect(of(strings['faq.group.start'])).toEqual(['find', 'sdk', 'cli']);
    expect(of(strings['faq.group.keys'])).toEqual(['key', 'stop', 'inPage']);
    expect(of(strings['faq.group.trouble'])).toEqual(['refused', 'cost', 'tooMany', 'again']);
    for (const i of items) {
      expect(i.q.endsWith('?')).toBe(true);
      expect(i.a.length, i.id).toBeLessThanOrEqual(360);
      expect(i.a).not.toMatch(/<|\{\{|https?:/);
    }
  });

  it('stand behind the "?", the first one open; how to stop a key leads to Keys and tokens', async () => {
    await renderPage(page);
    await screen.findByRole('heading', { name: strings.nav, level: 1 });
    const panel = openQuestions();
    expect(openAnswer()).toBe(items[0]!.q);
    for (const i of items) expect(within(panel).getByRole('button', { name: i.q })).toBeInTheDocument();
    const stop = within(panel).getByRole('button', { name: strings['faq.stop.q'] });
    await userEvent.click(stop);
    expect(stop).toHaveAttribute('aria-expanded', 'true');
    expect(within(panel).getByRole('link', { name: strings['faq.stop.link'] }).getAttribute('href')).toContain('/keys');
  });
});
