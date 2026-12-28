// Vitest: the Bot settings drawer keeps its form and its section menu, and each section is a kit Section (a title, one description),
// a "needs an update" line is a notice (a Band), Helpers asks one question and folds the rest, and Advanced only shows its three
// values. Inside a section every field is a row of a kit setting group: no hand-made heading, landmark or loose paragraph; a long
// explanation is a Why and the voice check is a Verdict.
// eslint-disable-next-line no-restricted-imports -- a router harness for the drawer's URL state, not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, render, screen, userEvent, within } from '@app/testing';
import { CoreQueryProvider, queryClient } from '@core';
import { boot, settle } from '@core/test/env';
import form from '@kit/forms/forms.strings.en.json';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BotView, Change, SavedSettings, SettingsPatch } from './data';
import { registerTargets } from './data';
import { SettingsDrawer } from './parts/SettingsDrawer';
import strings from './strings.en.json';

const R1 = 'aaaaaaaaaaaaaaaaaaaaaaa1';
const KEY = `c1~${R1}~chief`;
const botWith = (extra: Partial<BotView> = {}): BotView =>
  ({
    key: KEY, id: 'chief', uid: 'u-chief', name: 'Chief', role: '', instructions: '', model: 'p/a', modelLabel: 'A',
    provider: { id: 'p', label: 'P', ready: 'ready' }, yolo: false, gate: null, turnRunning: false, turnId: null, sessionModel: null,
    pausedAtLimit: false, queued: 0, tasksOpen: 0, allowedComputers: null, allowedAgents: null, guardrails: [], guardrailCheck: 'off',
    guardrailRevision: 1, checkerOk: true, routing: 'suggest', async: true, waitSeconds: 30, realtimeMaxItems: 40,
    speech: { enabled: false, ready: null, why: null, config: null }, workers: { known: true, backend: 'llm', allowed: ['llm'], agent: '', model: '' },
    caps: { botExpect: true, botGateHttp: true },
    ...extra,
  }) as BotView;

const idle = {
  run: async () => ({ outcome: 'done' as const }), outcome: 'idle', data: undefined, code: undefined, details: undefined, idem: undefined, running: false,
  readBack: async () => true, dismiss: () => undefined, reset: () => undefined,
} as unknown as Change<SavedSettings, { patch: SettingsPatch }>;

const flush = async () => {
  for (let i = 0; i < 20; i++) await act(async () => { await settle(); });
};
let went: string[] = [];
async function show(section: string, bot: BotView): Promise<void> {
  went = [];
  const router = createRouter({
    routeTree: createRootRoute({ component: () => <SettingsDrawer section={section as never} onSection={(x) => went.push(String(x))} onClose={() => undefined} bot={bot} models={[]} computers={[]} save={idle as never} saveRules={idle as never} /> }),
    history: createMemoryHistory({ initialEntries: ['/bots'] }),
  });
  await act(async () => {
    render(<CoreQueryProvider><RouterProvider router={router} /></CoreQueryProvider>);
    await router.load();
  });
  await flush();
}

beforeEach(() => {
  boot({ realm: R1 });
  queryClient.clear();
  registerTargets([{ id: 'c1', project_id: 'p1', server_name: 'sv1' }]);
});
afterEach(() => cleanup());

/** The kit Section with this anchor: its head holds the title and the one description. */
const sectionOf = (id: string): HTMLElement => {
  const el = document.getElementById(id);
  expect(el, `section #${id}`).not.toBeNull();
  expect((el as HTMLElement).hasAttribute('data-hub-section')).toBe(true);
  return el as HTMLElement;
};

describe('each settings section is a kit Section with a title and one description', () => {
  const rows: Array<[string, string, string, string]> = [
    ['model', 'bot-set-model', 'model.title', 'model.explainer'],
    ['behaviour', 'bot-set-behaviour', 'behaviour.title', 'behaviour.desc'],
    ['workers', 'bot-set-workers', 'workers.title', 'workers.desc'],
    ['guardrails', 'bot-set-guard', 'guard.title', 'guard.desc'],
    ['voice', 'bot-set-voice', 'voice.title', 'voice.desc'],
    ['advanced', 'bot-set-advanced', 'advanced.title', 'advanced.desc'],
  ];
  it.each(rows)('%s', async (section, id, title, desc) => {
    await show(section, botWith());
    const el = sectionOf(id);
    expect(within(el).getByRole('heading', { name: strings[title as keyof typeof strings] })).toBeInTheDocument();
    expect(within(el).getByText(strings[desc as keyof typeof strings])).toBeInTheDocument();
  }, 30_000);
});

