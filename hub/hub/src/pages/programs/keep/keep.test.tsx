// Vitest: "Keep a program running" (?win=keep), through the real page: its address, what it asks for, and its one send.
// It keeps a program (programs/add) or runs one once (quick-start). Each send goes out once, held in core while its
// outcome is unknown: only a fresh list read proves it (a new program or temporary of the sent name, absent just
// before the send), and nothing sends it again meanwhile. A send that reached the computer closes the window and the
// page opens the new row. Refusals stay in the window with the computer's words. The list has no command, so Check
// never credits a send with a row someone else may have made.
// drawn: the window is a form with pictures; its cards, folds and choosers are drawn for the web
import { configure } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Core from '@core';
import type * as Kit from '@kit';
import { attemptFor, chooseComputer, fixtureWorld, heldAttempts, type FixtureRequest, type Target } from '@core';
import { resetAttempts } from '@core/attempts';
import { setTarget, snapshot } from '@core/ctx';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { pressOffline } from '@app/testing.offline';
import { links } from '../links';
import { opsStore } from '../parts/ops';
import page from '../page';
import run from '../run/strings.en.json';
import type { sandboxRoutes as SandboxRoutes } from '../sandbox/routes';
import np from '../sandbox/strings.en.json';
import keep from './strings.en.json';

type Ans = { status: number; body: unknown };
const w = vi.hoisted(() => ({
  extra: [] as Record<string, unknown>[],
  temps: [] as Record<string, unknown>[],
  adds: [] as { route: string; body: unknown }[],
  add: null as null | ((req: unknown) => Ans | Promise<Ans>),
  quick: null as null | ((req: unknown) => Ans | Promise<Ans>),
  toasts: [] as { title: string; tone?: string; body?: string; press?: () => void }[],
  refuseRead: false,
  /** While set, overview reads wait for it. */
  gate: null as null | Promise<void>,
}));

vi.mock('@kit', async (orig) => {
  const real = await orig<typeof Kit>();
  return { ...real, showToast: (c: Parameters<typeof real.showToast>[0]) => (w.toasts.push({ title: c.title, ...(c.tone ? { tone: c.tone } : {}), ...(c.body ? { body: c.body } : {}), ...(c.action ? { press: c.action.onAction } : {}) }), 'toast') };
});

vi.mock('@core', async (orig) => {
  const real = await orig<typeof Core>();
  return {
    ...real,
    bootFixtureCore: (o: Parameters<typeof real.bootFixtureCore>[0] = {}) => {
      // Imported here, at boot: data.ts, fixtures.ts and routes.ts import '@core' themselves.
      const rules = [
        real.reply(real.programRoutes.overview, async () => {
          const { many } = await import('../fixtures');
          if (w.gate) await w.gate;
          if (w.refuseRead) return real.answers.refused(503, 'daemon_paused');
          return real.answers.ok({ ...many, programs: [...many.programs, ...w.extra], temporary: [...(many.temporary ?? []), ...w.temps] });
        }),
      ];
      return real.bootFixtureCore({ ...o, rules: [...rules, ...addRules(real), ...(o.rules ?? [])] });
    },
  };
});

const stopped = (id: number, name: string) => ({ id, name, status: 'stopped', states_known: true, hoody_kit: false, instances: [] });
// The add and run-once answers: the test's own (w.add / w.quick), else accepted, and the new row joins the list.
function addRules(real: typeof Core) {
  return [
    real.reply(routesRef.add, async (req: FixtureRequest) => {
      const body = req.body as { name: string; command: string };
      w.adds.push({ route: 'add', body });
      if (w.add) return w.add(req);
      w.extra.push(stopped(21, body.name));
      return real.answers.ok({ success: true, program: { id: 21, name: body.name, command: body.command, environment: { SECRET_LOOKING: 'never-shown' } } });
    }),
    real.reply(routesRef.quickStart, async (req: FixtureRequest) => {
      const body = req.body as { name: string };
      w.adds.push({ route: 'quickStart', body });
      if (w.quick) return w.quick(req);
      w.temps.push({ temporary_id: 'quick_1791370000000_7', name: body.name, status: 'running' });
      return real.answers.ok({ success: true, temporary_id: 'quick_1791370000000_7', name: body.name, status: 'starting', created_at: '2026-10-25T08:00:00Z' });
    }),
  ];
}
// routes.ts is read once the module graph is up (the mock factory may not import it at the top).
const routesRef: typeof SandboxRoutes = await import('../sandbox/routes').then((m) => m.sandboxRoutes);

beforeEach(() => {
  opsStore.reset();
  // eslint-disable-next-line no-restricted-globals -- a held send persists in the browser's storage; each test starts with none
  localStorage.clear();
  resetAttempts();
  Object.assign(w, { extra: [], temps: [], adds: [], add: null, quick: null, toasts: [], refuseRead: false, gate: null });
});
afterEach(() => configure({ reactStrictMode: false }));

