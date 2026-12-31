// A PATCH that carries realm_ids asks for the second factor, so the mailbox and domain forms send realm_ids only when
// the person changed the realms: the domain write cannot carry them at all, and the mailbox form sends them from its
// realm choice alone, never with another field's save (checked by what the save sends).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor } from '@app/testing';
import { answers, reply } from '@core';
import { mailTable } from './data';
import { MB_MAIN } from './fixtures';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const src = (f: string): string => readFileSync(join(import.meta.dirname, f), 'utf8');

describe('realm_ids only when the realms changed', () => {
  it('domain form: the domain write builds a body with no realm_ids, whatever it is given', () => {
    const w = mailTable.changes?.domainSet as unknown as { input: (v: Record<string, unknown>) => { body: Record<string, unknown> } };
    const body = w.input({ id: 'd1', catchAll: true, target: null, realm_ids: ['r1'], realmIds: ['r1'] }).body;
    expect(body).not.toHaveProperty('realm_ids');
    expect(src('parts/Domains.tsx')).not.toMatch(/realm_ids/);
  });

  it('mailbox form: saving the name and signature sends no realm_ids', { timeout: 20_000 }, async () => {
    const bodies: Record<string, unknown>[] = [];
    const user = userEvent.setup();
    await renderPage(page, {
      path: `/mail/addresses/${MB_MAIN}?section=identity`,
      rules: [reply(routes.mailboxSet, (r) => { bodies.push((r.body ?? {}) as Record<string, unknown>); return answers.refused(500, 'SERVER_ERROR'); })],
    });
    const name = await screen.findByLabelText(strings['box.displayName'], undefined, { timeout: 8000 });
    await user.clear(name);
    await user.type(name, 'Ada at home');
    await user.click(screen.getAllByRole('button', { name: strings['box.save'] })[0]!);
    await waitFor(() => expect(bodies.length).toBeGreaterThan(0), { timeout: 8000 });
    expect(bodies[0]).toMatchObject({ display_name: 'Ada at home' });
    for (const b of bodies) expect(b).not.toHaveProperty('realm_ids');
    cleanup();
  });
});
