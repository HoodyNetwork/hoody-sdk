// AgentHint describes the target and keeps prompt and handoff actions available.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as AskModule from '../ask';
import type * as CoreModule from '@core';
// The two switches the Hoody Agent action reads: Ask on in this Hub (kit/ask askOn), and the Hub not shown inside
// another page (core isFramed). Both stay the real ones unless a test flips them here.
const sw = vi.hoisted(() => ({ askOff: false, framed: false }));
vi.mock('../ask', async (orig) => {
  const real = await orig<typeof AskModule>();
  return { ...real, askOn: () => !sw.askOff && real.askOn() };
});
vi.mock('@core', async (orig) => {
  const real = await orig<typeof CoreModule>();
  return { ...real, isFramed: () => sw.framed || real.isFramed() };
});
import { act, fireEvent, render, screen, within, type RenderResult } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { useSyncExternalStore, type ReactElement } from 'react';
import { dropAskDraft, useAskDock, type AskDock } from '../ask';
import { capture, maskAddress } from '@core';
import { ShellDataProvider } from '../../shell/context';
import { makeT } from '../strings';
import { AgentHint } from './AgentHint';
import { AGENT_CAN_EVERYWHERE, AGENT_HINT_CAN, AGENT_HINT_PAGES, AGENT_HINT_STARTERS, agentHintScope, agentHintTarget, hideHint, mainPrompt, readAgentKind, readHiddenHints, starterPrompt, type AgentHintFacts, type AgentHintPage } from './agentHints';
import strings from './AgentHint.strings.en.json';
import overlay from '../overlays/strings.en.json';

beforeEach(() => {
  window.localStorage.clear();
  sw.askOff = false;
  sw.framed = false;
});

const S = strings as Record<string, string>;
const PERSONAL = { id: 'f1f1f1f1f1f1f1f1f1f1f1f1', name: 'Personal' };
/** Realm Personal, computer atlas in it: what a computer page passes when one is shown. */
const F: AgentHintFacts = { realm: PERSONAL, computer: { computer: { id: 'c0a7150000000000000000a1', name: 'atlas' }, realm: PERSONAL } };
afterEach(() => {
  act(() => dropAskDraft());
  vi.restoreAllMocks();
});
const tt = makeT(strings);
/** The prompts a page shows for these facts: the main one and each starter, for a remote agent or the Hoody Agent. The
 *  test world shows atlas: the Hoody Agent runs there, so an order about atlas says "this computer" to it. */
const promptsOf = (page: AgentHintPage, facts: AgentHintFacts, to: 'remote' | 'hoody' = 'remote') => {
  const target = agentHintTarget(tt, agentHintScope(page, facts), to === 'hoody' && facts.computer?.computer.name === 'atlas');
  return { main: mainPrompt(tt, page, target, to), starters: AGENT_HINT_STARTERS[page].map((id) => ({ id, text: starterPrompt(tt, page, id, target, to) })) };
};
const tasks = (dialog: HTMLElement) => within(within(dialog).getByRole('list', { name: strings['hint.prompts.list'] })).getAllByRole('listitem');
const chooseRemote = (dialog: HTMLElement) => userEvent.click(within(dialog).getByRole('radio', { name: strings['hint.prompts.remoteLabel'] }));
/** The press that opens a task: its whole row. */
const opener = (task: HTMLElement) => within(task).getAllByRole('button')[0]!;
const copyOf = (task: HTMLElement) => within(task).getByRole('button', { name: /^Copy the prompt:/ });
/** Opens a task unless it is the open one. */
async function pick(dialog: HTMLElement, index: number) {
  const task = tasks(dialog)[index]!;
  if (opener(task).getAttribute('aria-expanded') !== 'true') await userEvent.click(opener(task));
  expect(tasks(dialog).map((x) => opener(x).getAttribute('aria-expanded'))).toEqual(tasks(dialog).map((_, i) => String(i === index)));
  return task;
}

/** Compare every line of the whole prompt, including whitespace. IDs only appear in full on the clipboard. */
async function preview(dialog: HTMLElement, text: string, index = 0) {
  const task = await pick(dialog, index);
  const more = within(task).queryByRole('button', { name: strings['hint.promptAll'] });
  if (more) {
    expect(more).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(more);
  }
  const less = within(task).getByRole('button', { name: strings['hint.promptLess'] });
  expect(less).toHaveAttribute('aria-expanded', 'true');
  const block = document.getElementById(less.getAttribute('aria-controls')!)!;
  expect(block).toBeVisible();
  expect(block.textContent).toBe(maskAddress(text));
  expect(dialog.textContent).not.toMatch(/[a-f0-9]{24}/i);
  return block;
}

/** The dock as kit/ask holds it (the Ask panel reads the same). */
let dock: AskDock | null = null;
function DockProbe() {
  dock = useAskDock();
  return null;
}

/** Mounts the hint under its own router, as on every page (its links read the router). `rerender` swaps the element in
 *  place, so state the hint holds across a prop change stays mounted. */
async function mount(first: ReactElement): Promise<{ rerender: (ui: ReactElement) => Promise<void>; unmount: () => void; where: () => string }> {
  let current = first;
  const seen = new Set<() => void>();
  const subscribe = (fn: () => void) => {
    seen.add(fn);
    return () => void seen.delete(fn);
  };
  const Host = () => useSyncExternalStore(subscribe, () => current);
  const router = createRouter({ routeTree: createRootRoute({ component: Host }), history: createMemoryHistory({ initialEntries: ['/'] }) });
  let r: RenderResult | undefined;
  await act(async () => {
    r = render(<RouterProvider router={router} />);
    await router.load();
  });
  return {
    rerender: async (ui) => {
      current = ui;
      await act(async () => seen.forEach((fn) => fn()));
    },
    unmount: () => r?.unmount(),
    where: () => router.state.location.href,
  };
}

