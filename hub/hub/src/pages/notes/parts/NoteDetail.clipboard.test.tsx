// Vitest: an open note's frame may read this device's clipboard only when core says the note's computer's project
// (`projectId`) is the signed-in account's own (useOwnProject true). Not own, or no project id: no clipboard-read. While
// that is still read (null) no frame is drawn.
// eslint-disable-next-line no-restricted-imports -- a router for a part rendered without its page (its side window reads the location), not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterContextProvider } from '@tanstack/react-router';
import { cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Core from '@core';
import { renderPage, screen, userEvent, within } from '@app/testing';
import type { Row } from '../types';

const PID = 'c'.repeat(24);
const CID = 'd'.repeat(24);
const BASE = `https://${PID}-${CID}-notes-1.n12.cloud.example`;
const OWN = 'clipboard-read; clipboard-write; fullscreen; autoplay';
const SHARED = 'clipboard-write; fullscreen; autoplay';

const m = vi.hoisted(() => ({ own: false as boolean | null, asked: [] as string[] }));
// Whose project it is comes from core (core/project-owner.test.ts covers the read): the test decides.
vi.mock('@core', async (orig) => ({
  ...(await orig<typeof Core>()),
  useOwnProject: (pid: string) => { m.asked.push(pid); return pid ? m.own : false; },
}));

const { NoteDetail } = await import('./NoteDetail');
const { CoreQueryProvider, fixtureWorld } = await import('@core');
const { default: page } = await import('../page');
const { default: strings } = await import('../strings.en.json');

// The note's side window reads the address: a router for the part drawn without its page.
const router = createRouter({ routeTree: createRootRoute(), history: createMemoryHistory({ initialEntries: ['/notes'] }) });

const row: Row = {
  id: `${CID}~${'e'.repeat(24)}`, computerId: CID, computer: 'atlas', userId: 'f'.repeat(24),
  note: { id: 'e'.repeat(24), title: 'Plan', section: 'Work', at: null, hasBody: true }, title: 'Plan', section: 'Work', at: null,
};
const show = (projectId: string = PID) => {
  const el = (id: string) => (
    <RouterContextProvider router={router}>
      <CoreQueryProvider><NoteDetail row={row} computer={{ id: CID, projectId: PID, name: 'atlas', state: 'running' }} nb={undefined} api={{} as never} base={BASE} projectId={id} onOpenTab={() => undefined} onOpenNote={() => undefined} menu={[]} /></CoreQueryProvider>
    </RouterContextProvider>
  );
  const v = render(el(projectId));
  return { again: () => v.rerender(el(projectId)) };
};
const frame = () => document.querySelector('iframe');

beforeEach(() => {
  m.own = false;
  m.asked = [];
});
afterEach(cleanup);

describe('an open note\'s clipboard grant', () => {
  it('the account\'s own project: clipboard-read too, asked about the computer\'s own project', () => {
    m.own = true;
    show();
    expect(frame()?.getAttribute('allow')).toBe(OWN);
    expect(m.asked).toContain(PID);
  });

  it('not own (another account\'s project, a failed read, no account): everything but clipboard-read', () => {
    m.own = false;
    show();
    expect(frame()?.getAttribute('allow')).toBe(SHARED);
  });

  it('no project id: not own, whatever else', () => {
    m.own = true;
    show('');
    expect(frame()?.getAttribute('allow')).toBe(SHARED);
  });

  it('no frame while ownership is read; then a new frame with the grant its answer allows', () => {
    m.own = null;
    const v = show();
    expect(frame()).toBeNull();
    m.own = true;
    v.again();
    expect(frame()?.getAttribute('allow')).toBe(OWN);
  });
});

describe('the Notes page asks about the selected note\'s computer\'s own project', () => {
  it('opening a note passes that computer\'s project id, and the grant follows the answer', async () => {
    m.own = true;
    await renderPage(page, {});
    const table = await screen.findByRole('table', { name: strings.table }, { timeout: 8000 });
    await userEvent.click(await within(table).findByRole('row', { name: /Weekly plan/ }, { timeout: 8000 }));
    const f = (await screen.findByTitle('Note: Weekly plan', undefined, { timeout: 8000 })) as HTMLIFrameElement;
    const host = new URL(f.getAttribute('src') ?? '').hostname;
    const computer = fixtureWorld.computers.find((c) => host.includes(`-${c.id}-`));
    expect(computer).toBeDefined();
    expect(m.asked).toContain(computer!.project_id);
    expect(f.getAttribute('allow')).toBe(OWN);
  }, 30000);
});
