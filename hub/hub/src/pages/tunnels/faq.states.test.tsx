// Vitest: the Tunnels page says what it is for in every state of a running computer. The one-line intro
// is the subtitle, the questions are behind the "?" of every state (empty ones too), the empty states link to "What is a tunnel for?",
// and a computer with no tunnel program gets the way to its programs instead of a second Connect.
import { afterEach, describe, expect, it } from 'vitest';
import { interpolate } from '@kit';
import { renderPage, screen, userEvent } from '@app/testing';
import { answerLines } from '@kit/layouts/faq.testing';
import kitStrings from '@kit/strings.en.json';
import { links as computersLinks } from '../computers/links';
import page from './page';
import strings from './strings.en.json';

const intro = strings['lead.why'].replaceAll('{{name}}', 'atlas');
/** The "?" beside the page's title. */
const openQuestions = async () => userEvent.click(await screen.findByRole('button', { name: kitStrings['faq.title'] }));
// An open list is handed on to a page drawn anew at the same address within half a second (kit Faq), so to the next test too.
afterEach(async () => { await userEvent.keyboard('{Escape}'); });
const howLink = () => screen.findByRole('link', { name: strings['setup.intro.more'] });

describe('tunnels: what the page is for, in every state', () => {
  const states = [
    { state: 'not-installed', text: interpolate(strings['st.none'], { name: 'atlas' }) },
    { state: 'program-stopped', text: strings['ways.title'] },
    { state: 'idle', text: strings['ways.title'] },
    { state: 'program-unknown', text: interpolate(strings['st.unknown'], { name: 'atlas' }) },
    { state: 'daemon-error', text: strings['st.title.daemon'] },
  ] as const;
  for (const { state, text } of states) {
    it(`${state}: the intro and the questions are at the page's title`, async () => {
      await renderPage(page, { state });
      expect(await screen.findByText(text, { exact: false })).toBeInTheDocument();
      // The intro leads the subtitle (the idle state adds its summary after it).
      expect(document.body.textContent).toContain(intro);
      await openQuestions();
      expect(await screen.findByRole('button', { name: strings['faq.what.q'] })).toBeInTheDocument();
    });
  }

  it('the list keeps the questions and the sentence that says what the page is for', async () => {
    await renderPage(page);
    await screen.findByText('From 203.0.113.x');
    await openQuestions();
    expect(await screen.findByRole('button', { name: strings['faq.what.q'] })).toBeInTheDocument();
    expect(document.body.textContent).toContain(intro);
  });

  for (const state of ['not-installed', 'program-stopped', 'idle'] as const) {
    it(`${state}: the empty state links to "What is a tunnel for?"`, async () => {
      await renderPage(page, { state });
      expect(await howLink()).toHaveAttribute('href', expect.stringContaining('#faq-what'));
    });
  }

  it("no tunnel program: what it needs and the way to the computer's programs, never a Connect", async () => {
    await renderPage(page, { state: 'not-installed' });
    // One sentence after the other in the state's body.
    const none = interpolate(strings['st.none'], { name: 'atlas' });
    expect(await screen.findByText(`${none} ${strings['st.none.alt']}`)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: strings['st.openPrograms'] })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: strings['setup.open'] })).toBeNull();
    // Its destination: that computer's Programs tab.
    expect(computersLinks.programs('atlas.00a1')).toBe('/computers?sel=atlas.00a1&tab=programs');
  });

  it("a running program with nothing connected offers the two ways, no third Connect", async () => {
    await renderPage(page, { state: 'idle' });
    expect(await screen.findByRole('button', { name: strings['way.expose.go'] })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: strings['way.pull.go'] })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: strings['setup.open'] })).toBeNull();
  });

  it('the two-ways answer says when to publish and when to keep access private', () => {
    const lines = answerLines(strings['faq.twoWays.a']);
    expect(lines[0]).toBe('Publish a website, use private access for the rest.');
    expect(lines).toContain('Publish a website or WebSocket app: anyone with the address can open it, unless access settings say otherwise');
    expect(lines).toContain('Private access, such as for a database: only programs on the computer can reach it');
  });
});
