// Vitest: the guide page's logic and interaction in every fixture state.
import { describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import {
  BOT_DOORS,
  CONNECT_DOORS,
  DOORS,
  currentSection,
  docsUrl,
  doorById,
  kitUrl,
  maskAddress,
  resolveDoor,
  stepSection,
  type GuideFacts,
  type SectionId,
} from './logic';
import page from './page';
import strings from './strings.en.json';

const computer = { id: '0a1b2c3d4e5f60718293a4b5', name: 'atlas', project: 'proj1', node: 'n12', state: 'running' as const, ssh: 'atlas.ssh.example.com' };
const facts: GuideFacts = { known: true, computer, domain: 'computers.hoody.com', botLabel: 'chief-3', docsBase: 'https://docs.example.com', realm: { name: 'R', all: false } };

describe('guide logic', () => {
  // The live Guide fills commands through resolveDoor: a fact that is missing or not a plain id or host label is a
  // placeholder, never a value in a command (this was fillTemplate's coverage, an unused helper since removed).
  it('fills a door only from valid facts: anything else is a placeholder', () => {
    const agent = (f: GuideFacts) => resolveDoor(doorById('cli'), f).find((l) => l.parts[0] === 'hoody agent ');
    expect(agent(facts)?.text).toBe('hoody agent 0a1b2c3d4e5f60718293a4b5');
    for (const id of ['x; rm -rf /', 'ab{c}', '']) {
      const l = agent({ ...facts, computer: { ...computer, id } });
      expect(l?.text).toBe('');
      expect(l?.parts).toEqual(['hoody agent ', { placeholder: 'computer' }]);
    }
    const models = (botLabel: string | null) => resolveDoor(doorById('models'), { ...facts, botLabel });
    expect(models('chief-3').some((l) => l.text.includes('chief-3'))).toBe(true);
    for (const bad of ['a.b/evil', 'Upper', null]) expect(models(bad).every((l) => l.text === '' && l.needs[0] === 'bot')).toBe(true);
  });

  it('resolves a door, saying what a missing line waits for', () => {
    const cli = resolveDoor(doorById('cli'), { ...facts, computer: null });
    // static lines stay whole; only the unknown part becomes a placeholder, and Copy waits for it
    expect(cli[0]?.text).toBe('curl -fsSL https://install.hoody.com | sh');
    const withHole = cli.filter((l) => l.needs.length > 0);
    expect(withHole.length).toBe(3);
    expect(withHole.every((l) => l.needs[0] === 'computer' && l.text === '')).toBe(true);
    expect(withHole[1]?.parts).toEqual(['hoody agent ', { placeholder: 'computer' }]);
    const models = resolveDoor(doorById('models'), { ...facts, botLabel: null });
    expect(models.every((l) => l.needs[0] === 'bot' && l.text === '')).toBe(true);
    expect(resolveDoor(doorById('ssh'), facts).map((l) => l.text)).toContain('ssh atlas.ssh.example.com');
    expect(resolveDoor(doorById('ssh'), { ...facts, computer: { ...computer, ssh: 'bad host!' } }).map((l) => l.text)).not.toContain('ssh bad host!');
  });

  it('has every door once, split between Connect and Bots', () => {
    const ids = DOORS.map((d) => d.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect([...CONNECT_DOORS, ...BOT_DOORS].sort()).toEqual([...ids].sort());
  });

  it('builds kit addresses and masks the computer id', () => {
    const url = kitUrl(facts, 'files', 1);
    expect(url).toBe('https://proj1-0a1b2c3d4e5f60718293a4b5-files-1.n12.computers.hoody.com');
    expect(maskAddress(url, [computer.id, computer.project])).toBe('https://proj1-0a1b…a4b5-files-1.n12.computers.hoody.com');
    expect(maskAddress(url, [computer.id, computer.project])).not.toContain(computer.id);
    expect(kitUrl({ computer: null, domain: 'x.com' }, 'files', 1)).toBe('');
  });

  it('accepts a documentation base only over https', () => {
    expect(docsUrl('https://docs.example.com/', '/kit/files/')).toBe('https://docs.example.com/kit/files/');
    expect(docsUrl('http://docs.example.com', '/kit/')).toBe('');
    expect(docsUrl('javascript:alert(1)', '/kit/')).toBe('');
    expect(docsUrl('https://docs.example.com', '/../x?y')).toBe('');
  });

  it('steps between sections and clamps at the ends', () => {
    const v: SectionId[] = ['ask', 'connect', 'keys'];
    expect(stepSection(v, undefined, 1)).toBe('ask');
    expect(stepSection(v, 'ask', 1)).toBe('connect');
    expect(stepSection(v, 'keys', 1)).toBe('keys');
    expect(stepSection(v, 'ask', -1)).toBe('ask');
    expect(stepSection([], 'ask', 1)).toBeUndefined();
  });

  it('picks the section at the reading line', () => {
    const order: SectionId[] = ['ask', 'connect', 'links'];
    expect(currentSection(new Map(), order)).toBe('ask');
    expect(currentSection(new Map([['ask', -400], ['connect', 40], ['links', 600]]), order)).toBe('connect');
    expect(currentSection(new Map([['ask', -900], ['connect', -300], ['links', -10]]), order)).toBe('links');
    expect(currentSection(new Map([['ask', -900], ['connect', -300], ['links', 500]]), order, 96, true)).toBe('links');
  });

  it('at the end of the scroll, a section a jump went to stays current (there is no scroll room under the last section)', () => {
    const order: SectionId[] = ['ask', 'connect', 'links'];
    const tops = new Map<SectionId, number>([['ask', -900], ['connect', 300], ['links', 500]]);
    expect(currentSection(tops, order, 96, true, false, 'connect')).toBe('connect');
    expect(currentSection(tops, order, 96, true, false, 'links')).toBe('links');
    expect(currentSection(tops, order, 96, true, false, undefined)).toBe('links');
    // Away from the end the reading line decides; the top of the scroll is still the first section.
    expect(currentSection(tops, order, 96, false, false, 'connect')).toBe('ask');
    expect(currentSection(tops, order, 96, true, true, 'connect')).toBe('ask');
  });
});

describe('guide page', () => {
  it('lists its parts under "Look it up", and Connect opens on its first way', async () => {
    await renderPage(page, { path: '/guide#lookup' });
    // The first render of a file loads the page cold: up to 30 s for it to appear (the cold load can be slow on a busy machine).
    const all = await screen.findByRole('list', { name: strings['sections.label'] }, { timeout: 30_000 });
    expect(within(all).getAllByRole('link').length).toBeGreaterThanOrEqual(9);
    await userEvent.click(within(all).getByRole('link', { name: strings['ix.connect'] }));
    expect(await screen.findByRole('heading', { level: 2, name: strings['connect.title'] })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: strings['door.ai'] })).toHaveTextContent('Connect to Hoody');
  }, 45_000);

  it('switches doors with the keyboard and shows the filled command', async () => {
    await renderPage(page, { path: '/guide?door=cli' });
    // The CLI door is shell-coloured, so a command spans several elements: read the panel's text.
    const panel = await screen.findByRole('region', { name: strings['door.cli'] });
    await waitFor(() => expect(panel.textContent).toMatch(/hoody agent login -c [0-9a-f]{4}…[0-9a-f]{4}/));
    expect(document.body.textContent).not.toMatch(/[0-9a-f]{24}/i);
    const door = screen.getAllByRole('button', { name: strings['door.cli'], pressed: true })[0];
    if (!door) throw new Error('no CLI door');
    door.focus();
    await userEvent.keyboard('{ArrowUp}');
    await waitFor(() => expect(screen.getAllByRole('button', { pressed: true })[0]).toHaveTextContent(strings['door.coding']));
  });

  it('never draws a full computer id in the address list', async () => {
    await renderPage(page, { path: '/guide#links' });
    await screen.findByRole('heading', { level: 2, name: strings['links.title'] });
    expect(document.body.textContent).not.toMatch(/[0-9a-f]{24}/i);
    expect((await screen.findAllByText(/[0-9a-f]{4}…[0-9a-f]{4}/, { selector: 'span' })).length).toBeGreaterThan(0);
  });

  it('says a line is not filled in when no computer is picked', async () => {
    await renderPage(page, { state: 'noComputer', path: '/guide?door=cli' });
    expect((await screen.findAllByRole('img', { name: 'Missing: computer' })).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('link', { name: strings['door.pickComputer'] }).length).toBeGreaterThan(0);
  });

  it('asks for a Bot when none exists', async () => {
    await renderPage(page, { path: '/guide?bdoor=models' });
    expect((await screen.findAllByRole('img', { name: 'Missing: bot' })).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('link', { name: strings['door.pickBot'] }).length).toBeGreaterThan(0);
  });

  it('shows "could not read" with a retry when facts fail, never "none"', async () => {
    await renderPage(page, { state: 'unknown' });
    expect((await screen.findAllByText(strings['rail.listUnread'])).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('button', { name: 'Try again' }).length).toBeGreaterThan(0);
  });

  it('lists no Topics part when no page contributes a topic', async () => {
    await renderPage(page, { path: '/guide#lookup' });
    const all = await screen.findByRole('list', { name: strings['sections.label'] });
    expect(within(all).getByRole('link', { name: strings['ix.connect'] })).toBeInTheDocument();
    expect(within(all).queryByRole('link', { name: strings['ix.topics'] })).toBeNull();
  });
});
