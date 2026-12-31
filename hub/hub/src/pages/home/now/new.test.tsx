// Vitest: "New" on the overview is the page's main button and holds the shell's one list of what can be made here, each with its own way.
import { expect, it } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { shortHelp } from '@kit/overlays/Menu.model';
// eslint-disable-next-line no-restricted-imports -- the list and its words are the shell's
import words from '@shell/areas.strings.en.json';
import page from '../page';
import '../testWaits';

const MADE = ['chat', 'bot', 'workflow', 'schedule', 'feed', 'role'] as const;
const WAY: Readonly<Record<(typeof MADE)[number], RegExp>> = {
  chat: /\/ai\/new$/, bot: /\/ai\/new\?make=bot$/, workflow: /\/ai\/auto\/workflows\?win=new-workflow$/, schedule: /\/schedules\?edit=new$/, feed: /\/feed\?begin=1$/, role: /\/ai\/agents\?new=1$/,
};

it('it opens the list: a chat and a Bot first, every entry a link to its own place', async () => {
  await renderPage(page, { state: 'attention' });
  await userEvent.click(await screen.findByRole('button', { name: words.newMachine }));
  const menu = await screen.findByRole('menu');
  const rows = within(menu).getAllByRole('menuitem');
  expect(rows).toHaveLength(MADE.length);
  MADE.forEach((id, i) => {
    expect(rows[i]!.textContent, id).toContain(words[`make.${id}`]);
    expect(rows[i]!.getAttribute('href') ?? rows[i]!.querySelector('a')?.getAttribute('href'), id).toMatch(WAY[id]);
  });
});

it('there is one button for it, and no New Bot beside it', async () => {
  await renderPage(page, { state: 'attention' });
  await waitFor(() => expect(screen.getAllByRole('button', { name: words.newMachine })).toHaveLength(1));
  expect(screen.queryByRole('link', { name: words['make.bot'] })).toBeNull();
});

const ALL = import.meta.glob<Record<string, string>>('../../../shell/areas.strings.*.json', { eager: true, import: 'default' });
it.each(Object.keys(ALL).map((file) => [/strings\.(.+)\.json$/.exec(file)![1]!, ALL[file]!] as const))('%s: what is said of each fits in one line under its name', (_, said) => {
  for (const id of MADE) {
    const line = said[`make.${id}.says`];
    expect(line, id).toBeTruthy();
    expect(shortHelp(line!), `${id}: ${line}`).toEqual({ line, more: false });
  }
});