describe('"this computer\'s agent is too old" is a notice, not a loose line', () => {
  it.each([
    ['workers', 'workers.needsUpdate', { workers: { known: false, backend: 'llm', allowed: ['llm'], agent: '', model: '' } }],
    ['guardrails', 'guard.needsUpdate', { caps: { botExpect: false, botGateHttp: false } }],
    ['voice', 'voice.needsUpdate', { caps: { botExpect: false, botGateHttp: false } }],
  ])('%s', async (section, key, extra) => {
    await show(section, botWith(extra as Partial<BotView>));
    const line = screen.getByText(strings[key as keyof typeof strings], { exact: false });
    expect(line.closest('[role="status"]'), 'inside a Band').not.toBeNull();
    expect(line.closest('p')).toBeNull();
  }, 30_000);
});

const options = { model: '', thinking: '' as const, effort: '' as const };
/** Opens "More for experts"; its fields are in the page either way, hidden while it is closed. */
const openFold = async (el: HTMLElement): Promise<void> => {
  const fold = within(el).getByRole('button', { name: new RegExp(`^${strings['experts.title']}`) });
  if (fold.getAttribute('aria-expanded') === 'false') await userEvent.click(fold);
};

describe('Helpers holds a model per task in its fold', () => {
  it('it stands under the one question, closed, and has no section of its own', async () => {
    await show('workers', botWith({ routingSet: { mode: 'suggest', light: null, heavy: null }, workers: { known: true, backend: 'llm', allowed: ['llm'], agent: '', model: '', options } }));
    const el = sectionOf('bot-set-workers');
    const question = within(el).getByText(strings['helpers.which']);
    const fold = within(el).getByRole('button', { name: new RegExp(`^${strings['experts.title']}`) });
    expect(fold).toHaveAttribute('aria-expanded', 'false');
    expect(question.compareDocumentPosition(fold) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // Closed, it still says that something is set in it (this Bot has a note of what suits each task).
    expect(fold).toHaveAccessibleName(new RegExp(strings['experts.title']));
    expect(within(el).getByText(strings['experts.set'].replace('{{list}}', strings['helpers.set.perTask']))).toBeInTheDocument();
    expect(document.getElementById('bot-set-routing')).toBeNull();
  }, 30_000);

  it('helpers on a plan\'s model alone: the note of what suits each task is not offered', async () => {
    await show('workers', botWith({ routing: 'off', workers: { known: true, backend: 'acp', allowed: ['acp'], agent: 'claude', model: '', options } }));
    const el = sectionOf('bot-set-workers');
    await openFold(el);
    await userEvent.click(within(el).getByRole('button', { name: new RegExp(`${strings['routing.mode']}$`) }));
    expect(screen.getByRole('option', { name: strings['routing.mode.auto'] })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: strings['routing.mode.suggest'] })).toBeNull();
  }, 30_000);
});

describe('Advanced only shows', () => {
  it('its three values, each with one sentence that says what it does, and nothing to press', async () => {
    await show('advanced', botWith());
    const el = sectionOf('bot-set-advanced');
    const values = { 'advanced.async': strings['ui.on'], 'advanced.wait': strings['advanced.seconds_other'].replace('{{count}}', '30'), 'advanced.items': '40' } as const;
    for (const [k, value] of Object.entries(values)) {
      const label = within(el).getByText(strings[k as keyof typeof values]);
      const row = label.closest('[data-sg-row]') as HTMLElement;
      expect(row.textContent, k).toContain(value);
      expect(within(row).getByText(strings[`${k as keyof typeof values}.help`])).toBeInTheDocument();
    }
    expect(within(el).queryByRole('switch')).toBeNull();
    expect(within(el).queryByRole('textbox')).toBeNull();
    expect(went).toEqual([]);
  }, 30_000);
});

