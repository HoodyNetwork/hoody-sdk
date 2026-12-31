// Vitest on the page (fixture world): a Bot whose conversation runs on Claude Code. The header says what it runs on now and what
// waits for a restart; the Activity log shows Claude Code's own compaction as a quiet row and a turn that stopped on a Claude Code
// cause in the Hub's words (cause, next step), the agent's own sentence kept under Advanced details; the details name Runs on.
import { act, renderPage, screen, userEvent, within, waitFor } from '@app/testing';
import { queryClient } from '@core';
import { beforeAll, describe, expect, it } from 'vitest';
import { openAbout } from './about.testkit';
import { specLabel } from './models.logic';
import page from './page';
import strings from './strings.en.json';

beforeAll(async () => {
  await import('./view');
}, 30000);

const CHIEF = 'c-atlas~a1b2c3d4e5f60718293a4b5c~chief';
const open = (state: string, extra = '') => renderPage(page, { state, path: `/bots?sel=${encodeURIComponent(CHIEF)}${extra}` });
const log = async () => within(await screen.findByRole('list', { name: strings['activity.title'] }));
/** On the row itself, not in its Advanced fold. */
const onRow = (el: HTMLElement) => !el.closest('[data-disclosure-panel]');

describe('the header of a Bot on Claude Code', () => {
  /** What waits for the next conversation, in the header. */
  const nextStart = strings['runs.tag.next.model'].split('{{model}}')[0]!;
  const next = (model: string) => strings['runs.tag.next.model'].replace('{{model}}', model);
  it('names the Claude model where any other model would be', async () => {
    await open('runsClaude');
    expect(await screen.findByText('Claude Haiku')).toBeInTheDocument();
    expect(screen.queryByText(new RegExp(`^${escape(nextStart)}`))).toBeNull();
  });

  it('saved back to another model while the conversation still runs on Claude: now and next are both said', async () => {
    await open('runsWaiting');
    expect(await screen.findByText('Claude Haiku')).toBeInTheDocument();
    expect(screen.getByText(new RegExp(`^${escape(nextStart)}`)).textContent).not.toMatch(/Claude|Hoody AI models/);
  });

  it('a Bot on another model names no Claude model, and its own model instead', async () => {
    await open('idle');
    await screen.findByRole('list', { name: strings['activity.title'] });
    await openAbout();
    expect(screen.getAllByRole('link').filter((a) => /[?&]settings=/.test(a.getAttribute('href') ?? '') && /Claude/.test(a.textContent ?? ''))).toHaveLength(0);
    expect(screen.queryByText(strings['runs.tag.unknown'])).toBeNull();
    // The native model tag links to Settings > Model and names a model.
    const modelTag = screen.getAllByRole('link').find((a) => /[?&]settings=model(&|$)/.test(a.getAttribute('href') ?? ''));
    expect(modelTag?.textContent?.trim()).toBeTruthy();
  });

  it('a view whose Runs on cannot be read: the header says it can\'t tell, never a Hoody AI models model tag', async () => {
    await open('runsUnread');
    const about = within(await openAbout());
    expect((await about.findByText(strings['runs.tag.unknown'])).closest('a')?.getAttribute('href')).toMatch(/settings=runs/);
    expect(about.queryAllByRole('link').filter((a) => /[?&]settings=model(&|$)/.test(a.getAttribute('href') ?? ''))).toHaveLength(0);
  });

  it('a model-only save while Claude Code runs haiku: haiku now, sonnet next', async () => {
    await open('runsModelNext');
    expect(await screen.findByText('Claude Haiku')).toBeInTheDocument();
    expect(screen.getByText(next('Claude Sonnet'))).toBeInTheDocument();
  });
});

