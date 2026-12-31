// A real computer's overview names no port of a program that has a single one. Its address stands on the Programs page all the same:
// the port is read from the program itself, and only when something listens there (core/programPorts.test.ts has the rules).
// drawn: three reads meet on the page (overview, the programs, what listens); only the page shows that the address comes out.
import { expect, it } from 'vitest';
import { answers, programRoutes, reply } from '@core';
import { renderPage, waitFor } from '@app/testing';
import { many } from './fixtures';
import page from './page';

const overview = { ...many, programs: many.programs.map((p) => (p.port_range || p.hoody_kit ? p : { ...p, instances: (p.instances ?? []).map((i) => ({ ...i, port: null })) })) };

it('a running web program shows its address though the overview names no port', async () => {
  await renderPage(page, { path: '/programs?sel=prog:1', rules: [
    reply(programRoutes.overview, answers.ok(overview)),
    reply(programRoutes.list, () => answers.ok({ success: true, programs: [{ id: 1, name: 'web', command: 'node server.js --port 3000', environment: {}, hoody_kit: false }] })),
  ] });
  await waitFor(() => expect(document.querySelector('li[data-hub-item="3000"]')).not.toBeNull(), { timeout: 20_000 });
}, 60_000);