const SLOW = { timeout: 15000 };
const TITLE = np['np.title'];
const noAnswer = (): Ans => ({ status: 502, body: { error: 'BAD_GATEWAY' } });
const words = (key: keyof typeof np, vars: Record<string, string> = {}) => Object.entries(vars).reduce((s, [k, v]) => s.replaceAll(`{{${k}}}`, v), np[key]);

type Page = Awaited<ReturnType<typeof renderPage>>;
const search = (r: Page) => r.router.state.location.search as Record<string, unknown>;
const sel = (r: Page) => JSON.stringify(search(r));
const win = () => screen.findByRole('dialog', { name: TITLE }, SLOW);
const gone = () => waitFor(() => expect(screen.queryByRole('dialog', { name: TITLE })).toBeNull(), SLOW);
const go = (r: Page, href: string) => act(async () => { await r.router.navigate({ href } as never); });

async function open(path: string = links.newProgram) {
  const r = await renderPage(page, { state: 'many', path });
  return { r, dlg: await win() };
}
const field = (dlg: HTMLElement, name: string) => within(dlg).getByRole('textbox', { name });
const command = (dlg: HTMLElement) => field(dlg, np['np.command']);
const press = (dlg: HTMLElement, name: string) => userEvent.click(within(dlg).getByRole('button', { name }));
const pick = (dlg: HTMLElement, name: string) => userEvent.click(within(dlg).getByRole('radio', { name }));
const fold = (dlg: HTMLElement, name: string) => within(dlg).getByRole('button', { name: new RegExp(`^${name}`) });
async function unfold(dlg: HTMLElement, name: string) {
  if (fold(dlg, name).getAttribute('aria-expanded') !== 'true') await userEvent.click(fold(dlg, name));
}
/** The command alone names the program; a name of one's own stands under More settings. */
async function fill(dlg: HTMLElement, o: { name?: string; command?: string }) {
  if (o.command !== undefined) await userEvent.type(command(dlg), o.command);
  if (o.name === undefined) return;
  await unfold(dlg, keep.more);
  await userEvent.type(field(dlg, np['np.name']), o.name);
}
const bandOf = async (dlg: HTMLElement, text: string) => (await within(dlg).findByText(text)).closest('[role="alert"]') as HTMLElement;
const otherComputer = (): Target => {
  const t = snapshot().target as Target;
  return { ...t, container: { ...t.container, id: `${t.container.id}-other` } };
};
const wait = (ms: number) => act(async () => { await new Promise((z) => setTimeout(z, ms)); });

describe('Keep: its address', () => {
  it('links.newProgram opens it, and closing it takes the address out', async () => {
    expect(links.newProgram).toBe('/programs?win=keep');
    const { r } = await open();
    await userEvent.keyboard('{Escape}');
    await gone();
    expect(search(r).win).toBeUndefined();
  }, 30000);

  it('the address from before it (?new=1) opens it once, and that key is gone', async () => {
    const { r } = await open('/programs?new=1');
    await waitFor(() => expect(search(r)).toEqual({ win: 'keep' }));
    await userEvent.keyboard('{Escape}');
    await gone();
    await wait(200);
    expect(screen.queryByRole('dialog', { name: TITLE })).toBeNull();
  }, 30000);

  it('nothing opens without it; the link under the page’s field opens it', async () => {
    await renderPage(page, { state: 'many' });
    const link = await screen.findByRole('button', { name: new RegExp(`^(${run['run.command']}|${run['run.commandShort']})$`) }, SLOW);
    expect(screen.queryByRole('dialog', { name: TITLE })).toBeNull();
    await userEvent.click(link);
    expect(await win()).toBeInTheDocument();
  }, 30000);

  it('a command typed on the page comes along, never in the address', async () => {
    const user = userEvent.setup();
    const { router } = await renderPage(page, { state: 'many' });
    await user.type(await screen.findByRole('textbox', { name: run['run.label'] }, SLOW), 'node server.js --token abc');
    await user.click(await screen.findByText(run['way.command'], undefined, SLOW));
    expect(command(await win())).toHaveValue('node server.js --token abc');
    expect(JSON.stringify(router.state.location)).not.toMatch(/server\.js|token/);
  }, 30000);
});