describe('the log of a Bot on Claude Code', () => {
  it('Claude Code\'s own compaction is a quiet row in the Hub\'s words', async () => {
    await open('runsClaude');
    const l = await log();
    const row = (await l.findByText(strings['log.compaction'])).closest('li');
    // Quiet: neither a warning nor a failure.
    expect(row).not.toBeNull();
    expect(row).not.toHaveAttribute('data-tone');
  });

  it('a turn that stopped because Claude is signed out: one calm line, no terminal command, the agent\'s sentence only under Advanced', async () => {
    await open('runsClaude');
    const l = await log();
    const said = await l.findByText(strings['log.plan.missed'].replace('{{name}}', strings['plan.claude']));
    expect(said.closest('li')).not.toHaveAttribute('data-tone');
    expect(l.queryAllByText(/claude auth login/).filter(onRow)).toHaveLength(0);
  });

  it('a capability the Claude Code there lacks: the update step, never the agent\'s API path', async () => {
    await open('runsClaude');
    const l = await log();
    expect(await l.findByText(new RegExp(escape(strings['log.claude.cause.prompt_replace_unavailable'])))).toBeInTheDocument();
    expect(l.getAllByText(new RegExp(escape(strings['log.claude.next.update']))).length).toBeGreaterThan(0);
    // Only under Advanced, folded: the agent's own sentence, whole.
    expect(l.queryAllByText(/PATCH \/api\/v1/).filter(onRow)).toHaveLength(0);
  });

  it('the same code on an earlier conversation (Hoody Free) says its own cause: Claude\'s words stand on its own rows', async () => {
    await open('runsClaude');
    const l = await log();
    expect(await l.findAllByText(strings['log.cause.auth'])).toHaveLength(1);
    expect(l.queryAllByText(strings['log.stopped'])).toHaveLength(0);
    expect(l.queryAllByText(/the model provider refused the Bot's key/).filter(onRow)).toHaveLength(0);
    expect(l.getAllByText(strings['log.plan.missed'].replace('{{name}}', strings['plan.claude']))).toHaveLength(1);
  });
});

describe('the Bot\'s details', () => {
  it('a model-only save: the details say the model running now and the one after a restart, never only the saved one', async () => {
    await open('runsModelNext', '&details=1');
    const both = strings['details.after'].replace('{{current}}', 'Claude Haiku').replace('{{next}}', 'Claude Sonnet');
    expect(await screen.findByText(both)).toBeInTheDocument();
    expect(screen.queryByText('Claude Sonnet')).toBeNull();
  });

  it('Settings > Model is summed up as the model that answers, by its one name', async () => {
    await open('runsClaude', '&details=1');
    // The header and the details' row: the same name in both places, and nowhere the program that runs it.
    expect((await screen.findAllByText('Claude Haiku')).length).toBeGreaterThan(1);
    expect(screen.queryByText(/Claude Code · /)).toBeNull();
  });
});

/** The page's view read of Chief, and a way to change it while the page stands. */
function viewRead() {
  const q = queryClient.getQueryCache().findAll().find((x) => (x.state.data as Record<string, { lead?: unknown }> | undefined)?.[CHIEF]?.lead !== undefined);
  if (!q) throw new Error('no view read of Chief');
  return (over: Record<string, unknown>) =>
    act(async () => {
      queryClient.setQueryData(q.queryKey, (d: Record<string, Record<string, unknown>>) => ({ ...d, [CHIEF]: { ...d[CHIEF], ...over } }));
    });
}

describe('Restart from Settings > Runs on: checked again at the confirm', () => {
  async function openConfirm() {
    await open('runsWaiting', '&settings=runs');
    await userEvent.click(await screen.findByRole('button', { name: strings['conv.reset'] }));
    const dialog = await screen.findByRole('alertdialog', { name: strings['conv.reset.title'].replace('{{name}}', 'Chief') });
    return { dialog, confirm: () => within(dialog).getByRole('button', { name: strings['conv.reset'] }), set: viewRead() };
  }

  it('the switch still waits: the confirm is offered', async () => {
    const { dialog, confirm } = await openConfirm();
    expect(confirm()).toBeEnabled();
    expect(within(dialog).queryByText(strings['runs.restartNotNeeded'])).toBeNull();
  });

  it('the conversation already runs what is saved: the confirm is held and says so', async () => {
    const { dialog, confirm, set } = await openConfirm();
    await set({ lead: { backend: 'acp', delegatedModel: 'haiku', sessionBackend: 'acp' } });
    expect(await within(dialog).findByText(strings['runs.restartNotNeeded'])).toBeInTheDocument();
    expect(confirm()).toBeDisabled();
  });

  it('the conversation was restarted meanwhile (another one now): the confirm is held', async () => {
    const { dialog, confirm, set } = await openConfirm();
    await set({ sessionId: 'sess-other' });
    expect(await within(dialog).findByText(strings['runs.restartNotNeeded'])).toBeInTheDocument();
    expect(confirm()).toBeDisabled();
  });
});

describe('an ordinary model changed to another ordinary one: the conversation keeps the one it began with', () => {
  const NOW = 'openai/gpt-made-up';
  const NEXT = 'hoody-ai/hoody-free';
  /** Chief's conversation runs NOW, and NEXT is saved (`over`: more of the view). */
  async function changed(extra = '', over: Record<string, unknown> = {}) {
    await open('idle', extra);
    await screen.findByRole('list', { name: strings['activity.title'] });
    const set = viewRead();
    await set({ sessionId: 'sess-1', sessionModel: NOW, model: NEXT, modelLabel: 'Hoody Free', lead: { backend: 'llm', delegatedModel: '', sessionBackend: null }, ...over });
    return set;
  }
  const nextTag = strings['runs.tag.next.model'].replace('{{model}}', 'Hoody Free');
  /** What a link says itself: the speed bars beside the model's name have hidden words of their own. */
  const inHeader = (text: string) => screen.queryAllByText(text).filter((el) => /[?&]settings=/.test(el.closest('a')?.getAttribute('href') ?? ''));

  it('the header names the model that runs, and the saved one as the next', async () => {
    await changed();
    await openAbout();
    await waitFor(() => expect(inHeader(specLabel(NOW))).toHaveLength(1));
    expect(inHeader(nextTag)).toHaveLength(1);
    expect(inHeader('Hoody Free')).toHaveLength(0);
  });

  it('the details say both', async () => {
    await changed('&details=1');
    const both = strings['details.after'].replace('{{current}}', specLabel(NOW)).replace('{{next}}', 'Hoody Free');
    expect(await screen.findByText(both)).toBeInTheDocument();
  });

  it('Settings says it with the restart, and its question can be confirmed; restarted, nothing waits', async () => {
    const set = await changed('&settings=model');
    expect(await screen.findByText(strings['model.next'].replace('{{model}}', 'Hoody Free'))).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: strings['conv.reset'] }));
    const dialog = await screen.findByRole('alertdialog', { name: strings['conv.reset.title'].replace('{{name}}', 'Chief') });
    expect(within(dialog).getByRole('button', { name: strings['conv.reset'] })).toBeEnabled();
    await set({ sessionModel: NEXT });
    expect(await within(dialog).findByText(strings['runs.restartNotNeeded'])).toBeInTheDocument();
  });

  it('the same model, or one the conversation has not reported: nothing is said to wait', async () => {
    const set = await changed('', { sessionModel: NEXT });
    await openAbout();
    expect(inHeader('Hoody Free')).toHaveLength(1);
    expect(inHeader(nextTag)).toHaveLength(0);
    await set({ sessionModel: null });
    expect(inHeader('Hoody Free')).toHaveLength(1);
    expect(inHeader(nextTag)).toHaveLength(0);
  });
});

function escape(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
