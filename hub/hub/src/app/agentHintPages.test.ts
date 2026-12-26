// Every work page of a computer has "Use with your agent" in its page header: Schedules, Tunnels and Files as well as
// the pages that had it first. Read from each page's source (the header is built once per page), so a page that drops
// the control fails here whatever its fixtures show. What the drawer says: kit/widgets/AgentHint.test.tsx.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { AGENT_HINT_PAGES, AGENT_HINT_REACH, AGENT_HINT_SCOPE } from '../kit/widgets/agentHints';

const view = (page: string) => readFileSync(join(import.meta.dirname, '..', 'pages', page, 'view.tsx'), 'utf8');

describe('agent hint: Domains and Email', () => {
  it('each says in a line on its list what agents can do there, with the control in that line', () => {
    for (const [page, file, wired] of [
      ['domains', 'List.tsx', "<AgentHint page=\"domains\" facts={agentFacts} buying={buying} />}>{t(buying ? 'agents.line' : 'agents.line.off')}</Band>"],
      ['mail', 'MailList.tsx', "<AgentHint page=\"mail\" facts={agentFacts} />}>{t('agents.line')}</Band>"],
    ] as const) {
      expect(AGENT_HINT_PAGES, page).toContain(page);
      expect(AGENT_HINT_REACH[page], page).toBe('account');
      const src = readFileSync(join(import.meta.dirname, '..', 'pages', page, 'parts', file), 'utf8');
      expect(src, page).toContain(`actions={${wired}`);
    }
  });
});

describe('agent hint: Schedules, Tunnels and Files', () => {
  it('each is a hint page that acts on one computer', () => {
    for (const page of ['schedules', 'tunnels', 'files'] as const) {
      expect(AGENT_HINT_PAGES, page).toContain(page);
      expect(AGENT_HINT_REACH[page], page).toBe('computer');
      expect(AGENT_HINT_SCOPE[page], page).toBe('computer');
    }
  });

  it('each page places the control in its header actions, with the page\'s scope facts', () => {
    for (const page of ['schedules', 'tunnels', 'files'] as const) {
      const src = view(page);
      expect(src, page).toContain(`<AgentHint page="${page}" facts={agentFacts} />`);
      expect(src, page).toMatch(/const agentFacts = useAgentScopeFacts\(/);
      // In the header's actions: written there, or in the page's one `headerActions` element beside its other actions.
      const inline = /actions: <(AgentHint page|>\{hint\})/.test(src);
      const named = /actions: headerActions\b/.test(src)
        && new RegExp(`const headerActions = \\(\\n[\\s\\S]*?<AgentHint page="${page}" facts=\\{agentFacts\\} />[\\s\\S]*?\\n {2}\\);`).test(src);
      expect(inline || named, `${page}: the AgentHint is not in the header's actions`).toBe(true);
    }
  });

  it('Files names the computer its first pane shows, never the shell\'s computer', () => {
    // Pane A's listed row (for an older link only once the list proves it is the one), else the id the link names (a computer
    // past the list, which the pane reads by its id).
    expect(view('files')).toMatch(/const paneA = panesOf\(search\)\.a;\s*const firstId = paneNamed\(computers, paneA\)\?\.id \?\? paneA\.id;\s*const agentFacts = useAgentScopeFacts\(firstId \?\? null\);/);
  });
});