describe('the notices are only there when the agent is too old', () => {
  it.each([
    ['workers', 'workers.needsUpdate'],
    ['guardrails', 'guard.needsUpdate'],
    ['voice', 'voice.needsUpdate'],
  ])('%s: none when the agent supports it', async (section, key) => {
    await show(section, botWith());
    expect(screen.queryByText(strings[key as keyof typeof strings], { exact: false })).toBeNull();
  }, 30_000);
});

describe('Model keeps its two links', () => {
  it('the Helpers link goes to Helpers and the FAQ link is still offered, at the end of a Why', async () => {
    await show('model', botWith());
    const el = sectionOf('bot-set-model');
    await userEvent.click(within(el).getByRole('button', { name: strings['model.helpersLink'] }));
    expect(went).toEqual(['workers']);
    const more = within(el).getByText(strings['model.more']);
    expect(more).toBeInTheDocument();
    // The FAQ link is never loose in the body: it ends the Why whose label is the question.
    const why = within(el).getByRole('button', { name: strings['model.whyQ'] });
    expect(why).toHaveAttribute('aria-expanded', 'false');
    expect(more.closest('p')).toBeNull();
  }, 30_000);
});

/** The setting groups (kit SettingGroup) inside a section. */
const groupsIn = (el: HTMLElement): HTMLElement[] => Array.from(el.querySelectorAll<HTMLElement>('[data-setting-group]'));
/** Nothing hand-made in a section body: no landmark of the page's own inside the section (a kit SubSection is none), no loose help paragraph. */
const noLooseParts = (el: HTMLElement): void => {
  expect(el.querySelectorAll('section:not([data-hub-section="sub"])').length, 'hand-made landmarks').toBe(0);
  expect(Array.from(el.querySelectorAll('p[class*="help"]')).map((p) => p.textContent), 'loose help paragraphs').toEqual([]);
};