describe('Keep: what it asks for', () => {
  it('only the command is needed: until then the button is off and says why', async () => {
    const { dlg } = await open();
    expect(within(dlg).getAllByText(keep.needCommand).length).toBeGreaterThan(0);
    expect(within(dlg).getByRole('button', { name: keep.start })).toHaveAttribute('aria-disabled', 'true');
    await press(dlg, keep.start);
    expect(w.adds).toEqual([]);
    await fill(dlg, { command: 'node server.js' });
    expect(within(dlg).getByRole('button', { name: keep.start })).not.toHaveAttribute('aria-disabled', 'true');
  });

  it('the one button says what each way to start does', async () => {
    const { dlg } = await open();
    await fill(dlg, { command: 'node server.js' });
    expect(within(dlg).getByRole('radio', { name: keep['when.always'] })).toBeChecked();
    for (const [way, button, foot] of [[keep['when.hand'], keep.save, keep.later], [keep['when.once'], keep.once, keep.result], [keep['when.always'], keep.start, keep.stop]] as const) {
      await pick(dlg, way);
      expect(within(dlg).getByRole('button', { name: button })).toBeInTheDocument();
      expect(within(dlg).getByText(foot)).toBeInTheDocument();
    }
  });

  it('an example writes its command and its port; the port goes once the command no longer names it', async () => {
    const { dlg } = await open();
    await pick(dlg, keep['ex.api']);
    expect(command(dlg)).toHaveValue('uvicorn main:app --host 0.0.0.0 --port 8000');
    expect(fold(dlg, keep.port)).toHaveTextContent('8000');
    await userEvent.clear(command(dlg));
    await userEvent.type(command(dlg), 'node server.js');
    expect(fold(dlg, keep.port)).toHaveTextContent(keep['port.none']);
  });

  it('Just once shows no port and no limits, and keeps the choice made for when it stops', async () => {
    const { dlg } = await open();
    await unfold(dlg, keep.stops);
    await pick(dlg, np['np.policy.true']);
    await pick(dlg, keep['when.once']);
    expect(fold(dlg, keep.stops)).toHaveTextContent(np['np.policy.true']);
    expect(within(dlg).queryByRole('button', { name: new RegExp(`^${keep.port}`) })).toBeNull();
    expect(within(dlg).getByRole('button', { name: new RegExp(`${keep.folder}$`) })).toBeEnabled();
    await unfold(dlg, keep.more);
    expect(fold(dlg, np['np.env'])).toHaveTextContent(keep['vars.none']);
    for (const part of [keep['sec.output'], keep['sec.started'], keep['sec.limits']]) expect(within(dlg).queryByText(part)).toBeNull();
  });

  it('Listening ports and When it stops are one segmented choice each, not a loose stack of radios', async () => {
    const { dlg } = await open();
    for (const [part, name] of [[keep.port, np['np.ports']], [keep.stops, np['np.policy']]] as const) {
      await unfold(dlg, part);
      const group = within(dlg).getByRole('radiogroup', { name });
      expect(group.querySelector('input[type="radio"]')).toBeNull();
      expect(within(group).getAllByRole('radio')).toHaveLength(3);
    }
    expect(within(dlg).getByRole('radio', { name: np['np.policy.unexpected'] })).toBeChecked();
    // The range note is the First port field's own help, no loose line.
    await pick(dlg, np['np.ports.range']);
    expect(field(dlg, np['np.rangeStart'])).toHaveAccessibleDescription(np['np.range.d']);
    expect(within(dlg).getAllByText(np['np.range.d'])).toHaveLength(1);
  });

  it('with no computer chosen it opens all the same and asks for one', async () => {
    await renderPage(page, { state: 'many', path: links.newProgram, computer: false });
    const dlg = await win();
    await fill(dlg, { command: 'node server.js' });
    expect(within(dlg).getAllByText(keep.needComputer).length).toBeGreaterThan(0);
    act(() => void chooseComputer(fixtureWorld.current));
    await waitFor(() => expect(within(dlg).queryByText(keep.needComputer)).toBeNull(), SLOW);
    expect(command(dlg)).toHaveValue('node server.js');
  }, 30000);
});

