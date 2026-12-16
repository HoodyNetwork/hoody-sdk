// Vitest: a Bot's card has structure. Its head carries its mark, name, state and role;
// its quiet meta line carries where it lives (Computer, Realm, Model) and how to reach it
// (chat apps, public link as a mark and its word, or Hub only); its foot carries what the Bot is doing.
import { renderPage, screen, within } from '@app/testing';
import { beforeAll, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import page from './page';
import pane from './parts/pane.module.css';
import team from './parts/Team.module.css';
import strings from './strings.en.json';

beforeAll(async () => {
  await import('./view');
}, 30000);

const card = async (name: RegExp) => within(await screen.findByRole('table', { name: strings.title })).findByRole('row', { name });
const paneCss = readFileSync(join(import.meta.dirname, 'parts/pane.module.css'), 'utf8');
const teamCss = readFileSync(join(import.meta.dirname, 'parts/Team.module.css'), 'utf8');
const rule = (css: string, selector: string) => /\{([^}]*)\}/.exec(css.slice(css.indexOf(`\n${selector} {`)))?.[1]?.replace(/\s+/g, ' ').trim();

describe('a Bot card', () => {
  it('shows its facts in one quiet meta line: Computer, Realm, Model, in that order', async () => {
    await renderPage(page);
    const chief = await card(/Chief/);
    const meta = chief.querySelector(`.${team.meta}`) as HTMLElement;
    expect(meta).not.toBeNull();
    const parts = [...meta.children].map((x) => x.textContent?.trim() ?? '');
    // The computer: its server's flag, then exactly its name.
    expect(parts[0]).toMatch(/^\p{RI}{2}atlas$/u);
    expect(parts[1]).toBe(`${strings['col.realm']} Acme client`);
    expect(parts[2]).toMatch(new RegExp(`^${strings['col.model']} .+`));
    // The separators between the facts are drawn dots, not ' · ' in the text.
    expect(chief.textContent).not.toContain(' · ');
  });

  it('shows what it is for in the head and what the Bot is doing in the foot', async () => {
    await renderPage(page);
    const chief = await card(/Chief/);
    const role = chief.querySelector(`.${team.role}`) as HTMLElement;
    expect(role?.textContent).toMatch(/^Runs the team day/);
    const sentence = chief.querySelector(`.${team.sentence}`) as HTMLElement;
    expect(sentence?.textContent).toBe(strings['now.waiting']);
  });

  it('draws the ways to reach it in the meta row, with the public link as a mark and its word', async () => {
    await renderPage(page);
    const chief = await card(/Chief/);
    const link = within(chief).getByText(strings['reach.link']);
    expect(link.closest(`.${pane.reachLink}`)).not.toBeNull();
    expect(link.closest(`.${team.meta}`)).not.toBeNull();
    expect(rule(teamCss, '.meta')).toBe(
      'display: flex; flex-wrap: wrap; align-items: center; gap: var(--sp-1) 0; min-inline-size: 0; margin-inline-start: calc(-1 * var(--sp-4)); clip-path: inset(calc(-1 * var(--sp-2)) calc(-1 * var(--sp-2)) calc(-1 * var(--sp-2)) var(--sp-4)); color: var(--hx-muted); font: var(--t-small);',
    );
    expect(rule(paneCss, '.reachLink')).toBe('display: inline-flex; gap: var(--sp-1); align-items: center; white-space: nowrap;');
  });
});