const open = async () => {
  await userEvent.click(screen.getByRole('button', { name: strings['hint.label'] }));
  return screen.findByRole('dialog', { name: strings['hint.title'] });
};

const tab = async (dialog: HTMLElement, key: 'prompts' | 'setup' | 'access' | 'can') => {
  await userEvent.click(within(dialog).getByRole('tab', { name: strings[`hint.tab.${key}`] }));
  return within(dialog).getByRole('tabpanel');
};

function clipboard(): string[] {
  const written: string[] = [];
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: (x: string) => (written.push(x), Promise.resolve()) } });
  return written;
}

describe('AgentHint: the surface', () => {
  it('opens a side drawer named "Use with your agent", one header line for every page, four tabs, Prompts first; the page\'s own lead leads Can do', async () => {
    await mount(<AgentHint page="scripts" facts={F} />);
    const dialog = await open();
    expect(dialog).toHaveAttribute('data-hub-overlay', 'agent-hint');
    const head = dialog.querySelector('header') as HTMLElement;
    expect(head).toHaveTextContent(strings['hint.sub']);
    expect(head).not.toHaveTextContent(strings['hint.scripts.what']);
    const tabs = within(dialog).getAllByRole('tab');
    expect(tabs.map((t) => t.textContent)).toEqual([strings['hint.tab.prompts'], strings['hint.tab.setup'], strings['hint.tab.access'], strings['hint.tab.can']]);
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true');
    expect(dialog).not.toHaveTextContent('{{');
    const can = await tab(dialog, 'can');
    expect(can.querySelector('p')).toHaveTextContent(strings['hint.scripts.what']);
  });

  it('the tabs follow the kit keyboard model: arrows move between them', async () => {
    await mount(<AgentHint page="notes" facts={F} />);
    const dialog = await open();
    const first = within(dialog).getByRole('tab', { name: strings['hint.tab.prompts'] });
    act(() => first.focus());
    await userEvent.keyboard('{ArrowRight}');
    expect(within(dialog).getByRole('tab', { name: strings['hint.tab.setup'] })).toHaveAttribute('aria-selected', 'true');
    expect(within(dialog).getByRole('tabpanel')).toHaveTextContent('npx skills add https://hoody.com/SKILLS/SKILL.md');
  });

  it('is a real button with its name, opened and closed from the keyboard, focus back on it', async () => {
    await mount(<AgentHint page="computers" facts={F} />);
    const button = screen.getByRole('button', { name: strings['hint.label'] });
    expect(button).toHaveAccessibleName(strings['hint.label']);
    expect(button).toHaveTextContent(strings['hint.label']);
    await userEvent.tab();
    expect(document.activeElement).toBe(button);
    await userEvent.keyboard('{Enter}');
    const dialog = await screen.findByRole('dialog', { name: strings['hint.title'] });
    expect(dialog.contains(document.activeElement)).toBe(true);
    await userEvent.keyboard('{Escape}');
    await vi.waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await vi.waitFor(() => expect(document.activeElement).toBe(button));
  });

  it('keeps the Guide link in its footer, Hide on this page in its header, and one way to close (the drawer\'s own)', async () => {
    await mount(<AgentHint page="notes" facts={F} />);
    const dialog = await open();
    const foot = dialog.querySelector('footer') as HTMLElement;
    expect(within(foot).getByRole('link', { name: strings['hint.guide'] })).toHaveAttribute('href', '/guide#skills');
    const hide = within(dialog).getByRole('button', { name: strings['hint.hide'] });
    expect(hide.closest('header')).not.toBeNull();
    expect(within(foot).queryByRole('button', { name: strings['hint.hide'] })).toBeNull();
    // The kit Drawer has one Close (× wide, back arrow on a phone); no footer Close beside it.
    const closes = within(dialog).getAllByRole('button', { name: overlay.close });
    expect(closes).toHaveLength(1);
    await userEvent.click(closes.at(-1)!);
    await vi.waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });
});

