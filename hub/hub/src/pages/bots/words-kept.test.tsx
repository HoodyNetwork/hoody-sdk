// Vitest: the Bots page's forms (New Bot, a ready-made Bot, a link, a key, the link's settings, a chat app, a message about
// a task, a Bot's settings, the choice for the keys from before) ask before an address of this page without them takes
// what was typed or picked; an untouched one goes at once. With the list of models open, that address leads back to the
// form first. Another section of the settings asks nothing, a sent message closes without a question, and while a link is
// being made the page is free to leave.
import { afterEach, beforeAll, beforeEach, expect, it } from 'vitest';
import { asks, asksNothing, formGone, formOf, keepsWords, LONG, press, pressed, step, typed, WAIT } from '@app/testing.kept';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import pickStrings from '@kit/pickers/ModelPick.strings.en.json';
import page from './page';
import access from './parts/link/Access.strings.en.json';
import { forgetLeft } from './ready/left';
import strings from './strings.en.json';

beforeAll(async () => {
  await Promise.all([import('./view'), import('./ready/Ready'), import('./ready/AddDrawer')]);
}, 60_000);
beforeEach(() => forgetLeft());
afterEach(() => cleanup());

const CHIEF = `/bots?sel=${encodeURIComponent('c-atlas~a1b2c3d4e5f60718293a4b5c~chief')}`;
const LINK = `${CHIEF}&tab=link`;
const APPS = `${CHIEF}&tab=apps`;
const WORK = `${CHIEF}&tab=work`;
const READY = '/bots/ready/hoody/site-guard';
const SETTINGS = new RegExp(`^${strings['settings.title'].split('{{')[0]!.trim()}`);
const MESSAGE = new RegExp(`^${strings['task.msgTitle'].split('{{')[0]!.trim()}`);
const appName = typed(strings['chan.label']);

keepsWords(page, [
  { what: 'a new Bot', at: '/bots?drawer=new', without: '/bots', title: strings['newBot.title'], ...typed(strings['newBot.name'], 'quiet-heron', true) },
  {
    what: 'a ready-made Bot being added', at: `${READY}?drawer=add`, without: READY, title: /./, open: { state: 'claudeSignedIn' },
    ...typed(/^Which website should I watch\?/, 'shop.example'),
  },
  { what: 'a link for a Bot', at: `${CHIEF}&drawer=link`, without: CHIEF, title: strings['giveLink.title'], open: { state: 'noKeys' }, ...typed(strings['giveLink.labelField']) },
  { what: 'a new key', at: `${LINK}&drawer=key`, without: LINK, title: strings['keyForm.newTitle'], open: { state: 'idle' }, ...typed(strings['keyForm.name']) },
  { what: "the link's settings", at: `${LINK}&drawer=linkset`, without: LINK, title: strings['linkSet.title'], ...pressed('switch', new RegExp(`^${strings['giveLink.cors'].split(' (')[0]!}`)) },
  {
    what: 'a new chat app', at: `${APPS}&app=new`, without: APPS, title: /./, holds: appName.holds,
    fill: async (d) => {
      await userEvent.click(await within(d).findByRole('button', { name: strings['ui.next'] }, WAIT));
      await userEvent.click(await within(d).findByRole('button', { name: new RegExp(strings['chan.addFlow.options']) }, WAIT));
      await appName.fill(d);
    },
  },
  { what: 'a message about a task', at: `${WORK}&msg=sess-a1`, without: WORK, title: MESSAGE, ...typed(strings['task.msgLabel']) },
  { what: "a Bot's settings", at: `${CHIEF}&settings=behaviour`, without: CHIEF, title: SETTINGS, ...typed(strings['behaviour.instructions']) },
  {
    what: 'the choice for the keys from before', at: LINK, without: CHIEF, title: access['choose.title'], open: { state: 'oldKeys' },
    enter: () => press('button', access['old.choose']), ...pressed('checkbox', 'ci checks'),
  },
]);

it.each([
  {
    what: 'a new Bot', at: '/bots?drawer=new&initial=c-atlas', without: '/bots', form: strings['newBot.title'],
    more: pickStrings['row.more'], back: strings['newBot.model.back'], ...typed(strings['newBot.name'], 'quiet-heron', true),
  },
  {
    what: 'a ready-made Bot being added', at: `${READY}?drawer=add`, without: READY, form: /./,
    more: strings['newBot.model.changeName'], back: 'Back to the form', ...typed(/^Which website should I watch\?/, 'shop.example'),
  },
])('$what, half filled in with the list of models open: this page without the form goes back to the form, then it asks', LONG, async ({ at, without, form, more, back, fill, holds }) => {
  const r = await renderPage(page, { path: at });
  await fill(await formOf(form));
  const open = () => screen.findByRole('button', { name: more }, WAIT);
  await waitFor(async () => expect(await open()).not.toHaveAttribute('aria-disabled', 'true'), WAIT);
  await userEvent.click(await open());
  await screen.findByRole('button', { name: back }, WAIT);
  await step(r, without);
  await waitFor(() => expect(screen.queryByRole('button', { name: back })).toBeNull(), WAIT);
  asksNothing();
  await holds(await formOf(form));
  await step(r, without);
  await asks();
  await holds(await formOf(form));
});

it('another section of the settings asks nothing, and what was typed is still there on the way back', LONG, async () => {
  const words = typed(strings['behaviour.instructions']);
  const r = await renderPage(page, { path: `${CHIEF}&settings=behaviour` });
  const section = async (name: string) => userEvent.click((await within(await formOf(SETTINGS)).findAllByText(name, undefined, WAIT))[0]!);
  const shown = () => (r.router.state.location.search as Record<string, unknown>).settings;
  await words.fill(await formOf(SETTINGS));
  await section(strings['guard.title']);
  await waitFor(() => expect(shown()).toBe('guardrails'), WAIT);
  asksNothing();
  await section(strings['behaviour.title']);
  await waitFor(() => expect(shown()).toBe('behaviour'), WAIT);
  asksNothing();
  await words.holds(await formOf(SETTINGS));
});

it('a link that is made closes its form without a question', LONG, async () => {
  await renderPage(page, { state: 'noKeys', path: `${CHIEF}&drawer=link` });
  await typed(strings['giveLink.labelField'], 'front-desk-chief').fill(await formOf(strings['giveLink.title']));
  await userEvent.click(within(await formOf(strings['giveLink.title'])).getByRole('button', { name: strings['giveLink.create'] }));
  await formGone(strings['giveLink.title']);
  asksNothing();
  expect(screen.queryByRole('alertdialog')).toBeNull();
});