describe('every field is a row of a setting group', () => {
  it('Behaviour: who it is and when it asks are two groups; what a tool says of itself is in the fold', async () => {
    await show('behaviour', botWith({ mcpHints: true } as Partial<BotView>));
    const el = sectionOf('bot-set-behaviour');
    expect(groupsIn(el)).toHaveLength(3);
    // The words on what Allow everything does, and on what neither choice changes, are in full view.
    expect(within(el).getByText(`${strings['allow.settingOff']} ${strings['allow.scope']}`)).toBeVisible();
    await openFold(el);
    const idGroup = within(el).getByRole('group', { name: strings['behaviour.identity'] });
    const accessGroup = within(el).getByRole('group', { name: strings['behaviour.access'] });
    for (const k of ['behaviour.name', 'behaviour.role', 'behaviour.instructions'] as const) expect(idGroup.contains(within(el).getByRole('textbox', { name: strings[k] }))).toBe(true);
    expect(accessGroup.contains(within(el).getByRole('switch', { name: strings['behaviour.yolo'] }))).toBe(true);
    expect(accessGroup.contains(within(el).getByRole('switch', { name: strings['behaviour.mcpHints'] }))).toBe(false);
    noLooseParts(el);
  }, 30_000);

  it('Helpers: the fold\'s fields are in titled groups; when a change applies is in view; the long story is one Why', async () => {
    await show('workers', botWith({ workers: { known: true, backend: 'llm', allowed: ['llm', 'acp'], agent: '', model: '', options } }));
    const el = sectionOf('bot-set-workers');
    // When a change applies is shown, not behind the Why: once it is saved, for new helpers only, never for helpers already working,
    // and the Bot hears of it with its next message. The footer has its Save only once something is changed, so the line speaks of a
    // change, never of a button that is not there yet.
    expect(within(el).getByText(strings['workers.applies'])).toBeVisible();
    expect(screen.queryByRole('button', { name: form['form.save'] })).toBeNull();
    expect(strings['workers.applies']).toMatch(/^Once saved, a change applies to new helpers, not to those at work\./);
    expect(strings['workers.applies']).toMatch(/next message/);
    expect(within(el).getByRole('button', { name: strings['workers.why.q'] })).toHaveAttribute('aria-expanded', 'false');
    expect(within(el).getByText(strings['workers.why.a'])).toBeInTheDocument();
    await openFold(el);
    for (const k of ['helpers.x.model', 'helpers.x.agents'] as const) {
      const g = within(el).getByRole('group', { name: strings[k] });
      expect(g.closest('[data-setting-group]'), k).not.toBeNull();
    }
    noLooseParts(el);
  }, 30_000);

  it('Helpers that follow the Bot: nothing about a change, because there is none to save', async () => {
    await show('workers', botWith({ routing: 'off', workers: { known: true, backend: 'llm', allowed: ['llm'], agent: '', model: '', options, follows: true } }));
    const el = sectionOf('bot-set-workers');
    expect(within(el).queryByText(strings['workers.applies'])).toBeNull();
    await userEvent.click(within(el).getByRole('checkbox'));
    expect(within(el).getByText(strings['workers.applies'])).toBeVisible();
    // Something is changed now: this is when the footer has its Save.
    expect(screen.getByRole('button', { name: form['form.save'] })).toBeVisible();
  }, 30_000);

  it('Guardrails: rules + check and computers are two groups; "pick one" is the help of the list it is about', async () => {
    await show('guardrails', botWith({ allowedComputers: ['c9'] }));
    const el = sectionOf('bot-set-guard');
    expect(groupsIn(el)).toHaveLength(2);
    expect(within(el).getByRole('group', { name: strings['guard.bounds'] })).toBeInTheDocument();
    expect(within(el).getByRole('group', { name: strings['guard.devices'] })).toBeInTheDocument();
    expect(within(el).getByRole('textbox', { name: strings['guard.rules'] })).toBeInTheDocument();
    expect(within(el).getByRole('radiogroup', { name: strings['guard.mode'] })).toBeInTheDocument();
    // The help under the check says what the chosen check does.
    expect(within(el).getByText(strings['guard.mode.off.help'])).toBeInTheDocument();
    await userEvent.click(within(within(el).getByRole('group', { name: strings['guard.computersLabel'] })).getAllByRole('checkbox')[0] as HTMLElement);
    const note = within(el).getByText(strings['guard.pickOne']);
    expect(note.closest('[data-sg-row]'), 'in the list\'s row').not.toBeNull();
    expect(note.closest('[data-sg-row]')?.contains(within(el).getByRole('group', { name: strings['guard.computersLabel'] }))).toBe(true);
    // The note is a warn band attached to the list: the list is described by it, and it is a polite status.
    const list = within(el).getByRole('group', { name: strings['guard.computersLabel'] });
    const said = (list.getAttribute('aria-describedby') ?? '').split(' ').filter(Boolean).map((id) => document.getElementById(id));
    expect(said.find((n) => n?.textContent?.includes(strings['guard.pickOne']))).toHaveAttribute('role', 'status');
    noLooseParts(el);
  }, 30_000);

  it('Voice: the check is a row in the Voice group; the Bot\'s own settings are three groups, Listening, Speaking and Read aloud', async () => {
    const config = { sttModel: 'p/stt', ttsModel: 'p/tts', voice: '', language: '', speed: null, sttPrompt: '', speakWakes: true, speakGates: true, raw: {} };
    await show('voice', botWith({ speech: { enabled: true, ready: null, why: null, config } } as unknown as Partial<BotView>));
    const el = sectionOf('bot-set-voice');
    const checkRow = within(el).getByText(strings['voice.checkLabel']).closest('[data-sg-row]') as HTMLElement;
    expect(within(checkRow).getByText(strings['voice.unchecked'])).toBeInTheDocument();
    expect(within(checkRow).getByRole('button', { name: strings['voice.check'] })).toBeEnabled();
    for (const k of ['voice.stageListen', 'voice.stageSpeak', 'voice.readAloud'] as const) {
      expect(within(el).getByRole('group', { name: strings[k] }).closest('[data-setting-group]'), k).not.toBeNull();
    }
    expect(within(within(el).getByRole('group', { name: strings['voice.readAloud'] })).getAllByRole('switch')).toHaveLength(2);
    noLooseParts(el);
  }, 30_000);
});
