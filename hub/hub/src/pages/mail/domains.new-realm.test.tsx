// A custom domain added in one realm's view joins that realm, so the page it opens on shows it there; added in All
// realms it is sent with no realm, as before.
import { describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, fixtureWorld, reply } from '@core';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const WAIT = { timeout: 10000 };
const REALM = fixtureWorld.realms[0]!.id;
const NEW_ID = 'd00000000000000000000b01';

async function addDomain(shell?: { realms: []; realmId: string; computers: []; setRealm: () => void }): Promise<Record<string, unknown>[]> {
  const bodies: Record<string, unknown>[] = [];
  await renderPage(page, {
    path: '/mail/domains?new=1',
    ...(shell ? { shell } : {}),
    rules: [reply(routes.domainAdd, (r) => { bodies.push((r.body ?? {}) as Record<string, unknown>); return answers.ok({ id: NEW_ID, name: 'brand.example.test' }); })],
  });
  const d = await screen.findByRole('dialog', { name: new RegExp(strings['domain.add']) }, WAIT);
  await userEvent.type(within(d).getByRole('textbox', { name: new RegExp(strings['domain.name']) }), 'brand.example.test');
  await userEvent.click(within(d).getByRole('button', { name: strings['domain.addGo'] }));
  await waitFor(() => expect(bodies.length).toBeGreaterThan(0), WAIT);
  return bodies;
}

describe('adding a custom domain', () => {
  it("in one realm's view, the domain joins that realm", async () => {
    const bodies = await addDomain({ realms: [], realmId: REALM, computers: [], setRealm: () => undefined });
    expect(bodies[0]).toMatchObject({ name: 'brand.example.test', realm_ids: [REALM] });
    cleanup();
  });

  it('in All realms, no realm is sent', async () => {
    const bodies = await addDomain();
    expect(bodies[0]).toMatchObject({ name: 'brand.example.test' });
    expect(bodies[0]).not.toHaveProperty('realm_ids');
    cleanup();
  });
});
