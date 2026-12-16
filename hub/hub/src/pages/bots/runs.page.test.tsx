// Vitest on the page (fixture world): a Bot whose conversation runs on Claude Code. The header says what it runs on now and what
// waits for a restart; the Activity log shows Claude Code's own compaction as a quiet row and a turn that stopped on a Claude Code
// cause in the Hub's words (cause, next step), the agent's own sentence kept under Advanced details; the details name Runs on.
import { act, renderPage, screen, userEvent, within } from '@app/testing';
import { queryClient } from '@core';
import { beforeAll, describe, expect, it } from 'vitest';
import page from './page';
import strings from './strings.en.json';

beforeAll(async () => {
  await import('./view');
}, 30000);

const CHIEF = 'c-atlas~a1b2c3d4e5f60718293a4b5c~chief';
const open = (state: string, extra = '') => renderPage(page, { state, path: `/bots?sel=${encodeURIComponent(CHIEF)}${extra}` });
const log = async () => within(await screen.findByRole('list', { name: strings['activity.title'] }));

describe('the header of a Bot on Claude Code', () => {
  it('names Claude Code and its model where the model would be', async () => {
    await open('runsClaude');
    expect(await screen.findByText(strings['runs.tag'].replace('{{model}}', 'haiku'))).toBeInTheDocument();
    expect(screen.queryByText(strings['runs.tag.next.llm'])).toBeNull();
  });

  it('saved back to Hoody AI models while the conversation still runs on Claude Code: now and next are both said', async () => {
    await open('runsWaiting');
    expect(await screen.findByText(strings['runs.tag'].replace('{{model}}', 'haiku'))).toBeInTheDocument();
    expect(screen.getByText(strings['runs.tag.next.llm'])).toBeInTheDocument();
  });

  it('a Bot on Hoody AI models shows no Claude Code tag (whatever its model), and its own model tag instead', async () => {
    await open('idle');
    await screen.findByRole('list', { name: strings['activity.title'] });
    // Any Claude Code header tag (runs.tag with any model, the default included), not just the haiku one.
    const claudeTag = new RegExp(`^${escape(strings['runs.tag'].split('{{model}}')[0]!)}`);
    expect(screen.queryAllByText(claudeTag)).toHaveLength(0);
    expect(screen.queryByText(strings['runs.tag.unknown'])).toBeNull();
    // The native model tag links to Settings > Model and names a model.
    const modelTag = screen.getAllByRole('link').find((a) => /[?&]settings=model(&|$)/.test(a.getAttribute('href') ?? ''));
    expect(modelTag?.textContent?.trim()).toBeTruthy();
  });

  it('a view whose Runs on cannot be read: the header says it can\'t tell, never a Hoody AI models model tag', async () => {
    await open('runsUnread');
    expect(await screen.findByText(strings['runs.tag.unknown'])).toBeInTheDocument();
    expect(screen.getByText(strings['runs.tag.unknown']).closest('a')?.getAttribute('href')).toMatch(/settings=runs/);
  });

  it('a model-only save while Claude Code runs haiku: haiku now, sonnet next', async () => {
    await open('runsModelNext');
    expect(await screen.findByText(strings['runs.tag'].replace('{{model}}', 'haiku'))).toBeInTheDocument();
    expect(screen.getByText(strings['runs.tag.next.model'].replace('{{model}}', 'sonnet'))).toBeInTheDocument();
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

  it('a turn that stopped because Claude Code is not logged in: the cause and the login step, in the Hub\'s words', async () => {
    await open('runsClaude');
    const l = await log();
    expect(await l.findByText(new RegExp(escape(strings['log.claude.cause.auth'])))).toBeInTheDocument();
    expect(l.getByText(new RegExp(escape(strings['log.claude.next.login'])))).toBeInTheDocument();
  });

  it('a capability the Claude Code there lacks: the update step, never the agent\'s API path', async () => {
    await open('runsClaude');
    const l = await log();
    expect(await l.findByText(new RegExp(escape(strings['log.claude.cause.prompt_replace_unavailable'])))).toBeInTheDocument();
    expect(l.getAllByText(new RegExp(escape(strings['log.claude.next.update']))).length).toBeGreaterThan(0);
    expect(l.queryByText(/PATCH \/api\/v1/)).toBeNull();
  });

  it('the same code on an earlier conversation (Hoody AI models) keeps the agent\'s sentence: Claude Code words only on its own rows', async () => {
    await open('runsClaude');
    const l = await log();
    expect(await l.findByText(/the model provider refused the Bot's key/)).toBeInTheDocument();
    expect(l.getAllByText(new RegExp(escape(strings['log.claude.cause.auth'])))).toHaveLength(1);
  });
});

describe('the Bot\'s details', () => {
  const claudeName = (model: string) => strings['details.modelName'].replace('{{account}}', strings['model.member.claude']).replace('{{model}}', model);
  it('a model-only save: the details say the model running now and the one after a restart, never only the saved one', async () => {
    await open('runsModelNext', '&details=1');
    const both = strings['details.after'].replace('{{current}}', claudeName('haiku')).replace('{{next}}', claudeName('sonnet'));
    expect(await screen.findByText(both)).toBeInTheDocument();
    expect(screen.queryByText(claudeName('sonnet'))).toBeNull();
  });

  it('Settings > Model is summed up as Claude account and its model', async () => {
    await open('runsClaude', '&details=1');
    expect(await screen.findByText(claudeName('haiku'))).toBeInTheDocument();
  });
});

describe('Restart from Settings > Runs on: checked again at the confirm', () => {
  /** The page's view read of Chief, and a way to change it while the dialog is open. */
  function viewRead() {
    const q = queryClient.getQueryCache().findAll().find((x) => (x.state.data as Record<string, { lead?: unknown }> | undefined)?.[CHIEF]?.lead !== undefined);
    if (!q) throw new Error('no view read of Chief');
    return (over: Record<string, unknown>) =>
      act(async () => {
        queryClient.setQueryData(q.queryKey, (d: Record<string, Record<string, unknown>>) => ({ ...d, [CHIEF]: { ...d[CHIEF], ...over } }));
      });
  }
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

function escape(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
