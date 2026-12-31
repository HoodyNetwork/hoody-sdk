// Vitest: what "Keep a program running" (?win=keep) may carry besides its command: a folder, a note, when a start counts,
// its output, its environment values, and a sandbox block (the Sandbox panel's own fields, one component, judged against the
// draft). Only what was set is sent; the Hub's checks are the daemon's and run before any send; a fold with a marked
// field opens; a daemon text holding an entered environment value is withheld, in the window and in a toast.
// drawn: the window is a form with pictures; its folds and choosers are drawn for the web
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Core from '@core';
import type * as Kit from '@kit';
import { bootFixtureCore, queryClient, type FixtureRequest, type Target } from '@core';
import { resetAttempts } from '@core/attempts';
import { resetChanges } from '@core/changes';
import { snapshot } from '@core/ctx';
import { makeT } from '@kit';
// eslint-disable-next-line no-restricted-imports -- a test harness (fixture core render, query provider), not page code
import { QueryClientProvider } from '@tanstack/react-query';
import { act, render, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
// eslint-disable-next-line no-restricted-imports -- the sample's own folders: what the chooser reads
import { failListingWhile } from '../../files/fixtures';
import { links } from '../links';
import type { Row as ProgramRow } from '../logic';
import { opsStore } from '../parts/ops';
import page from '../page';
import { sendAdd } from '../sandbox/add';
import { EMPTY_ADD } from '../sandbox/addform';
import { EMPTY_ADVANCED, draftFacts } from '../sandbox/advanced';
import { sandboxRulesFor } from '../sandbox/fixtures';
import { EMPTY_FORM, applyPreset, toBlock } from '../sandbox/form';
import type { sandboxRoutes as SandboxRoutes } from '../sandbox/routes';
import type * as FieldsModule from '../sandbox/SandboxFields';
import { SandboxPanel, resetSandboxNotesForTests } from '../sandbox/SandboxPanel';
import { statusSamples } from '../sandbox/samples';
import strings from '../sandbox/strings.en.json';
import folderWords from '../../../kit/pick/folder.strings.en.json';
import keep from './strings.en.json';

type Ans = { status: number; body: unknown };
const w = vi.hoisted(() => ({
  extra: [] as Record<string, unknown>[],
  adds: [] as { body: Record<string, unknown> }[],
  add: null as null | ((req: unknown) => Ans | Promise<Ans>),
  toasts: [] as { title: string; tone?: string; body?: string; press?: () => void }[],
  /** The props the window last gave SandboxFields (its handlers, reached directly past the held controls). */
  fields: null as null | { set: (k: 'maxPids') => (v: string) => void; onPreset: (p: 'noNetwork') => void },
}));

// Both windows render the one fields component: marked here, so each test can see whose fields it is.
vi.mock('../sandbox/SandboxFields', async (orig) => {
  const real = await orig<typeof FieldsModule>();
  const Marked = (p: Parameters<typeof real.SandboxFields>[0]) => {
    w.fields = p as unknown as NonNullable<typeof w.fields>;
    return <div data-sb-fields><real.SandboxFields {...p} /></div>;
  };
  return { ...real, SandboxFields: Marked };
});

vi.mock('@kit', async (orig) => {
  const real = await orig<typeof Kit>();
  return { ...real, showToast: (c: Parameters<typeof real.showToast>[0]) => (w.toasts.push({ title: c.title, ...(c.tone ? { tone: c.tone } : {}), ...(c.body ? { body: c.body } : {}), ...(c.action ? { press: c.action.onAction } : {}) }), 'toast') };
});

const made = (name: string) => ({ id: 21, name, status: 'stopped', states_known: true, hoody_kit: false, instances: [] });
vi.mock('@core', async (orig) => {
  const real = await orig<typeof Core>();
  return {
    ...real,
    bootFixtureCore: (o: Parameters<typeof real.bootFixtureCore>[0] = {}) => {
      const rules = [
        real.reply(real.programRoutes.overview, async () => {
          const { many } = await import('../fixtures');
          return real.answers.ok({ ...many, programs: [...many.programs, ...w.extra] });
        }),
        real.reply(routesRef.add, async (req: FixtureRequest) => {
          const body = req.body as { name: string; command: string };
          w.adds.push({ body });
          if (w.add) return w.add(req);
          w.extra.push(made(body.name));
          return real.answers.ok({ success: true, program: { id: 21, name: body.name, command: body.command } });
        }),
      ];
      return real.bootFixtureCore({ ...o, rules: [...rules, ...(o.rules ?? [])] });
    },
  };
});
// routes.ts is read once the module graph is up (the mock factory may not import it at the top).
const routesRef: typeof SandboxRoutes = await import('../sandbox/routes').then((m) => m.sandboxRoutes);

beforeEach(() => {
  opsStore.reset();
  // eslint-disable-next-line no-restricted-globals -- a held send persists in the browser's storage; each test starts with none
  localStorage.clear();
  resetAttempts();
  Object.assign(w, { extra: [], adds: [], add: null, toasts: [], fields: null });
});

const t = makeT(strings);
const TITLE = t('np.title');
const preset = (p: 'noNetwork' | 'limits') => t('sb.ed.applyPreset', { preset: t(`sb.ed.preset.${p}`) });

const [VARS, OUTPUT, STARTED, LIMITS] = [t('np.env'), keep['sec.output'], keep['sec.started'], keep['sec.limits']] as const;

const field = (dlg: HTMLElement, name: string) => within(dlg).getByRole('textbox', { name });
const press = (dlg: HTMLElement, name: string) => userEvent.click(within(dlg).getByRole('button', { name }));
const fold = (dlg: HTMLElement, name: string) => within(dlg).getByRole('button', { name: new RegExp(`^${name}`) });
const start = (dlg: HTMLElement) => press(dlg, keep.start);
const sent = async () => {
  await waitFor(() => expect(w.adds).toHaveLength(1));
  return w.adds[0]!.body;
};

/** The window with a command that names it my-app; `parts`: the folds to open inside More settings, null: that one stays closed. */
async function open(parts: string[] | null = []) {
  await renderPage(page, { state: 'many', path: links.newProgram });
  const dlg = await screen.findByRole('dialog', { name: TITLE }, { timeout: 15000 });
  await userEvent.type(field(dlg, t('np.command')), 'my-app');
  if (parts) for (const p of [keep.more, ...parts]) await userEvent.click(fold(dlg, p));
  return dlg;
}
/** The chooser's closed field: it reads its value first, then its name. */
const folderField = (dlg: HTMLElement) => within(dlg).getByRole('button', { name: new RegExp(`${keep.folder}$`) });
/** Goes to a folder in the chooser by its path, as a paste does. */
async function goTo(dlg: HTMLElement, path: string) {
  await userEvent.click(folderField(dlg));
  await userEvent.click(await screen.findByRole('combobox'));
  await userEvent.paste(path);
}
const chooser = (path: string) => screen.findByRole('button', { name: new RegExp(`^Choose .*${path}`) }, { timeout: 8000 });
/** Presses "Choose" for a folder typed by its path. The chooser stays when it has something to ask. */
async function ask(dlg: HTMLElement, path: string) {
  await goTo(dlg, path);
  const go = await chooser(path.split('/').at(-1)!);
  await waitFor(() => expect(go).toBeEnabled(), { timeout: 8000 });
  await userEvent.click(go);
}
/** Chooses a folder the computer gives no answer about: the chooser says so, and it is taken all the same.
 *  (A folder that is in the list closes the chooser at once: FolderPick.test.) */
async function choose(dlg: HTMLElement, path: string) {
  const stop = failListingWhile(path);
  await ask(dlg, path);
  await userEvent.click(await screen.findByRole('button', { name: folderWords.anyway }, { timeout: 8000 }));
  stop();
  await waitFor(() => expect(screen.queryByRole('combobox')).toBeNull(), { timeout: 8000 });
  expect(folderField(dlg)).toHaveTextContent(path);
}

describe('Keep: More settings', () => {
  it('is closed at first, and a plain add sends none of its fields', async () => {
    const dlg = await open(null);
    expect(fold(dlg, keep.more)).toHaveAttribute('aria-expanded', 'false');
    await start(dlg);
    const body = await sent();
    for (const k of ['description', 'directory', 'environment', 'delay_seconds', 'logs_enabled', 'log_max_bytes', 'log_backups', 'sandbox']) expect(body).not.toHaveProperty(k);
  });

  it('sends what was set, under the daemon names', async () => {
    const dlg = await open([OUTPUT, STARTED]);
    await userEvent.clear(field(dlg, keep.user));
    await userEvent.type(field(dlg, keep.user), 'root');
    await userEvent.type(field(dlg, keep.note), 'My API');
    await userEvent.type(field(dlg, t('np.startSecs')), '5');
    await userEvent.type(field(dlg, t('np.logSize')), '20');
    await userEvent.type(field(dlg, t('np.logBackups')), '3');
    await start(dlg);
    expect(await sent()).toMatchObject({ name: 'my-app', user: 'root', description: 'My API', delay_seconds: 5, log_max_bytes: 20 * 1048576, log_backups: 3 });
  });

  it('logs off sends logs_enabled false and hides the size fields', async () => {
    const dlg = await open([OUTPUT]);
    await userEvent.click(within(dlg).getByRole('switch', { name: t('np.logs') }));
    expect(within(dlg).queryByRole('textbox', { name: t('np.logSize') })).toBeNull();
    expect(fold(dlg, OUTPUT)).toHaveTextContent(keep['output.off']);
    await start(dlg);
    const body = await sent();
    expect(body.logs_enabled).toBe(false);
    expect(body).not.toHaveProperty('log_max_bytes');
  });

  it('a value the daemon would refuse stops the send, and both closed folds around it open to show it', async () => {
    const dlg = await open([STARTED]);
    // Letters do not go in; a number larger than the daemon keeps does.
    await userEvent.type(field(dlg, t('np.startSecs')), 'soon');
    expect(field(dlg, t('np.startSecs'))).toHaveValue('');
    await userEvent.type(field(dlg, t('np.startSecs')), '4294967296');
    await userEvent.click(fold(dlg, STARTED));
    await userEvent.click(fold(dlg, keep.more));
    expect(fold(dlg, keep.more)).toHaveAttribute('aria-expanded', 'false');
    await start(dlg);
    expect(fold(dlg, keep.more)).toHaveAttribute('aria-expanded', 'true');
    expect(within(dlg).getByText(t('np.err.number'))).toBeVisible();
    expect(field(dlg, t('np.startSecs'))).toHaveFocus();
    expect(w.adds).toHaveLength(0);
  });
});

describe('Keep: each rare group says what is set in it', () => {
  it('as it opens: no variables, output kept, a start counts after a second, no limits', async () => {
    const dlg = await open();
    for (const [part, answer] of [[VARS, keep['vars.none']], [OUTPUT, 'Kept, 5 MB a file'], [STARTED, 'After 1 s'], [LIMITS, keep['limits.none']]] as const) {
      expect(fold(dlg, part)).toHaveAttribute('aria-expanded', 'false');
      expect(fold(dlg, part)).toHaveTextContent(answer);
    }
  });

  it('and what was typed there', async () => {
    const dlg = await open([VARS, OUTPUT, STARTED, LIMITS]);
    await press(dlg, t('np.envAdd'));
    expect(fold(dlg, VARS)).toHaveTextContent('1 variable');
    await press(dlg, t('np.envAdd'));
    expect(fold(dlg, VARS)).toHaveTextContent('2 variables');
    await userEvent.type(field(dlg, t('np.logSize')), '0');
    expect(fold(dlg, OUTPUT)).toHaveTextContent(keep['output.all']);
    await userEvent.type(field(dlg, t('np.startSecs')), '5');
    expect(fold(dlg, STARTED)).toHaveTextContent('After 5 s');
    await press(dlg, preset('limits'));
    expect(fold(dlg, LIMITS)).toHaveTextContent(t('sb.ed.preset.limits'));
    await userEvent.clear(field(dlg, t('sb.ed.maxPids')));
    expect(fold(dlg, LIMITS)).toHaveTextContent(keep['limits.own']);
    // A port settles when a start counts, whatever the seconds say.
    await userEvent.click(fold(dlg, keep.port));
    await userEvent.click(within(dlg).getByRole('radio', { name: t('np.ports.one') }));
    expect(fold(dlg, STARTED)).toHaveTextContent(keep['started.port']);
  });
});

describe('Keep: its folder', () => {
  it('the account’s home folder is shown and not sent; a chosen one goes as directory and names the program', async () => {
    const dlg = await open(null);
    expect(folderField(dlg)).toHaveTextContent('/home/user');
    await choose(dlg, '/run/site');
    await start(dlg);
    expect(await sent()).toMatchObject({ directory: '/run/site',name: 'site', command: 'my-app' });
  });

  it('a folder the daemon refuses can’t be chosen, and the chooser says why', async () => {
    const dlg = await open(null);
    await goTo(dlg, '/srv/Übung');
    expect(await screen.findByText(keep['folder.refused'], undefined, { timeout: 8000 })).toBeInTheDocument();
    expect(await chooser('Übung')).toBeDisabled();
  });
});

describe('Keep: what it may use', () => {
  it('a preset sends the Sandbox panel block for the draft', async () => {
    const dlg = await open([LIMITS]);
    await press(dlg, preset('noNetwork'));
    expect(fold(dlg, LIMITS)).toHaveTextContent(t('sb.ed.preset.noNetwork'));
    await start(dlg);
    const facts = draftFacts({ ...EMPTY_ADD, name: 'my-app', command: 'my-app' }, EMPTY_ADVANCED);
    const block = toBlock(applyPreset(EMPTY_FORM, 'noNetwork', facts));
    expect(block).not.toBeNull();
    expect((await sent()).sandbox).toEqual(block);
  });

  it('runs as root: the daemon refuses a sandbox, so nothing is sent and the reason shows', async () => {
    const dlg = await open([LIMITS]);
    await userEvent.clear(field(dlg, keep.user));
    await userEvent.type(field(dlg, keep.user), 'root');
    await press(dlg, preset('limits'));
    await userEvent.click(fold(dlg, keep.more));
    await start(dlg);
    expect(fold(dlg, keep.more)).toHaveAttribute('aria-expanded', 'true');
    expect(within(dlg).getByText(t('sb.err.root'))).toBeVisible();
    expect(w.adds).toHaveLength(0);
  });

  it('a folder the sandbox refuses is marked where it stands', async () => {
    // The computer does not say whether this folder is there: it is taken all the same, and the sandbox's rule marks it.
    const stop = failListingWhile('/run/user/1000');
    const dlg = await open([LIMITS]);
    await ask(dlg, '/run/user/1000');
    await userEvent.click(await screen.findByRole('button', { name: folderWords.anyway }, { timeout: 8000 }));
    stop();
    await press(dlg, preset('noNetwork'));
    await start(dlg);
    expect(within(dlg).getAllByText(t('sb.err.runUser')).length).toBeGreaterThan(0);
    expect(folderField(dlg)).toHaveAccessibleDescription(t('sb.err.runUser'));
    expect(w.adds).toHaveLength(0);
  });

  it.each([
    ['rate', 'fast', t('sb.err.rate')],
    ['ingressFrom', 'nope', t('sb.err.cidr', { item: 'nope' })],
  ] as const)('a wrong %s behind three closed folds: all open, the error shows and the field has the focus', async (key, value, error) => {
    const dlg = await open([LIMITS]);
    // A declared port: inbound limits need one, so the only marked field is the one under test.
    await userEvent.click(fold(dlg, keep.port));
    await userEvent.click(within(dlg).getByRole('radio', { name: t('np.ports.one') }));
    await userEvent.type(field(dlg, t('np.port')), '8080');
    const inner = () => within(dlg).getByRole('button', { name: new RegExp(`^${t('sb.ed.moreWeb')}`) });
    await userEvent.click(inner());
    await userEvent.type(field(dlg, t(`sb.ed.${key}`)), value);
    await userEvent.click(inner());
    await userEvent.click(fold(dlg, LIMITS));
    await userEvent.click(fold(dlg, keep.more));
    await start(dlg);
    expect(fold(dlg, keep.more)).toHaveAttribute('aria-expanded', 'true');
    expect(within(dlg).getByText(error)).toBeVisible();
    expect(field(dlg, t(`sb.ed.${key}`))).toHaveFocus();
    expect(w.adds).toHaveLength(0);
  });
});

// What was sent is what stays shown. Every control is held for the whole send, so an edit cannot change the shown policy
// after the press; a refusal frees them, unchanged.
describe('Keep: the send holds every field', () => {
  async function pendingSend() {
    let answer: (a: Ans) => void = () => undefined;
    w.add = () => new Promise<Ans>((res) => (answer = res));
    const dlg = await open([VARS, LIMITS]);
    await start(dlg);
    await waitFor(() => expect(w.adds).toHaveLength(1));
    return { dlg, answer: (a: Ans) => act(async () => answer(a)) };
  }
  const REFUSED: Ans = { status: 400, body: { success: false, error: 'command not allowed' } };
  const held = (dlg: HTMLElement) => ({
    command: field(dlg, t('np.command')),
    readOnly: within(dlg).getByRole('checkbox', { name: t('sb.ed.readOnlyRoot') }),
    pids: field(dlg, t('sb.ed.maxPids')),
    none: within(dlg).getByRole('radio', { name: new RegExp(`^${t('sb.ed.mode.none')}`) }),
    once: within(dlg).getByRole('radio', { name: keep['when.once'] }),
    preset: within(dlg).getByRole('button', { name: preset('noNetwork') }),
    envAdd: within(dlg).getByRole('button', { name: t('np.envAdd') }),
  });
  const off = (el: HTMLElement) => (el as HTMLButtonElement).disabled || el.getAttribute('aria-disabled') === 'true';

  it('while the add is unanswered nothing can be changed; success closes the window', async () => {
    const { dlg, answer } = await pendingSend();
    const c = held(dlg);
    for (const [name, el] of Object.entries(c)) expect({ name, off: off(el) }).toEqual({ name, off: true });
    await userEvent.click(c.readOnly);
    await userEvent.type(c.pids, '50');
    // Past the held controls too: the handlers change nothing during the send.
    await act(async () => {
      w.fields?.set('maxPids')('50');
      w.fields?.onPreset('noNetwork');
    });
    expect(c.readOnly).not.toBeChecked();
    expect(c.pids).toHaveValue('');
    expect(fold(dlg, LIMITS)).toHaveTextContent(keep['limits.none']);
    expect(w.adds[0]?.body).not.toHaveProperty('sandbox');
    w.extra.push(made('my-app'));
    await answer({ status: 200, body: { success: true, program: { id: 21, name: 'my-app', command: 'my-app' } } });
    await waitFor(() => expect(screen.queryByRole('dialog', { name: TITLE })).toBeNull());
    expect(w.adds).toHaveLength(1);
  });

  it('a refusal frees the fields, with what was shown at the press still shown', async () => {
    const { dlg, answer } = await pendingSend();
    await userEvent.type(held(dlg).pids, '50');
    await answer(REFUSED);
    await waitFor(() => expect(held(dlg).pids).toBeEnabled());
    const c = held(dlg);
    for (const [name, el] of Object.entries(c)) expect({ name, off: off(el) }).toEqual({ name, off: false });
    expect(c.pids).toHaveValue('');
    expect(c.command).toHaveValue('my-app');
    expect(c.readOnly).not.toBeChecked();
    expect(w.adds).toHaveLength(1);
  });
});

describe('the Sandbox panel editor and Keep render the same fields component', () => {
  const rowOf = (): ProgramRow => ({ key: 'prog:7', id: '7', scope: 'yours', name: 'web', kit: null, state: 'running', exitCode: null, enabled: true, lazy: false, boot: true, policy: null, up: 60, port: 8000, range: null, parts: [], partsUp: 0, stop: null, ends: null, known: true, attention: false, bucket: 0, can: {} as ProgramRow['can'] });

  it('both hold the one SandboxFields, presets inside it', async () => {
    resetChanges();
    resetSandboxNotesForTests();
    bootFixtureCore({ rules: sandboxRulesFor({ status: { '7': statusSamples.none }, sent: [] }) });
    queryClient.clear();
    const panel = render(<QueryClientProvider client={queryClient}><SandboxPanel row={rowOf()} /></QueryClientProvider>);
    await userEvent.click(await screen.findByRole('button', { name: t('sb.add') }));
    // The Sandbox window draws the same choices as cards to tick, Keep as buttons.
    const own = (await screen.findByRole('dialog')).querySelector('[data-sb-fields]') as HTMLElement;
    expect(within(own).getByRole('checkbox', { name: new RegExp(`^${t('sb.card.limits')}`) })).toBeInTheDocument();
    panel.unmount();

    const dlg = await open([LIMITS]);
    expect(within(dlg.querySelector('[data-sb-fields]') as HTMLElement).getByRole('button', { name: preset('limits') })).toBeInTheDocument();
  });
});

describe('an entered environment value is never shown back', () => {
  const extra = { body: { environment: { K: 'tok-SECRET-9' } }, env: [{ name: 'K', value: 'tok-SECRET-9' }] };
  const direct = async (error: string) => {
    await renderPage(page, { state: 'many' });
    w.add = () => ({ status: 400, body: { success: false, error } });
    return sendAdd({ ...EMPTY_ADD, name: 'job', command: 'x' }, snapshot().target as Target, extra);
  };

  it('a refusal holding the value is withheld; the value still went in the body', async () => {
    expect(await direct('Invalid value tok-SECRET-9 for K')).toEqual({ kind: 'refused', text: '', tooLarge: false, withheld: true });
    expect(w.adds[0]?.body.environment).toEqual({ K: 'tok-SECRET-9' });
  });

  it('saved but NOT applied holding the value: still added (the row opens), its text withheld', async () => {
    expect(await direct('program 21 saved but NOT applied: K=tok-SECRET-9')).toEqual({ kind: 'doneProblem', mode: 'keep', key: 'prog:21', name: 'job', text: '', withheld: true });
  });

  it('a refusal naming only the variable keeps the computer’s words', async () => {
    const text = 'Invalid environment variable value for K: it begins or ends with a quote';
    expect(await direct(text)).toEqual({ kind: 'refused', text, tooLarge: false });
  });
});

describe('Keep: its environment variables', () => {
  async function withVar(dlg: HTMLElement, name: string, value: string) {
    await press(dlg, t('np.envAdd'));
    const n = within(dlg).getAllByRole('textbox', { name: /^Variable \d+ name$/ }).length;
    await userEvent.type(field(dlg, t('np.envKey', { n })), name);
    await userEvent.type(within(dlg).getByLabelText(t('np.envValue', { n })), value);
  }

  it('the rows go as the environment map; values are masked, and the note under them says where they can be read', async () => {
    const dlg = await open([VARS]);
    await withVar(dlg, 'TOKEN', 'tok-SECRET-9');
    await withVar(dlg, 'PORT', '8080');
    const note = within(dlg).getByText(t('np.env.d'));
    expect(note.compareDocumentPosition(field(dlg, t('np.envKey', { n: 1 }))) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy();
    expect(within(dlg).getByLabelText(t('np.envValue', { n: 1 }))).toHaveAttribute('type', 'password');
    await start(dlg);
    expect((await sent()).environment).toEqual({ TOKEN: 'tok-SECRET-9', PORT: '8080' });
  });

  it('a value the daemon would refuse stops the send; the problem names the variable, never the value', async () => {
    const dlg = await open([VARS]);
    await withVar(dlg, 'QUERY', 'select 1 ; drop-me');
    await start(dlg);
    expect(within(dlg).getByText(t('np.err.envComment', { name: 'QUERY' }))).toBeVisible();
    expect(dlg.textContent).not.toContain('drop-me');
    expect(w.adds).toHaveLength(0);
  });

  it('with a sandbox, a loader variable is refused on its row', async () => {
    const dlg = await open([VARS, LIMITS]);
    await withVar(dlg, 'LD_PRELOAD', '/x.so');
    await press(dlg, preset('limits'));
    await start(dlg);
    expect(within(dlg).getByText(t('np.err.sbEnv.loader', { name: 'LD_PRELOAD' }))).toBeVisible();
    expect(w.adds).toHaveLength(0);
  });

  it('a refusal holding a value shows the withheld line in the window, never the value', async () => {
    const dlg = await open([VARS]);
    await withVar(dlg, 'TOKEN', 'tok-SECRET-9');
    w.add = () => ({ status: 400, body: { success: false, error: 'refused because tok-SECRET-9 is bad' } });
    await start(dlg);
    expect(await within(dlg).findByText(t('np.out.withheld'))).toBeVisible();
    expect(dlg.textContent).not.toContain('tok-SECRET-9');
  });

  it('saved but NOT applied holding a value: added, and Details withholds the text too', async () => {
    const dlg = await open([VARS]);
    await withVar(dlg, 'TOKEN', 'tok-SECRET-9');
    w.add = () => ({ status: 400, body: { success: false, error: 'program 21 saved but NOT applied: tok-SECRET-9' } });
    await start(dlg);
    await waitFor(() => expect(w.toasts).toHaveLength(1));
    w.toasts[0]!.press!();
    expect(w.toasts[1]).toEqual({ title: t('np.problem.keep', { name: 'my-app' }), tone: 'warn', body: t('np.out.withheld') });
    expect(JSON.stringify(w.toasts)).not.toContain('tok-SECRET-9');
  });
});
