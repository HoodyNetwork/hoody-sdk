// Every work page of a computer has "Use with your agent" in its page head, and so have Domains and Email: a button of its own,
// or an entry of the head's menu. It is looked for and pressed on the page itself, so a page that drops the control fails here
// wherever it stood. What the drawer says: kit/widgets/AgentHint.test.tsx; which computer and realm it names: agentHintScope.test.tsx.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, waitFor } from '@app/testing';
import { AGENT_HINT_PAGES, AGENT_HINT_REACH, AGENT_HINT_SCOPE } from '../kit/widgets/agentHints';
import domains from '../pages/domains/page';
import domainWords from '../pages/domains/strings.en.json';
import files from '../pages/files/page';
import mail from '../pages/mail/page';
import mailWords from '../pages/mail/strings.en.json';
import schedules from '../pages/schedules/page';
import tunnels from '../pages/tunnels/page';

const view = (page: string) => readFileSync(join(import.meta.dirname, '..', 'pages', page, 'view.tsx'), 'utf8');
const NAME = 'Use with your agent';

/** Opens the page and presses the control where a person finds it: the button, or the entry of a menu named `menu`. */
async function press(page: Parameters<typeof renderPage>[0], path: string, menu?: string): Promise<HTMLElement> {
  await renderPage(page, { path });
  const user = userEvent.setup();
  if (menu) {
    await user.click((await screen.findAllByRole('button', { name: menu }, { timeout: 30_000 }))[0]!);
    // An entry that opens a window may end in "…" (Menu.model.ts).
    await user.click(await screen.findByRole('menuitem', { name: /^Use with your agent…?$/ }));
  } else await user.click(await screen.findByRole('button', { name: NAME }, { timeout: 30_000 }));
  return screen.findByRole('dialog', { name: NAME });
}

describe('agent hint: Domains and Email', () => {
  it('both are hint pages of the account', () => {
    for (const page of ['domains', 'mail'] as const) {
      expect(AGENT_HINT_PAGES, page).toContain(page);
      expect(AGENT_HINT_REACH[page], page).toBe('account');
    }
  });

  it('Domains: in the head\'s menu, with the page\'s own line on what an agent does there', async () => {
    const sheet = await press(domains, '/domains', 'More actions');
    await waitFor(() => expect([domainWords['agents.line'], domainWords['agents.line.off']].some((line) => sheet.textContent?.includes(line))).toBe(true));
  }, 60_000);

  it('Email: in the head\'s menu, with the page\'s own line on what an agent does there', async () => {
    const sheet = await press(mail, '/mail', 'More actions');
    await waitFor(() => expect(sheet.textContent).toContain(mailWords['agents.line']));
  }, 60_000);
});

describe('agent hint: Schedules, Tunnels and Files', () => {
  it('each is a hint page that acts on one computer', () => {
    for (const page of ['schedules', 'tunnels', 'files'] as const) {
      expect(AGENT_HINT_PAGES, page).toContain(page);
      expect(AGENT_HINT_REACH[page], page).toBe('computer');
      expect(AGENT_HINT_SCOPE[page], page).toBe('computer');
    }
  });

  it.each([
    ['schedules', schedules, undefined],
    ['tunnels', tunnels, undefined],
    ['files', files, 'More'],
  ] as const)('%s: the control stands on the page and speaks of the computer shown', async (id, page, menu) => {
    const sheet = await press(page, `/${id}`, menu);
    await waitFor(() => expect(within(sheet).getAllByText(/\batlas\b/).length).toBeGreaterThan(0));
  }, 60_000);

  it('Files names the computer its first pane shows, never the shell\'s computer', () => {
    // Pane A's listed row (for an older link only once the list proves it is the one), else the id the link names (a computer
    // past the list, which the pane reads by its id).
    expect(view('files')).toMatch(/const paneA = panesOf\(search\)\.a;\s*const firstId = paneNamed\(computers, paneA\)\?\.id \?\? paneA\.id;\s*const agentFacts = useAgentScopeFacts\(firstId \?\? null\);/);
  });
});