describe('Keep: closing it', () => {
  it('asks before typed words are lost, and is empty the next time', async () => {
    const { r, dlg } = await open();
    await fill(dlg, { command: 'node server.js' });
    await press(dlg, 'Cancel');
    expect(await screen.findByText('Discard changes?')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Discard' }));
    await gone();
    await go(r, links.newProgram);
    expect(command(await win())).toHaveValue('');
  }, 30000);
});

describe('Keep: another address of the same page', () => {
  it('asks before it takes typed words away, and one Discard lets it', async () => {
    const { r, dlg } = await open();
    await fill(dlg, { command: 'node server.js' });
    await act(async () => { void r.router.navigate({ href: '/programs' } as never); });
    expect(await screen.findByText('Discard changes?')).toBeInTheDocument();
    expect(command(dlg)).toHaveValue('node server.js');
    await userEvent.click(screen.getByRole('button', { name: 'Discard' }));
    await gone();
    expect(screen.queryByText('Discard changes?')).toBeNull();
  }, 30000);
});

describe('Keep: a command or name that is an app of this computer', () => {
  it('a command that starts an app says so under it, and one press opens the app instead', async () => {
    const { r, dlg } = await open();
    await fill(dlg, { command: '/usr/bin/firefox --kiosk' });
    const app = await within(dlg).findByRole('button', { name: 'Open Firefox' }, SLOW);
    expect(app.compareDocumentPosition(command(dlg)) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy();
    await userEvent.click(app);
    await waitFor(() => expect(r.router.state.location).toMatchObject({ pathname: '/apps', search: { app: expect.stringMatching(/^run:./) } }), SLOW);
    await gone();
    expect(screen.queryByText('Discard changes?')).toBeNull();
    expect(w.adds).toEqual([]);
  }, 60000);

  it('an ordinary command is left alone', async () => {
    const { dlg } = await open();
    await fill(dlg, { command: 'node server.js' });
    await wait(500);
    expect(within(dlg).queryByRole('button', { name: /^Open / })).toBeNull();
  }, 30000);
});

describe('Keep: its name', () => {
  it('is made from the command; one this computer has already gets a number', async () => {
    const { dlg } = await open();
    await fill(dlg, { command: 'web --port 80' });
    expect(fold(dlg, keep.more)).toHaveTextContent('web-2');
    await press(dlg, keep.start);
    await waitFor(() => expect(w.adds).toHaveLength(1));
    expect(w.adds[0]?.body).toMatchObject({ name: 'web-2', command: 'web --port 80' });
  });

  it('a typed name the list already shows is not sent; one press takes a free one', async () => {
    const { dlg } = await open();
    await fill(dlg, { name: 'web', command: 'node x.js' });
    await press(dlg, keep.start);
    expect(await within(dlg).findByText(words('np.out.taken', { name: 'web' }))).toBeInTheDocument();
    expect(w.adds).toEqual([]);
    expect(heldAttempts()).toEqual([]);
    await press(dlg, keep['name.use'].replace('{{name}}', 'web-2'));
    expect(field(dlg, np['np.name'])).toHaveValue('web-2');
    await press(dlg, keep.start);
    await waitFor(() => expect(w.adds).toHaveLength(1));
    expect(w.adds[0]?.body).toMatchObject({ name: 'web-2' });
  });
});

describe('Keep: the send', () => {
  it('adds once with exactly the form, closes, opens the new program; the answer never reaches the page', async () => {
    const { r, dlg } = await open();
    await fill(dlg, { name: 'my-app', command: 'node server.js' });
    await press(dlg, keep.start);
    await waitFor(() => expect(sel(r)).toContain('prog:21'));
    expect(w.adds).toEqual([{ route: 'add', body: { name: 'my-app', command: 'node server.js', user: 'user', autorestart: 'unexpected', boot: true } }]);
    await gone();
    expect(w.toasts).toContainEqual({ title: 'Added my-app.', tone: 'ok' });
    expect(document.body.textContent).not.toContain('never-shown');
    expect(heldAttempts()).toEqual([]);
  });

  it('When I say so saves it without a start at boot', async () => {
    const { dlg } = await open();
    await fill(dlg, { command: 'node server.js' });
    await pick(dlg, keep['when.hand']);
    await press(dlg, keep.save);
    await waitFor(() => expect(w.adds).toEqual([{ route: 'add', body: { name: 'server', command: 'node server.js', user: 'user', autorestart: 'unexpected', boot: false } }]));
  });

  it('a range goes as port_range with its flag', async () => {
    const { dlg } = await open();
    await fill(dlg, { command: 'node s.js' });
    await unfold(dlg, keep.port);
    await pick(dlg, np['np.ports.range']);
    await userEvent.type(field(dlg, np['np.rangeStart']), '8100');
    await userEvent.type(field(dlg, np['np.rangeEnd']), '8103');
    await userEvent.type(field(dlg, np['np.portParam']), '-p');
    expect(fold(dlg, keep.port)).toHaveTextContent('8100 to 8103');
    await press(dlg, keep.start);
    await waitFor(() => expect(w.adds).toHaveLength(1));
    expect(w.adds[0]?.body).toEqual({ name: 's', command: 'node s.js', user: 'user', autorestart: 'unexpected', boot: true, port_range: { start: 8100, end: 8103 }, port_param: '-p' });
  });

  it('a field with a problem in a closed fold: it opens, the field is marked and has the focus, nothing is sent', async () => {
    const { dlg } = await open();
    await fill(dlg, { name: 'bad name', command: 'x' });
    await userEvent.click(fold(dlg, keep.more));
    expect(within(dlg).queryByRole('textbox', { name: np['np.name'] })).toBeNull();
    await press(dlg, keep.start);
    expect(fold(dlg, keep.more)).toHaveAttribute('aria-expanded', 'true');
    expect(within(dlg).getByText(np['np.err.nameChars'])).toBeInTheDocument();
    expect(within(dlg).getByText(np['np.fixFirst'])).toBeInTheDocument();
    expect(field(dlg, np['np.name'])).toHaveFocus();
    expect(w.adds).toEqual([]);
  });

  it('explains a failed look at the list without sending or offering a second way to send', async () => {
    const { dlg } = await open();
    await fill(dlg, { command: 'node server.js' });
    w.refuseRead = true;
    await press(dlg, keep.start);
    expect((await within(dlg).findAllByText(/Nothing was sent/)).length).toBeGreaterThan(0);
    // The rejection's own sentence and its Details say why the check failed (the window's outcome line, kit Outcome).
    expect(within(dlg).getByRole('button', { name: 'Details' })).toBeTruthy();
    expect(within(dlg).queryByRole('button', { name: 'Try again' })).toBeNull();
    expect(w.adds).toEqual([]);
    w.refuseRead = false;
    await press(dlg, keep.start);
    await waitFor(() => expect(w.adds).toHaveLength(1));
  });

  it("a refusal stays in the window with the computer's words, and nothing is held", async () => {
    w.add = () => ({ status: 400, body: { success: false, error: 'User "user" does not exist on the system' } });
    const { dlg } = await open();
    await fill(dlg, { command: 'node server.js' });
    await press(dlg, keep.start);
    expect(await within(dlg).findByText(np['np.out.refused'])).toBeInTheDocument();
    expect(within(dlg).getByText('User "user" does not exist on the system')).toBeInTheDocument();
    expect(heldAttempts()).toEqual([]);
  });

  it("saved but not applied: the program exists, so its row opens; the computer's words stand behind Details", async () => {
    w.add = () => ({ status: 400, body: { success: false, error: 'program 33 saved but NOT applied: the process manager refused it' } });
    const { r, dlg } = await open();
    await fill(dlg, { command: 'my-app' });
    await press(dlg, keep.start);
    await waitFor(() => expect(sel(r)).toContain('prog:33'));
    const title = words('np.problem.keep', { name: 'my-app' });
    expect(w.toasts[0]).toMatchObject({ title, tone: 'warn' });
    expect(w.toasts[0]).not.toHaveProperty('body');
    w.toasts[0]!.press!();
    expect(w.toasts[1]).toMatchObject({ title, tone: 'warn', body: expect.stringContaining('the process manager refused it') });
    expect(heldAttempts()).toEqual([]);
  });

  it.each([keep.start, keep.once])('without a connection "%s" is refused at once, and nothing goes out when it is back', async (button) => {
    const { dlg } = await open();
    if (button === keep.once) await pick(dlg, keep['when.once']);
    await fill(dlg, { command: 'sleep 1' });
    const said = await pressOffline(() => press(dlg, button), () => within(dlg).queryAllByText(np['np.out.unchecked']).length);
    expect(w.adds).toEqual([]);
    expect(said).toBeGreaterThan(0);
  });

  it('under StrictMode a send settles: the window closes and the row opens', async () => {
    configure({ reactStrictMode: true });
    const { r, dlg } = await open();
    await fill(dlg, { command: 'my-app' });
    await press(dlg, keep.start);
    await waitFor(() => expect(sel(r)).toContain('prog:21'));
    await gone();
    expect(w.adds).toHaveLength(1);
  });
});

describe('Keep: an unknown outcome', () => {
  const HELD = words('np.held.keep', { name: 'my-app' });
  const FOUND = { title: words('np.found.keep', { name: 'my-app' }), tone: 'info' };
  async function unknown() {
    w.add = noAnswer;
    const { r, dlg } = await open();
    await fill(dlg, { command: 'my-app' });
    await press(dlg, keep.start);
    return { r, dlg, band: await bandOf(dlg, HELD) };
  }

  it('is held, never sent twice; Check proves it only once the list shows it, then opens it', async () => {
    const { r, dlg, band } = await unknown();
    expect(heldAttempts()).toHaveLength(1);
    expect(screen.queryByText(/didn't add/)).toBeNull();
    // The kit's band: its two controls, its one line, nothing bold.
    expect(within(band).getAllByRole('button').map((b) => b.textContent)).toEqual(['Check again', 'Stop tracking']);
    expect(band.querySelector('strong')).toBeNull();
    expect(band.querySelector('[data-held-note]')).toHaveTextContent(np['np.held.body']);

    // The form starts over; the same program typed again is refused before it leaves.
    expect(command(dlg)).toHaveValue('');
    await fill(dlg, { command: 'my-app' });
    await press(dlg, keep.start);
    expect(await within(dlg).findByText(words('np.out.held', { name: 'my-app' }))).toBeInTheDocument();
    expect(w.adds).toHaveLength(1);

    // Not in the list yet: still held, and what the check said takes the band's one line.
    await press(band, 'Check again');
    await waitFor(() => expect(band.querySelector('[data-held-note]')).toHaveTextContent(np['np.check.notYet']));
    expect(band.querySelectorAll('[data-held-note]')).toHaveLength(1);
    expect(heldAttempts()).toHaveLength(1);

    // A program of the name shows up: it may be this send's or another client's (the list cannot say), and no resend
    // can add a second one now. Check frees the hold and, with the form empty again, opens it, worded as found, never as
    // added.
    await userEvent.clear(command(dlg));
    w.extra.push(stopped(22, 'my-app'));
    await press(band, 'Check again');
    await waitFor(() => expect(sel(r)).toContain('prog:22'));
    expect(w.toasts).toEqual([FOUND]);
    expect(heldAttempts()).toEqual([]);
    expect(w.adds).toHaveLength(1);
  });

  it('a new program typed meanwhile stays when Check finds the earlier one: it is told and listed, and nothing opens', async () => {
    const { r, dlg, band } = await unknown();
    await fill(dlg, { name: 'second', command: 'node second.js' });
    w.extra.push(stopped(22, 'my-app'));
    await press(band, 'Check again');
    await waitFor(() => expect(w.toasts).toEqual([FOUND]));
    expect(heldAttempts()).toEqual([]);
    await waitFor(() => expect(screen.getAllByText('my-app').length).toBeGreaterThan(0));
    expect(screen.getByRole('dialog', { name: TITLE })).toBe(dlg);
    expect(field(dlg, np['np.name'])).toHaveValue('second');
    expect(command(dlg)).toHaveValue('node second.js');
    expect(sel(r)).not.toContain('prog:22');
    expect(w.adds).toHaveLength(1);
  });

  it('a form refused for an earlier send: once Check finds that one, "still has no answer" goes and what was typed stays', async () => {
    const { dlg, band } = await unknown();
    await fill(dlg, { command: 'my-app' });
    await press(dlg, keep.start);
    const refused = words('np.out.held', { name: 'my-app' });
    expect(await within(dlg).findByText(refused)).toBeInTheDocument();
    w.extra.push(stopped(22, 'my-app'));
    await press(band, 'Check again');
    await waitFor(() => expect(heldAttempts()).toEqual([]));
    await waitFor(() => expect(within(dlg).queryByText(refused)).toBeNull());
    expect(command(dlg)).toHaveValue('my-app');
    expect(w.adds).toHaveLength(1);
  });

  it('compares whole names: a long name the page shortens for display is still found', async () => {
    w.add = noAnswer;
    const long = `svc-${'a'.repeat(96)}`;
    const { r, dlg } = await open();
    await fill(dlg, { name: long, command: 'node s.js' });
    await press(dlg, keep.start);
    const band = await bandOf(dlg, words('np.held.keep', { name: long }));
    // Another program whose name is only a prefix of it proves nothing.
    w.extra.push(stopped(23, long.slice(0, 80)));
    await press(band, 'Check again');
    expect(await within(band).findByText(np['np.check.notYet'])).toBeInTheDocument();
    w.extra.push(stopped(24, long));
    await press(band, 'Check again');
    await waitFor(() => expect(sel(r)).toContain('prog:24'));
    expect(heldAttempts()).toEqual([]);
  });

  it.each([
    ['no text', { success: false }],
    ['only blanks', { success: false, error: ' \n ' }],
  ])('a 400 with %s may have saved it: held as unknown, never shown as refused', async (_n, body) => {
    w.add = () => ({ status: 400, body });
    const { dlg } = await open();
    await fill(dlg, { command: 'my-app' });
    await press(dlg, keep.start);
    expect(await within(dlg).findByText(HELD)).toBeInTheDocument();
    expect(within(dlg).queryByText(np['np.out.refused'])).toBeNull();
    expect(heldAttempts()).toHaveLength(1);
  });

  it('survives closing the window; Stop tracking asks first and only then stops', async () => {
    const { r } = await unknown();
    await userEvent.keyboard('{Escape}');
    await gone();
    await go(r, links.newProgram);
    const again = await win();
    await press(await bandOf(again, HELD), 'Stop tracking');
    const ask = await screen.findByRole('alertdialog', { name: np['np.dismissT'] });
    expect(heldAttempts()).toHaveLength(1);
    await press(ask, np['np.dismissGo']);
    await waitFor(() => expect(heldAttempts()).toEqual([]));
    expect(within(again).queryByText(HELD)).toBeNull();
  });

  it('a hold that moved since the question opened is not freed: it stays shown, with a line saying so', async () => {
    const { band } = await unknown();
    await press(band, 'Stop tracking');
    const ask = await screen.findByRole('alertdialog', { name: np['np.dismissT'] });
    // The stored record moves on (another tab's update) after the person was shown the question.
    const h = heldAttempts()[0]!;
    await act(async () => { expect(await attemptFor(h.id, h.by)!.update(h.meta, h.metaVersion)).toBe(true); });
    await press(ask, np['np.dismissGo']);
    // The window draws the band again: read it fresh.
    const now = async () => (await screen.findByText(HELD)).closest('[role="alert"]') as HTMLElement;
    await waitFor(async () => expect((await now()).querySelector('[data-held-note]')).toHaveTextContent(np['np.check.notStopped']));
    expect(heldAttempts().map((x) => x.id)).toEqual([h.id]);
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });
});

// The window has its own Computer field, so another computer keeps the window and what was typed.
describe('Keep: another computer meanwhile', () => {
  it('an answer that comes back after the switch is told, and opens nothing there; what was typed stays', async () => {
    let answer!: (a: Ans) => void;
    w.add = () => new Promise<Ans>((res) => (answer = res));
    const { r, dlg } = await open();
    await fill(dlg, { command: 'my-app' });
    await press(dlg, keep.start);
    await waitFor(() => expect(w.adds).toHaveLength(1));
    act(() => setTarget(otherComputer()));
    await act(async () => answer({ status: 200, body: { success: true, program: { id: 21, name: 'my-app', command: 'my-app' } } }));
    await waitFor(() => expect(w.toasts).toContainEqual({ title: 'Added my-app.', tone: 'ok' }));
    expect(sel(r)).not.toContain('prog:21');
    expect(command(await win())).toHaveValue('my-app');
  });

  it('the list read after an add opens the row only if the page is still on that computer', async () => {
    let release!: () => void;
    w.add = () => {
      w.gate = new Promise<void>((res) => (release = res));
      w.extra.push(stopped(21, 'my-app'));
      return { status: 200, body: { success: true, program: { id: 21, name: 'my-app', command: 'my-app' } } };
    };
    const { r, dlg } = await open();
    await fill(dlg, { command: 'my-app' });
    await press(dlg, keep.start);
    await waitFor(() => expect(w.toasts).toContainEqual({ title: 'Added my-app.', tone: 'ok' }));
    act(() => setTarget(otherComputer()));
    await act(async () => { w.gate = null; release(); });
    await wait(50);
    expect(sel(r)).not.toContain('prog:21');
  });

  it('a Check that lands after the switch is never lost (told, or the send stays held), keeps what was typed and opens nothing', async () => {
    w.add = noAnswer;
    const { r, dlg } = await open();
    await fill(dlg, { command: 'my-app' });
    await press(dlg, keep.start);
    const band = await bandOf(dlg, words('np.held.keep', { name: 'my-app' }));
    let release!: () => void;
    w.gate = new Promise<void>((res) => (release = res));
    w.extra.push(stopped(22, 'my-app'));
    await press(band, 'Check again');
    act(() => setTarget(otherComputer()));
    await fill(await win(), { command: 'draft-b' });
    await act(async () => { w.gate = null; release(); });
    await wait(300);
    // The page reads the new computer's list by then; a look at the old one's that was given up leaves the send held.
    if (heldAttempts().length === 0) expect(w.toasts).toContainEqual({ title: words('np.found.keep', { name: 'my-app' }), tone: 'info' });
    else expect(heldAttempts()).toHaveLength(1);
    expect(command(await win())).toHaveValue('draft-b');
    expect(sel(r)).not.toContain('prog:22');
  });

  it("a send still out on one computer never blocks the next computer's; that one goes out once, and a late unknown answer leaves its form alone", async () => {
    let answer!: (a: Ans) => void;
    w.add = () => new Promise<Ans>((res) => { if (w.adds.length === 1) answer = res; });
    const { dlg } = await open();
    await fill(dlg, { command: 'my-app' });
    await press(dlg, keep.start);
    await waitFor(() => expect(w.adds).toHaveLength(1));
    act(() => setTarget(otherComputer()));
    const b = await win();
    await waitFor(() => expect(command(b)).toBeEnabled());
    await userEvent.clear(command(b));
    await fill(b, { command: 'draft-b' });
    await act(async () => answer(noAnswer()));
    await waitFor(() => expect(heldAttempts().length).toBeGreaterThan(0));
    await wait(50);
    expect(command(b)).toHaveValue('draft-b');
    const start = within(b).getByRole('button', { name: keep.start });
    // Two presses in one tick: the second is this computer's own second send, and is refused at the press.
    await act(async () => { start.click(); start.click(); });
    await waitFor(() => expect(w.adds).toHaveLength(2));
    await wait(300);
    expect(w.adds.map((a) => (a.body as { name: string }).name)).toEqual(['my-app', 'draft-b']);
  });
});

describe('Keep: just once', () => {
  async function once(o: { name?: string; command: string }) {
    const { r, dlg } = await open();
    await pick(dlg, keep['when.once']);
    await fill(dlg, o);
    const before = sel(r);
    await press(dlg, keep.once);
    return { r, dlg, before };
  }
  const madeName = async () => {
    await waitFor(() => expect(w.adds).toHaveLength(1));
    return String((w.adds[0]?.body as { name: string }).name);
  };

  it('sends a quick-start with a made-up name, no ports or boot, and opens the temporary row', async () => {
    const { r } = await once({ command: 'python job.py' });
    await waitFor(() => expect(sel(r)).toContain('quick_1791370000000_7'));
    expect(w.adds).toHaveLength(1);
    const body = w.adds[0]?.body as Record<string, unknown>;
    expect(w.adds[0]?.route).toBe('quickStart');
    expect(body).toMatchObject({ command: 'python job.py', user: 'user', autorestart: 'false' });
    expect(String(body.name)).toMatch(/^run-once-[a-z0-9]+-[a-z0-9]{8,}$/);
    expect(Object.keys(body).sort()).toEqual(['autorestart', 'command', 'name', 'user']);
  });

  /** Just once with one variable, MODE; `value` is typed into it. */
  const onceWithVar = async (value: string) => {
    const { r, dlg } = await open();
    await fill(dlg, { command: 'python job.py' });
    await userEvent.click(within(dlg).getByRole('radio', { name: new RegExp(`^${keep['when.once']}`) }));
    await userEvent.click(within(dlg).getByRole('button', { name: new RegExp(`^${keep.more}`) }));
    await userEvent.click(within(dlg).getByRole('button', { name: new RegExp(`^${np['np.env']}`) }));
    await userEvent.click(within(dlg).getByRole('button', { name: np['np.envAdd'] }));
    await userEvent.type(within(dlg).getByRole('textbox', { name: words('np.envKey', { n: '1' }) }), 'MODE');
    await userEvent.type(within(dlg).getByLabelText(words('np.envValue', { n: '1' })), value);
    return { r, dlg };
  };

  it('takes variables too, and shows nothing that belongs to a kept program', async () => {
    const { dlg } = await onceWithVar('night');
    for (const part of [keep['sec.output'], keep['sec.started'], keep['sec.limits'], keep.note]) expect(within(dlg).queryByText(part)).toBeNull();
    expect(within(dlg).getByRole('button', { name: new RegExp(`${keep.folder}$`) })).toBeEnabled();
    await press(dlg, keep.once);
    await waitFor(() => expect(w.adds).toHaveLength(1));
    expect(w.adds[0]?.route).toBe('quickStart');
    expect(w.adds[0]?.body).toMatchObject({ command: 'python job.py', environment: { MODE: 'night' } });
    expect(Object.keys(w.adds[0]?.body as object).sort()).toEqual(['autorestart', 'command', 'environment', 'name', 'user']);
  });

  it('a refusal that holds a value is withheld, as for a kept program', async () => {
    w.quick = () => ({ status: 400, body: { success: false, error: 'environment MODE=tango-seven is not accepted' } });
    const { dlg } = await onceWithVar('tango-seven');
    await press(dlg, keep.once);
    expect(await within(dlg).findByText(np['np.out.withheld'], { exact: false })).toBeInTheDocument();
    expect(document.body.textContent).not.toContain('tango-seven');
  });

  it('a 2xx with no readable id whose row the list does not show: says so, and no row opens', async () => {
    w.quick = () => ({ status: 200, body: { success: true } });
    const { r } = await once({ name: 'job', command: 'python job.py' });
    await waitFor(() => expect(w.toasts).toContainEqual({ title: words('np.done.onceUnlisted', { name: 'job' }), tone: 'ok' }));
    expect(w.toasts.map((x) => x.title)).not.toContain('Added job.');
    expect(search(r).sel).toBeUndefined();
    expect(heldAttempts()).toEqual([]);
  });

  it.each([['empty', ''], ['blank', '   ']])('a 400 whose text is %s and names no row may have started it: held, never refused', async (_n, error) => {
    w.quick = () => ({ status: 400, body: { success: false, error } });
    const { dlg } = await once({ name: 'job', command: 'python job.py' });
    expect(await within(dlg).findByText(words('np.held.once', { name: 'job' }))).toBeInTheDocument();
    expect(heldAttempts()).toHaveLength(1);
  });

  it.each([['no words', ' '], ['a reason', 'Directory /nope does not exist']])('created but did not start (%s): its row opens with the warning', async (_n, error) => {
    w.quick = () => ({ status: 400, body: { success: false, error, temporary_id: 'quick_1791370000000_9' } });
    const { r } = await once({ name: 'job', command: 'python job.py' });
    await waitFor(() => expect(sel(r)).toContain('quick_1791370000000_9'));
    expect(w.toasts[0]).toMatchObject({ title: words('np.problem.once', { name: 'job' }), tone: 'warn' });
    expect(heldAttempts()).toEqual([]);
  });

  it('a name the person typed may be another run: listed, the send stays held', async () => {
    w.quick = noAnswer;
    const { r, dlg } = await once({ name: 'job', command: 'python job.py' });
    const band = await bandOf(dlg, words('np.held.once', { name: 'job' }));
    w.temps.push({ temporary_id: 'quick_1791370000000_8', name: 'job', status: 'running' });
    await press(band, 'Check again');
    expect(await within(band).findByText(words('np.check.listed', { name: 'job' }))).toBeInTheDocument();
    expect(heldAttempts()).toHaveLength(1);
    expect(sel(r)).not.toContain('quick_1791370000000_8');
    expect(w.toasts).toEqual([]);
  });

  it.each([
    ['failed', 'np.problem.once', 'warn'],
    ['stopped', 'np.found.onceUnknown', 'info'],
  ] as const)("a Hub-made name is this send's: Check opens it, and one listed as %s is never called started", async (status, key, tone) => {
    w.quick = noAnswer;
    const { r, dlg } = await once({ command: 'python job.py' });
    const made = await madeName();
    const band = await bandOf(dlg, words('np.held.once', { name: made }));
    w.temps.push({ temporary_id: 'quick_1791370000000_5', name: made, status });
    await press(band, 'Check again');
    await waitFor(() => expect(sel(r)).toContain('quick_1791370000000_5'));
    expect(w.toasts).toEqual([{ title: words(key, { name: made }), tone }]);
    expect(heldAttempts()).toEqual([]);
  });
});