describe('AgentHint: Prompts', () => {
  it('leads with the two agents, then where it works and the tasks, the first one open with the one button', async () => {
    const written = clipboard();
    await mount(<AgentHint page="scripts" facts={F} />);
    const dialog = await open();
    const ways = within(dialog).getByRole('radiogroup', { name: strings['hint.prompts.ways'] });
    expect(within(ways).getByRole('radio', { name: strings['hint.prompts.hoodyLabel'] })).toBeChecked();
    expect(within(ways).getByRole('radio', { name: strings['hint.prompts.hoodyLabel'] })).toHaveAccessibleDescription(strings['hint.who.hoody']);
    expect(within(ways).getByRole('radio', { name: strings['hint.prompts.remoteLabel'] })).toHaveAccessibleDescription(strings['hint.who.remote']);
    const works = within(dialog).getByText('Works on atlas in your realm Personal.');
    const main = tasks(dialog)[0]!;
    expect(ways.compareDocumentPosition(works) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(works.compareDocumentPosition(main) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const title = strings['hint.scripts.title.main'];
    expect(main).toHaveAccessibleName(title);
    expect(main).toHaveTextContent(strings['hint.main.sub']);
    // Open, it says what is asked for in the page's own words; the target and the rules are in the whole prompt.
    await pick(dialog, 0);
    expect(main).toHaveTextContent(strings['hint.scripts.ask']);
    expect(main).not.toHaveTextContent(strings['hint.rule.secrets']);

    const ask = within(main).getByRole('button', { name: tt('hint.askNamed', { title }) });
    expect(ask).toHaveTextContent(strings['hint.ask']);
    const primary = () => within(dialog).getAllByRole('button').filter((b) => b.getAttribute('data-variant') === 'primary');
    expect(primary()).toEqual([ask]);
    expect(within(dialog).queryByRole('button', { name: /^Copy the prompt:/ })).toBeNull();
    await preview(dialog, promptsOf('scripts', F, 'hoody').main);
    // Nothing is shortened in it, so nothing says so: this prompt carries no id.
    expect(main).not.toHaveTextContent(tt('hint.preview.ids', { agent: strings['hint.prompts.hoodyLabel'] }));

    await chooseRemote(dialog);
    const copy = within(main).getByRole('button', { name: tt('hint.copyPrompt', { title }) });
    expect(primary()).toEqual([copy]);
    expect(within(dialog).queryByRole('button', { name: /^Ask Hoody Agent:/ })).toBeNull();
    const want = promptsOf('scripts', F).main;
    expect(want).toContain('1. Ask me what the script should do');
    expect(want).not.toContain('Tokyo');
    await preview(dialog, want);
    expect(main).toHaveTextContent(tt('hint.preview.ids', { agent: strings['hint.prompts.remoteLabel'] }));
    expect(written).toHaveLength(0);
    expect(copy).toHaveTextContent(strings['hint.copyShort']);
    await userEvent.click(copy);
    expect(written).toEqual([want]);

    const foot = dialog.querySelector('footer')!;
    expect(within(foot).queryAllByRole('button')).toHaveLength(0);
    expect(foot.firstElementChild?.contains(within(foot).getByRole('link', { name: strings['hint.guide'] }))).toBe(true);
    for (const other of ['setup', 'access', 'can'] as const) {
      await tab(dialog, other);
      expect(within(foot).queryAllByRole('button')).toHaveLength(0);
      expect(within(foot).getByRole('link', { name: strings['hint.guide'] })).toBeInTheDocument();
      expect(within(dialog).queryByRole('button', { name: tt('hint.askNamed', { title }) })).toBeNull();
    }
    await tab(dialog, 'prompts');
    expect(within(dialog).getByRole('radio', { name: strings['hint.prompts.remoteLabel'] })).toBeChecked();
    expect(primary()).toEqual([within(tasks(dialog)[0]!).getByRole('button', { name: tt('hint.copyPrompt', { title }) })]);
  });

  it('each starter is one short line; pressed, it opens alone with its prompt and its own button, and closes again', async () => {
    const written = clipboard();
    await mount(<AgentHint page="scripts" facts={F} />);
    const dialog = await open();
    await chooseRemote(dialog);
    const items = tasks(dialog);
    const { starters } = promptsOf('scripts', F);
    expect(items).toHaveLength(1 + starters.length);
    for (const [i, p] of starters.entries()) {
      const title = S[`hint.scripts.title.${p.id}`]!;
      const item = items[i + 1]!;
      expect(item).toHaveAccessibleName(title);
      expect(item).toHaveTextContent(S[`hint.scripts.summary.${p.id}`]!);
      expect(within(item).getAllByRole('button')).toHaveLength(1);
      await pick(dialog, i + 1);
      expect(item).toHaveTextContent(S[`hint.scripts.task.${p.id}`]!);
      await preview(dialog, p.text, i + 1);
      await userEvent.click(within(item).getByRole('button', { name: tt('hint.copyPrompt', { title }) }));
      expect(written.at(-1)).toBe(p.text);
    }
    expect(written).toHaveLength(starters.length);
    const last = items.at(-1)!;
    await userEvent.click(opener(last));
    expect(within(last).getAllByRole('button')).toHaveLength(1);
  });

  it('every task line is short enough for one line on a phone', () => {
    const lines = Object.entries(S).filter(([key]) => /^hint\.[a-z]+\.summary\./.test(key));
    expect(lines.length).toBe(AGENT_HINT_PAGES.reduce((n, p) => n + AGENT_HINT_STARTERS[p].length, 0));
    for (const [key, line] of lines) expect(line.length, key).toBeLessThanOrEqual(40);
  });

  it('Ask Hoody Agent puts the prompt (no skill line) in a new Ask conversation, never sent, and closes the drawer', async () => {
    render(<DockProbe />);
    await mount(<AgentHint page="programs" facts={F} />);
    const dialog = await open();
    await userEvent.click(within(dialog).getByRole('button', { name: tt('hint.askNamed', { title: strings['hint.programs.title.main'] }) }));
    await vi.waitFor(() => expect(screen.queryByRole('dialog', { name: strings['hint.title'] })).not.toBeInTheDocument());
    expect(dock!.isOpen).toBe(true);
    const draft = dock!.draft!;
    expect(draft.text).toBe(promptsOf('programs', F, 'hoody').main);
    expect(draft.text).not.toContain('Hoody skill');
    // It runs on that very computer: "this computer", never its name or id, and nothing to look up.
    expect(draft.text).toContain('\n- Computer: this computer, the one you run on\n\nSteps\n');
    for (const never of ['atlas', 'c0a7150000000000000000a1', 'Personal', 'If you cannot find']) expect(draft.text).not.toContain(never);
    // A prefill, not a start: the person reads it and presses Send.
    expect(draft.start).toBeUndefined();
    expect(draft.onStart).toBeUndefined();
    expect(draft.source).toBe(strings['hint.programs.source']);
    // Bound to the computer it names, as that is the one the shell shows (the test world shows atlas).
    expect(capture().target?.container.id).toBe('c0a7150000000000000000a1');
    expect(draft.computer).toBe('c0a7150000000000000000a1');
  });

  it('a prompt naming another computer than the one shown is not bound to it (it would wait for that computer\'s panel)', async () => {
    render(<DockProbe />);
    const other: AgentHintFacts = { realm: PERSONAL, computer: { computer: { id: 'c0a7150000000000000000b2', name: 'borea' }, realm: PERSONAL } };
    await mount(<AgentHint page="scripts" facts={other} />);
    const dialog = await open();
    // Another computer is reached through the account only: the drawer says so before anything is pressed.
    expect(within(dialog).getByRole('radio', { name: strings['hint.prompts.hoodyLabel'] })).toHaveAccessibleDescription(strings['hint.who.hoodySignIn']);
    await userEvent.click(within(dialog).getByRole('button', { name: tt('hint.askNamed', { title: strings['hint.scripts.title.main'] }) }));
    await vi.waitFor(() => expect(dock!.draft?.text).toBe(promptsOf('scripts', other, 'hoody').main));
    expect(dock!.draft!.text).toContain('"borea" (id c0a7150000000000000000b2)');
    expect(dock!.draft!.computer).toBeUndefined();
  });

  it('a starter goes to the Hoody Agent the same way, its own words', async () => {
    render(<DockProbe />);
    await mount(<AgentHint page="logs" facts={F} />);
    const dialog = await open();
    const task = await pick(dialog, 1 + AGENT_HINT_STARTERS.logs.indexOf('watch'));
    await userEvent.click(within(task).getByRole('button', { name: tt('hint.askNamed', { title: strings['hint.logs.title.watch'] }) }));
    await vi.waitFor(() => expect(dock!.draft?.text).toBe(promptsOf('logs', F, 'hoody').starters.find((p) => p.id === 'watch')!.text));
    expect(dock!.draft!.start).toBeUndefined();
  });

  it('never takes the place of a question the Agent has not taken yet: that start stays, nothing is replaced', async () => {
    render(<DockProbe />);
    const told: string[] = [];
    // A start (another page's quick ask) still waiting for the panel.
    act(() => void dock!.open({ text: 'held question', start: true, onStart: (o) => told.push(o) }));
    expect(dock!.draft?.text).toBe('held question');
    await mount(<AgentHint page="notes" facts={F} />);
    const dialog = await open();
    await userEvent.click(within(dialog).getByRole('button', { name: tt('hint.askNamed', { title: strings['hint.notes.title.main'] }) }));
    expect(dock!.draft?.text).toBe('held question');
    expect(dock!.draft?.start).toBe(true);
    expect(told).toEqual([]);
  });

  it('the Hoody Agent action is off with its true reason when Ask is off, and inside another page', async () => {
    sw.askOff = true;
    const first = await mount(<AgentHint page="scripts" facts={F} />);
    let dialog = await open();
    /** The card stays readable and says why in a few words; the other agent is chosen, and its copy is the only button. */
    const blocked = (why: string) => {
      const hoody = within(dialog).getByRole('radio', { name: strings['hint.prompts.hoodyLabel'] });
      expect(hoody).toBeDisabled();
      expect(hoody).toHaveAccessibleDescription(why);
      expect(within(dialog).getByRole('radio', { name: strings['hint.prompts.remoteLabel'] })).toBeChecked();
      expect(within(dialog).queryByRole('button', { name: /^Ask Hoody Agent:/ })).toBeNull();
      expect(within(dialog).queryByRole('button', { name: strings['hint.who.switch'] })).toBeNull();
    };
    blocked(strings['hint.who.off']);
    const written = clipboard();
    await userEvent.click(copyOf(tasks(dialog)[0]!));
    expect(written).toEqual([promptsOf('scripts', F).main]);
    first.unmount();
    sw.askOff = false;
    sw.framed = true;
    await mount(<AgentHint page="scripts" facts={F} />);
    dialog = await open();
    blocked(strings['hint.who.framed']);
  });

  it('Domains and Email in one realm: Hoody Agent needs All realms and its card switches to them; the drawer comes back with Hoody Agent chosen', async () => {
    for (const page of ['domains', 'mail'] as const) {
      const setRealm = vi.fn();
      const shell = (hint: ReactElement, realmId: string) => <ShellDataProvider value={{ realms: [], realmId, computers: [], setRealm }}>{hint}</ShellDataProvider>;
      const first = await mount(shell(<AgentHint page={page} facts={F} />, PERSONAL.id));
      let dialog = await open();
      const hoody = () => within(dialog).getByRole('radio', { name: strings['hint.prompts.hoodyLabel'] });
      expect(hoody(), page).toBeDisabled();
      expect(hoody(), page).toHaveAccessibleDescription(strings['hint.who.needAll']);
      expect(within(dialog).getByRole('radio', { name: strings['hint.prompts.remoteLabel'] }), page).toBeChecked();
      const written = clipboard();
      await userEvent.click(copyOf(tasks(dialog)[0]!));
      expect(written, page).toEqual([promptsOf(page, F).main]);
      await userEvent.click(within(dialog).getByRole('button', { name: strings['hint.who.switch'] }));
      expect(setRealm.mock.calls, page).toEqual([['all']]);
      // The switch draws the page anew, as the shell does.
      first.unmount();
      const second = await mount(shell(<AgentHint page={page} facts={{ realm: null, computer: null }} />, 'all'));
      dialog = await screen.findByRole('dialog', { name: strings['hint.title'] });
      expect(hoody(), page).toBeChecked();
      expect(within(dialog).getByRole('button', { name: /^Ask Hoody Agent:/ }), page).toBeEnabled();
      expect(within(dialog).queryByRole('button', { name: strings['hint.who.switch'] }), page).toBeNull();
      second.unmount();
      // Only its own switch opens it: the next time the page is drawn, it stays closed.
      const third = await mount(shell(<AgentHint page={page} facts={{ realm: null, computer: null }} />, 'all'));
      expect(screen.queryByRole('dialog'), page).toBeNull();
      third.unmount();
    }
  });

  it('a switch to All realms that comes too late, or never, opens nothing on a later visit', async () => {
    const setRealm = vi.fn();
    const shell = (hint: ReactElement, realmId: string) => <ShellDataProvider value={{ realms: [], realmId, computers: [], setRealm }}>{hint}</ShellDataProvider>;
    const first = await mount(shell(<AgentHint page="domains" facts={F} />, PERSONAL.id));
    await userEvent.click(within(await open()).getByRole('button', { name: strings['hint.who.switch'] }));
    expect(setRealm.mock.calls).toEqual([['all']]);
    first.unmount();
    const now = Date.now();
    vi.spyOn(Date, 'now').mockReturnValue(now + 60_000);
    await mount(shell(<AgentHint page="domains" facts={{ realm: null, computer: null }} />, 'all'));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('Email: the prompt shown and handed to Hoody Agent leaves the sending to the person; your own agent keeps its own', async () => {
    await mount(<AgentHint page="mail" facts={{ realm: null, computer: null }} />);
    const dialog = await open();
    const answer = tasks(dialog).find((x) => within(x).queryByText(strings['hint.mail.title.answer']))!;
    await userEvent.click(opener(answer));
    expect(answer).toHaveTextContent(strings['hint.mail.task.answer.hoody']);
    await chooseRemote(dialog);
    expect(answer).toHaveTextContent(strings['hint.mail.task.answer']);
  });

  it('Domains and Email carry a small tip beside the control, opened by a press; no other page has one', async () => {
    const first = await mount(<AgentHint page="domains" facts={F} buying />);
    await userEvent.click(screen.getByRole('button', { name: `About ${strings['hint.tip.domains']}` }));
    const tip = await screen.findByRole('dialog');
    expect(tip).toHaveAccessibleName(strings['hint.tip.title']);
    expect(within(tip).getAllByRole('listitem').map((li) => li.textContent)).toEqual(
      (['buy', 'pay', 'who'] as const).map((id) => strings[`hint.tip.domains.${id}`] + strings[`hint.tip.domains.${id}.note`]),
    );
    first.unmount();
    const second = await mount(<AgentHint page="mail" facts={F} />);
    expect(screen.getByRole('button', { name: `About ${strings['hint.tip.mail']}` })).toBeVisible();
    second.unmount();
    await mount(<AgentHint page="notes" facts={F} />);
    expect(screen.queryByRole('button', { name: /^About / })).toBeNull();
  });

  it('Domains and Email say in Access how far a sign-in goes; Domains never offers a key limited to a realm', async () => {
    const first = await mount(<AgentHint page="domains" facts={F} />);
    let panel = await tab(await open(), 'access');
    expect(panel).toHaveTextContent(strings['hint.access.domains']);
    expect(panel).not.toHaveTextContent(tt('hint.access.realm', { realm: 'Personal' }));
    first.unmount();
    await mount(<AgentHint page="mail" facts={F} />);
    panel = await tab(await open(), 'access');
    expect(panel).toHaveTextContent(strings['hint.access.mail']);
    expect(panel).toHaveTextContent(tt('hint.access.realm', { realm: 'Personal' }));
  });

  it('says where it works in one line; the ids behind it are in its tip, shortened, and copied whole', async () => {
    await mount(<AgentHint page="notes" facts={F} />);
    const dialog = await open();
    expect(within(dialog).getByText('Works on atlas in your realm Personal.')).toBeVisible();
    expect(dialog).not.toHaveTextContent('c0a7…00a1');
    await userEvent.click(within(dialog).getByRole('button', { name: `About ${strings['hint.works.subject']}` }));
    const tip = await screen.findByRole('dialog', { name: strings['hint.works.title'] });
    expect(within(tip).getByText('c0a7…00a1')).toBeVisible();
    expect(within(tip).getByText('f1f1…f1f1')).toBeVisible();
    expect(document.body.textContent).not.toMatch(/[a-f0-9]{24}/i);
    const written = clipboard();
    for (const label of [strings['hint.works.computerId'], strings['hint.works.realmId']]) {
      await userEvent.click(within(tip).getByRole('button', { name: tt('hint.works.copy', { what: label }) }));
    }
    expect(written).toEqual([F.computer!.computer.id, PERSONAL.id]);
  });

  it('a thing without a name is called by its shortened id', async () => {
    await mount(<AgentHint page="vault" facts={{ realm: { id: PERSONAL.id, name: null }, computer: null }} />);
    expect(within(await open()).getByText('Works in the vault of your realm f1f1…f1f1.')).toBeVisible();
  });

  it('no computer chosen: says that it asks which one, and every prompt does so first', async () => {
    const facts: AgentHintFacts = { realm: PERSONAL, computer: null };
    await mount(<AgentHint page="programs" facts={facts} />);
    const dialog = await open();
    expect(within(dialog).getByText(strings['hint.works.pick'])).toBeVisible();
    const { main, starters } = promptsOf('programs', facts);
    await chooseRemote(dialog);
    for (const [i, text] of [main, ...starters.map((p) => p.text)].entries()) {
      expect(text).toContain('not chosen yet (ask me which one first)');
      await preview(dialog, text, i);
    }
  });

  it('keys in a realm: the realm is named, the keys are the ones that can act there; under All realms, every key', async () => {
    const { rerender } = await mount(<AgentHint page="keys" facts={F} />);
    let dialog = await open();
    expect(within(dialog).getByText('Works on the keys of your realm Personal.')).toBeVisible();
    await chooseRemote(dialog);
    const written = clipboard();
    const main = promptsOf('keys', F).main;
    expect(await preview(dialog, main)).toHaveTextContent('can act in this realm when its realm_ids include f1f1…f1f1');
    await userEvent.click(within(tasks(dialog)[0]!).getByRole('button', { name: /^Copy the prompt:/ }));
    expect(written).toEqual([main]);
    expect(written[0]).toContain('can act in this realm when its realm_ids include f1f1f1f1f1f1f1f1f1f1f1f1');
    expect(dialog).not.toHaveTextContent('whole account,');
    await userEvent.keyboard('{Escape}');
    await rerender(<AgentHint page="keys" facts={{ realm: null, computer: null }} />);
    dialog = await open();
    expect(within(dialog).getByText(strings['hint.works.keysAll'])).toBeVisible();
    await chooseRemote(dialog);
    expect(await preview(dialog, promptsOf('keys', { realm: null, computer: null }).main)).toHaveTextContent('- Realm: all realms');
  });

  it('follows the facts while open: a realm switch updates the scope and every prompt', async () => {
    const { rerender } = await mount(<AgentHint page="vault" facts={{ realm: PERSONAL, computer: null }} />);
    const dialog = await open();
    await chooseRemote(dialog);
    await preview(dialog, promptsOf('vault', { realm: PERSONAL, computer: null }).main);
    await rerender(<AgentHint page="vault" facts={{ realm: null, computer: null }} />);
    expect(await preview(dialog, promptsOf('vault', { realm: null, computer: null }).main)).toHaveTextContent('the Global vault (it belongs to no realm)');
    expect(within(dialog).getByText(strings['hint.works.globalVault'])).toBeVisible();
  });

  it('brings the last task with its button into view and starts a different tab at the top', async () => {
    await mount(<AgentHint page="bots" facts={F} />);
    const dialog = await open();
    const last = tasks(dialog).at(-1)!;
    const scroll = vi.fn();
    last.scrollIntoView = scroll;
    await userEvent.click(opener(last));
    await vi.waitFor(() => expect(scroll).toHaveBeenCalledWith({ block: 'nearest', inline: 'nearest' }));
    expect(opener(last)).toHaveFocus();
    const body = dialog.querySelector<HTMLElement>('[data-drawer-body]')!;
    body.scrollTop = 300;
    await tab(dialog, 'can');
    expect(body.scrollTop).toBe(0);
    body.scrollTop = 200;
    await tab(dialog, 'prompts');
    expect(body.scrollTop).toBe(0);
  });

  it('works by keyboard: the arrows choose the agent, Enter and Space open and close a task, focus stays', async () => {
    await mount(<AgentHint page="notes" facts={F} />);
    const dialog = await open();
    const [hoody, remote] = within(dialog).getAllByRole('radio');
    act(() => hoody!.focus());
    await userEvent.keyboard('{ArrowRight}');
    expect(remote).toBeChecked();
    const second = tasks(dialog)[1]!;
    act(() => opener(second).focus());
    await userEvent.keyboard('{Enter}');
    expect(opener(second)).toHaveAttribute('aria-expanded', 'true');
    expect(within(second).getByRole('group', { name: new RegExp(`^${strings['hint.notes.title.tasks']}`) })).toBeVisible();
    await userEvent.keyboard(' ');
    expect(opener(second)).toHaveAttribute('aria-expanded', 'false');
    expect(opener(second)).toHaveFocus();
  });
});

describe('AgentHint: Set up', () => {
  it('coding agents first: both skill commands, each copied whole', async () => {
    const written = clipboard();
    await mount(<AgentHint page="notes" facts={F} />);
    const panel = await tab(await open(), 'setup');
    expect(panel).toHaveTextContent(strings['hint.setup.title']);
    expect(panel).toHaveTextContent(strings['hint.setup.ownLead']);
    expect(within(panel).getByRole('radio', { name: new RegExp(`^${strings['hint.setup.kind.coding']}`) })).toBeChecked();
    // Whose agents take the skill: read, not pressed, since one command serves all of them.
    const makers = within(panel).getByRole('list', { name: strings['hint.setup.works'] });
    for (const name of ['Claude Code', 'Codex', 'Gemini CLI', 'OpenCode']) expect(makers).toHaveTextContent(name);
    expect(within(makers).queryByRole('button')).toBeNull();
    for (const line of ['npx skills add https://hoody.com/SKILLS/SKILL.md', 'npx skills add HoodyNetwork/hoody-sdk']) expect(panel).toHaveTextContent(line);
    await act(async () => {
      fireEvent.click(within(panel).getByRole('button', { name: `Copy ${strings['hint.setup.cap.sdkSkill']}` }));
    });
    expect(written).toEqual(['npx skills add HoodyNetwork/hoody-sdk']);
    expect(within(panel).getByRole('link', { name: strings['hint.setup.more'] })).toHaveAttribute('href', '/guide#connect');
  });

  it('the agent picker shows that agent\'s way in and is remembered in this browser', async () => {
    const { unmount } = await mount(<AgentHint page="scripts" facts={F} />);
    let panel = await tab(await open(), 'setup');
    await userEvent.click(within(panel).getByRole('radio', { name: new RegExp(`^${strings['hint.setup.kind.cli']}`) }));
    expect(panel).toHaveTextContent('curl -fsSL https://install.hoody.com | sh');
    expect(panel).toHaveTextContent('hoody computers list');
    expect(readAgentKind()).toBe('cli');
    await userEvent.click(within(panel).getByRole('radio', { name: new RegExp(`^${strings['hint.setup.kind.chat']}`) }));
    expect(panel).toHaveTextContent('@https://hoody.com Connect to Hoody');
    unmount();
    await mount(<AgentHint page="bots" facts={F} />);
    panel = await tab(await open(), 'setup');
    expect(within(panel).getByRole('radio', { name: new RegExp(`^${strings['hint.setup.kind.chat']}`) })).toBeChecked();
  });

  it('leads on to a task: for Hoody Agent, which needs no setup, or for the person\'s own agent', async () => {
    await mount(<AgentHint page="notes" facts={F} />);
    const dialog = await open();
    for (const [press, agent] of [['hint.setup.nextGo', 'hint.prompts.remoteLabel'], ['hint.setup.useHoody', 'hint.prompts.hoodyLabel']] as const) {
      await userEvent.click(within(await tab(dialog, 'setup')).getByRole('button', { name: strings[press] }));
      expect(within(dialog).getByRole('tab', { name: strings['hint.tab.prompts'] })).toHaveAttribute('aria-selected', 'true');
      expect(within(dialog).getByRole('radio', { name: strings[agent] })).toBeChecked();
    }
  });
});

describe('AgentHint: Access', () => {
  it('explains the two ways in for this page\'s reach and, in a realm, offers a key limited to it, showing no secret', async () => {
    const first = await mount(<AgentHint page="keys" facts={F} />);
    let panel = await tab(await open(), 'access');
    expect(panel).toHaveTextContent(strings['hint.access.lead.account']);
    expect(panel).toHaveTextContent(strings['hint.access.browser']);
    expect(panel).toHaveTextContent(strings['hint.access.key']);
    expect(panel).toHaveTextContent(tt('hint.access.realm', { realm: 'Personal' }));
    // The New key form opens for the shell's realm, that realm chosen (pages/keys newForm).
    expect(within(panel).getByRole('link', { name: tt('hint.access.newKeyRealm', { realm: 'Personal' }) })).toHaveAttribute('href', '/keys?new=1');
    expect(within(panel).getByRole('link', { name: strings['hint.access.guide'] })).toHaveAttribute('href', '/guide#keys');
    expect(panel.textContent).not.toMatch(/hdy_/);
    first.unmount();
    const second = await mount(<AgentHint page="bots" facts={{ realm: null, computer: null }} />);
    panel = await tab(await open(), 'access');
    expect(panel).toHaveTextContent(strings['hint.access.lead.computer']);
    expect(panel).toHaveTextContent(strings['hint.access.allRealms']);
    expect(within(panel).getByRole('link', { name: strings['hint.access.newKey'] })).toHaveAttribute('href', '/keys?new=1');
    second.unmount();
    await mount(<AgentHint page="vault" facts={{ realm: { id: PERSONAL.id, name: null }, computer: null }} />);
    panel = await tab(await open(), 'access');
    expect(within(panel).getByRole('link', { name: strings['hint.access.newKeyRealmId'] })).toBeInTheDocument();
  });
});

describe('AgentHint: the API page', () => {
  it('has the same control as every page: its own lead, its hand-off prompt for the selected realm, and its three rows', async () => {
    const facts: AgentHintFacts = { realm: PERSONAL, computer: null };
    await mount(<AgentHint page="api" facts={facts} />);
    const dialog = await open();
    expect(dialog).toHaveTextContent(strings['hint.api.title.main']);
    await chooseRemote(dialog);
    expect(await preview(dialog, promptsOf('api', facts).main)).toHaveTextContent('- Computers: every computer in this realm');
    expect(dialog).not.toHaveTextContent('{{');
    const panel = await tab(dialog, 'can');
    expect(panel).toHaveTextContent(strings['hint.api.what']);
    const rows = within(within(panel).getByRole('list', { name: strings['hint.can.list'] })).getAllByRole('listitem');
    expect(rows.map((r) => r.textContent)).toEqual([1, 2, 3].map((n) => S[`can.api.${n}`]));
  });
});

describe('AgentHint: What it can do', () => {
  it('lists what an agent can do with this page\'s things, one row each', async () => {
    for (const page of AGENT_HINT_PAGES) for (let n = 1; n <= AGENT_HINT_CAN[page]; n++) expect(S[`can.${page}.${n}`], `${page} ${n}`).toBeTruthy();
    expect(Object.keys(S).filter((k) => k.startsWith('can.')).length).toBe(AGENT_HINT_PAGES.reduce((a, p) => a + AGENT_HINT_CAN[p], 0));
    await mount(<AgentHint page="bots" facts={F} />);
    const panel = await tab(await open(), 'can');
    const rows = within(within(panel).getByRole('list', { name: strings['hint.can.list'] })).getAllByRole('listitem');
    expect(rows.map((r) => r.textContent)).toEqual([1, 2, 3, 4].map((n) => S[`can.bots.${n}`]));
  });
});

describe('AgentHint: Can do, everywhere', () => {
  /** The shared rows as written, group by group. */
  const shared = AGENT_CAN_EVERYWHERE.map((g) => ({ title: S[`all.${g.id}.title`]!, rows: Array.from({ length: g.rows }, (_, i) => S[`all.${g.id}.${i + 1}`]!) }));

  it('shows the page\'s own rows under "On this page", then the same groups on every page under "Everywhere else"', async () => {
    for (const page of ['computers', 'vault'] as const) {
      const { unmount } = await mount(<AgentHint page={page} facts={F} />);
      const panel = await tab(await open(), 'can');
      const here = within(panel).getByRole('group', { name: strings['hint.can.here'] });
      const own = within(within(here).getByRole('list', { name: strings['hint.can.list'] })).getAllByRole('listitem');
      expect(own.map((r) => r.textContent)).toEqual(Array.from({ length: AGENT_HINT_CAN[page] }, (_, i) => S[`can.${page}.${i + 1}`]));
      const all = within(panel).getByRole('group', { name: strings['hint.can.everywhere'] });
      expect(here.compareDocumentPosition(all) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(all).toHaveTextContent(strings['hint.can.everywhere.lead']);
      expect(all).toHaveTextContent(strings['hint.can.access']);
      expect(all).toHaveTextContent(strings['hint.can.kit']);
      for (const g of shared) {
        const fold = within(all).getByRole('button', { name: g.title });
        expect(fold).toHaveAttribute('aria-expanded', 'false');
        await userEvent.click(fold);
        expect(fold).toHaveAttribute('aria-expanded', 'true');
        const rows = within(within(all).getByRole('list', { name: g.title })).getAllByRole('listitem');
        expect(rows.map((r) => r.textContent), `${page}: ${g.title}`).toEqual(g.rows);
      }
      expect(panel).not.toHaveTextContent('{{');
      unmount();
    }
  });

  it('every shared row and title is written, and no other all.* string exists', () => {
    for (const g of shared) {
      expect(g.title).toBeTruthy();
      for (const row of g.rows) expect(row).toBeTruthy();
    }
    const want = AGENT_CAN_EVERYWHERE.reduce((n, g) => n + g.rows + 1, 0);
    expect(Object.keys(S).filter((key) => key.startsWith('all.')).length).toBe(want);
    expect(shared.length).toBeGreaterThanOrEqual(4);
    expect(shared.length).toBeLessThanOrEqual(6);
  });

  it('the Computers lead says the agent works through the API and the Kit inside each computer, not only this page\'s API', async () => {
    await mount(<AgentHint page="computers" facts={F} />);
    const dialog = await open();
    const lead = strings['hint.computers.what'];
    expect(await tab(dialog, 'can')).toHaveTextContent(lead);
    expect(lead).toMatch(/Hoody API and the Hoody Kit inside each computer/);
    expect(lead).toMatch(/run commands, edit files, drive a browser and the desktop/);
    for (const page of AGENT_HINT_PAGES) expect(S[`hint.${page}.what`], page).not.toMatch(/same HTTP API|same way this page/i);
  });
});

describe('AgentHint: hide on this page', () => {
  it('follows its page prop: hidden state and the open drawer belong to the page they were for', async () => {
    hideHint('vault');
    const { rerender } = await mount(<AgentHint page="vault" facts={F} />);
    expect(screen.queryByRole('button', { name: strings['hint.label'] })).not.toBeInTheDocument();
    await rerender(<AgentHint page="bots" facts={F} />);
    const dialog = await open();
    expect(await tab(dialog, 'can')).toHaveTextContent(strings['hint.bots.what']);
    await rerender(<AgentHint page="notes" facts={F} />);
    await vi.waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByRole('button', { name: strings['hint.label'] })).toBeInTheDocument();
    await rerender(<AgentHint page="vault" facts={F} />);
    expect(screen.queryByRole('button', { name: strings['hint.label'] })).not.toBeInTheDocument();
  });

  it('hides for this page only, remembered in this browser', async () => {
    const { unmount } = await mount(<AgentHint page="vault" facts={F} />);
    const dialog = await open();
    await userEvent.click(within(dialog).getByRole('button', { name: strings['hint.hide'] }));
    await vi.waitFor(() => expect(screen.queryByRole('button', { name: strings['hint.label'] })).not.toBeInTheDocument());
    expect([...readHiddenHints()]).toEqual(['vault']);
    unmount();
    await mount(<AgentHint page="vault" facts={F} />);
    expect(screen.queryByRole('button', { name: strings['hint.label'] })).not.toBeInTheDocument();
    await mount(<AgentHint page="bots" facts={F} />);
    expect(screen.getByRole('button', { name: strings['hint.label'] })).toBeInTheDocument();
  });

  it('shows and hides without storage: a throwing localStorage never breaks the page', async () => {
    // The accessor itself throws, as in a browser with site data blocked.
    const real = Object.getOwnPropertyDescriptor(window, 'localStorage');
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      get() {
        throw new Error('blocked');
      },
    });
    try {
      expect(hideHint('logs')).toBe(false);
      await mount(<AgentHint page="logs" facts={F} />);
      const dialog = await open();
      const panel = await tab(dialog, 'setup');
      await userEvent.click(within(panel).getByRole('radio', { name: new RegExp(`^${strings['hint.setup.kind.cli']}`) }));
      expect(panel).toHaveTextContent('hoody computers list');
      await userEvent.click(within(dialog).getByRole('button', { name: strings['hint.hide'] }));
      await vi.waitFor(() => expect(screen.queryByRole('button', { name: strings['hint.label'] })).not.toBeInTheDocument());
    } finally {
      if (real) Object.defineProperty(window, 'localStorage', real);
    }
  });

  it('ignores junk in storage', () => {
    window.localStorage.setItem('hub.v3.agentHint.hidden', '{"notes":1}');
    expect(readHiddenHints().size).toBe(0);
    window.localStorage.setItem('hub.v3.agentHint.hidden', '["notes","__proto__",7]');
    expect([...readHiddenHints()]).toEqual(['notes']);
    window.localStorage.setItem('hub.v3.agentHint.agent', 'telnet');
    expect(readAgentKind()).toBe('coding');
  });
});
