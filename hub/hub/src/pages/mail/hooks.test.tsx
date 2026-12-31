// Webhooks: the new-webhook drawer says why Create waits, preselects the only computer, explains a
// Before sending that is off the plan, defaults a deciding webhook to "try again later", never offers incoming words for
// a Before sending one, and names a non-443 port as the problem it is. A webhook's page puts Edit in reach (the header,
// and the bands that need it), keeps Resume off while the target is gone, says the HTTP code of a failed test, words
// the decision of each delivery, and the list's search finds a webhook by its computer's name.
// A target-gone webhook given a new target saves and resumes at once; every decision
// kind has words; Edit says why Save waits, no computer and Before sending say so; the
// target is a link; the failed page keeps its way back; a finished test reads the webhook again and a call
// with no time shows none; a search that finds nothing says so in webhook words.
// The loading or failed page's trail links back to the list; a kept target never sends a
// state and Resume stays off; an edit never sends a computer that is gone.
import { describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, fixtureWorld, reply } from '@core';
import { hookUrlProblem } from './logic';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const WAIT = { timeout: 8000 };
const NOW = Math.floor(Date.now() / 1000);
const PC = fixtureWorld.computers[0]!;
const ONE_PC = { realms: [], realmId: 'all', computers: [{ id: PC.id, name: 'atlas' }] };
const seen = () => document.body.textContent ?? '';

describe('hook address problems', () => {
  it('a non-443 port is its own problem, with its own words', () => {
    expect(hookUrlProblem('https://hooks.example.test:8443/mail')).toBe('port');
    expect(hookUrlProblem('https://hooks.example.test:443/mail')).toBeNull();
    expect(strings['hook.urlProblem.port']).toBeTruthy();
  });
});

describe('new webhook drawer', () => {
  it('Create waits with a reason until there is a web address', async () => {
    await renderPage(page, { path: '/mail/hooks?new=1' });
    const d = await screen.findByRole('dialog', { name: new RegExp(strings['hook.add']) }, WAIT);
    expect(within(d).getAllByText(strings['need.url']).length).toBeGreaterThan(0);
    await userEvent.type(within(d).getByRole('textbox', { name: strings['hook.url'] }), 'https://hooks.example.test/in');
    await waitFor(() => expect(within(d).queryAllByText(strings['need.url'])).toHaveLength(0), WAIT);
    cleanup();
  });

  it('a deciding webhook tries again later by default; Before sending shows no incoming choice', async () => {
    const bodies: Record<string, unknown>[] = [];
    await renderPage(page, { path: '/mail/hooks?new=1', rules: [reply(routes.hookAdd, (r) => { bodies.push(r.body as Record<string, unknown>); return answers.refused(500, 'SERVER_ERROR'); })] });
    const d = await screen.findByRole('dialog', { name: new RegExp(strings['hook.add']) }, WAIT);
    await userEvent.click(within(d).getByRole('radio', { name: new RegExp(strings['hook.kind.incoming_strict']) }));
    const dTimeout = within(d).getByRole('button', { name: new RegExp(strings['hook.sec.timeout']) });
    if (dTimeout.getAttribute('aria-expanded') === 'false') await userEvent.click(dTimeout);
    expect(within(d).getByRole('radio', { name: strings['hook.onTimeout.tempfail'] })).toBeChecked();
    await userEvent.click(within(d).getByRole('radio', { name: new RegExp(strings['hook.kind.presend']) }));
    expect(within(d).queryByRole('radio', { name: strings['hook.onTimeout.spam'] })).toBeNull();
    expect(within(d).queryByRole('radio', { name: strings['hook.onTimeout.tempfail'] })).toBeNull();
    cleanup();
  });

  it('a program on my computer with no computer yet says so', async () => {
    await renderPage(page, { path: '/mail/hooks?new=1', shell: { realms: [], realmId: 'all', computers: [] } });
    const d = await screen.findByRole('dialog', { name: new RegExp(strings['hook.add']) }, WAIT);
    await userEvent.click(within(d).getByRole('radio', { name: strings['hook.target.computer'] }));
    // Said on the picker, and as the reason Create waits.
    expect((await within(d).findAllByText(strings['hook.noComputers'], undefined, WAIT)).length).toBeGreaterThan(0);
    cleanup();
  });

  it('Before sending says what happens when it does not answer, in the drawer too', async () => {
    await renderPage(page, { path: '/mail/hooks?new=1' });
    const d = await screen.findByRole('dialog', { name: new RegExp(strings['hook.add']) }, WAIT);
    await userEvent.click(within(d).getByRole('radio', { name: new RegExp(strings['hook.kind.presend']) }));
    const dTimeout = within(d).getByRole('button', { name: new RegExp(strings['hook.sec.timeout']) });
    if (dTimeout.getAttribute('aria-expanded') === 'false') await userEvent.click(dTimeout);
    expect(await within(d).findByText(strings['hook.onTimeout.presend'], undefined, WAIT)).toBeInTheDocument();
    cleanup();
  });

  it('a program on my computer: the only computer is picked', async () => {
    await renderPage(page, { path: '/mail/hooks?new=1', shell: ONE_PC });
    const d = await screen.findByRole('dialog', { name: new RegExp(strings['hook.add']) }, WAIT);
    await userEvent.click(within(d).getByRole('radio', { name: strings['hook.target.computer'] }));
    await waitFor(() => expect(within(d).getByRole('button', { name: new RegExp(strings['hook.computer']) })).toHaveTextContent('atlas'), WAIT);
    expect(within(d).queryAllByText(strings['need.computer'])).toHaveLength(0);
    cleanup();
  });
});

const hookRow = (o: Record<string, unknown>) => ({ id: '400000000000000000000009', kind: 'incoming', target_kind: 'computer', url: null, computer_id: PC.id, port: 8080, path: '/mail', mailbox_ids: [], timeout_ms: 5000, on_timeout: 'spam', state: 'active', pause_reason: null, fail_streak: 0, secret_last4: 'k3Qz', created_at: NOW - 86400, updated_at: NOW - 86400, ...o });
const rulesFor = (h: Record<string, unknown>) => [reply(routes.hooks, () => answers.ok({ items: [h] })), reply(routes.hook, () => answers.ok(h))];

async function openHeaderMenu(user: ReturnType<typeof userEvent.setup>, name: string): Promise<HTMLElement> {
  for (const m of screen.getAllByRole('button', { name: /more|actions|⋯/i })) {
    await user.click(m);
    const item = screen.queryByRole('menuitem', { name: new RegExp(name) });
    if (item) return item;
    await user.keyboard('{Escape}');
  }
  throw new Error(`no menu item ${name}`);
}

async function openEdit(user: ReturnType<typeof userEvent.setup>): Promise<void> {
  const inline = screen.queryAllByRole('button', { name: strings['hook.edit'] })[0];
  if (inline) { await user.click(inline); return; }
  const item = await openHeaderMenu(user, strings['hook.edit']);
  item.focus();
  await user.keyboard('{Enter}');
}

describe('webhook page', () => {
  it('target gone: Resume is off with the way forward, and Edit is on the band and in the header menu', async () => {
    const h = hookRow({ state: 'paused', pause_reason: 'target_gone' });
    const user = userEvent.setup();
    await renderPage(page, { path: `/mail/hooks/${h.id}`, rules: rulesFor(h) });
    await screen.findByRole('button', { name: strings['hook.sendTest'] }, WAIT);
    expect(screen.getByRole('button', { name: strings['hook.edit'] })).toBeInTheDocument();
    const resume = await openHeaderMenu(user, strings['hook.resume']);
    expect(resume.getAttribute('aria-disabled')).toBe('true');
    expect(resume).toHaveAccessibleDescription(strings['hook.editFirst']);
    expect(screen.getByRole('menuitem', { name: new RegExp(strings['hook.edit']) })).toBeInTheDocument();
    cleanup();
  });

  it('target gone: a new target saves and resumes in one go, so after a reload the webhook runs again (never Resume off for good)', async () => {
    let h: Record<string, unknown> = hookRow({ state: 'paused', pause_reason: 'target_gone' });
    const bodies: Record<string, unknown>[] = [];
    // The API's PATCH: a state sent clears the pause reason (active) or makes it the owner's (paused); none keeps it.
    const rules = [
      reply(routes.hooks, () => answers.ok({ items: [h] })),
      reply(routes.hook, () => answers.ok(h)),
      reply(routes.hookSet, (r) => {
        const b = r.body as Record<string, unknown>;
        bodies.push(b);
        const cleared = b.target_kind === 'external' ? { computer_id: null, port: null, path: null } : {};
        h = { ...h, ...cleared, ...b, pause_reason: b.state === 'active' ? null : b.state === 'paused' ? 'owner' : h.pause_reason, ...(b.state === 'active' ? { fail_streak: 0 } : {}) };
        return answers.ok(h);
      }),
    ];
    const user = userEvent.setup();
    await renderPage(page, { path: `/mail/hooks/${h.id as string}`, rules });
    await user.click((await screen.findAllByRole('button', { name: strings['hook.edit'] }, WAIT))[0]!);
    const d = await screen.findByRole('dialog', { name: new RegExp(strings['hook.edit']) }, WAIT);
    await user.click(within(d).getByRole('radio', { name: strings['hook.target.external'] }));
    await user.type(within(d).getByRole('textbox', { name: strings['hook.url'] }), 'https://hooks.example.test/new');
    await user.click(within(d).getByRole('button', { name: strings['hook.saveResume'] }));
    await waitFor(() => expect(bodies).toHaveLength(1), WAIT);
    expect(bodies[0]).toMatchObject({ state: 'active', target_kind: 'external', url: 'https://hooks.example.test/new' });
    cleanup();
    // Reload: the webhook is active again, its Pause is on in the menu and no band says the target is gone.
    await renderPage(page, { path: `/mail/hooks/${h.id as string}`, rules });
    await screen.findByRole('button', { name: strings['hook.sendTest'] }, WAIT);
    expect(seen()).not.toContain(strings['hook.targetGone']);
    const pause = await openHeaderMenu(user, strings['hook.pause']);
    expect(pause.getAttribute('aria-disabled')).not.toBe('true');
    cleanup();
  });

  it('target gone: an edit that keeps the target sends no state, and Resume stays off with the way forward', async () => {
    let h: Record<string, unknown> = hookRow({ state: 'paused', pause_reason: 'target_gone' });
    const bodies: Record<string, unknown>[] = [];
    const user = userEvent.setup();
    // The API's PATCH: an edit that sends no state keeps the pause and its reason.
    const rules = [...rulesFor(h), reply(routes.hookSet, (r) => { const b = r.body as Record<string, unknown>; bodies.push(b); h = { ...h, ...b }; return answers.ok(h); })];
    await renderPage(page, { path: `/mail/hooks/${h.id as string}`, rules });
    await user.click((await screen.findAllByRole('button', { name: strings['hook.edit'] }, WAIT))[0]!);
    const d = await screen.findByRole('dialog', { name: new RegExp(strings['hook.edit']) }, WAIT);
    expect(within(d).queryByRole('button', { name: strings['hook.saveResume'] })).toBeNull();
    // Narrow it to one mailbox (the target stays), then save.
    await user.click(within(d).getAllByRole('checkbox')[0]!);
    const save = within(d).getByRole('button', { name: strings['hook.save'] });
    await waitFor(() => expect(save.getAttribute('aria-disabled')).not.toBe('true'), WAIT);
    await user.click(save);
    await waitFor(() => expect(bodies).toHaveLength(1), WAIT);
    expect(bodies[0]).toHaveProperty('mailbox_ids');
    expect(bodies[0]).not.toHaveProperty('state');
    expect(bodies[0]).not.toHaveProperty('target_kind');
    await waitFor(() => expect(screen.queryByRole('dialog', { name: new RegExp(strings['hook.edit']) })).toBeNull(), WAIT);
    const resume = await openHeaderMenu(user, strings['hook.resume']);
    await waitFor(() => expect(resume).toHaveAccessibleDescription(strings['hook.editFirst']), WAIT);
    expect(resume.getAttribute('aria-disabled')).toBe('true');
    cleanup();
  });

  it('target gone: a path edit never sends the gone computer again; Save asks for a computer first', async () => {
    const h = hookRow({ state: 'paused', pause_reason: 'target_gone' });
    const bodies: Record<string, unknown>[] = [];
    const user = userEvent.setup();
    // The gone computer is no longer among this person's computers.
    const shell = { realms: [], realmId: 'all', computers: [{ id: '0000000000000000000000c2', name: 'vega' }] };
    await renderPage(page, { path: `/mail/hooks/${h.id}`, shell, rules: [...rulesFor(h), reply(routes.hookSet, (r) => { bodies.push(r.body as Record<string, unknown>); return answers.ok(h); })] });
    await user.click((await screen.findAllByRole('button', { name: strings['hook.edit'] }, WAIT))[0]!);
    const d = await screen.findByRole('dialog', { name: new RegExp(strings['hook.edit']) }, WAIT);
    await user.type(within(d).getByRole('textbox', { name: strings['hook.path'] }), '/v2');
    const save = within(d).getByRole('button', { name: new RegExp(`^(${strings['hook.save']}|${strings['hook.saveResume']})$`) });
    await waitFor(() => expect(save).toHaveAccessibleDescription(strings['need.computer']), WAIT);
    expect(save.getAttribute('aria-disabled')).toBe('true');
    await user.click(save);
    expect(bodies).toHaveLength(0);
    cleanup();
  });

  // the saved computer may be in another realm, past the first computers the shell lists, or that list
  // may not have come yet; a port or path edit keeps it and saves (the API checks it across the account).
  it.each([
    ['in another realm (not among the computers shown)', [{ id: '0000000000000000000000c2', name: 'vega' }]],
    ['while the computer list is still reading or failed', []],
  ] as const)('a path edit saves with the saved computer when it is %s', async (_what, computers) => {
    const h = hookRow({});
    const bodies: Record<string, unknown>[] = [];
    const user = userEvent.setup();
    const shell = { realms: [], realmId: 'all', computers: [...computers] };
    await renderPage(page, { path: `/mail/hooks/${h.id}`, shell, rules: [...rulesFor(h), reply(routes.hookSet, (r) => { bodies.push(r.body as Record<string, unknown>); return answers.ok({ ...h, ...(r.body as Record<string, unknown>) }); })] });
    await screen.findByRole('button', { name: strings['hook.sendTest'] }, WAIT);
    await openEdit(user);
    const d = await screen.findByRole('dialog', { name: new RegExp(strings['hook.edit']) }, WAIT);
    await user.type(within(d).getByRole('textbox', { name: strings['hook.path'] }), '/v2');
    const save = within(d).getByRole('button', { name: strings['hook.save'] });
    await waitFor(() => expect(save.getAttribute('aria-disabled')).not.toBe('true'), WAIT);
    expect(within(d).queryByText(strings['need.computer'])).toBeNull();
    await user.click(save);
    await waitFor(() => expect(bodies).toHaveLength(1), WAIT);
    expect(bodies[0]).toMatchObject({ target_kind: 'computer', computer_id: PC.id, path: '/mail/v2' });
    cleanup();
  });

  it('Edit webhook says why Save waits: a cleared address asks for one', async () => {
    const h = hookRow({ target_kind: 'external', url: 'https://hooks.example.test/mail', computer_id: null, port: null, path: null });
    const user = userEvent.setup();
    await renderPage(page, { path: `/mail/hooks/${h.id}`, rules: rulesFor(h) });
    await screen.findByRole('button', { name: strings['hook.sendTest'] }, WAIT);
    await openEdit(user);
    const d = await screen.findByRole('dialog', { name: new RegExp(strings['hook.edit']) }, WAIT);
    await user.clear(within(d).getByRole('textbox', { name: strings['hook.url'] }));
    await waitFor(() => expect(within(d).getAllByText(strings['need.url']).length).toBeGreaterThan(0), WAIT);
    cleanup();
  });

  it('the webhook page keeps its way back while it loads or when it did not load', async () => {
    await renderPage(page, { path: '/mail/hooks/400000000000000000000077', rules: [reply(routes.hook, () => answers.refused(500, 'SERVER_ERROR'))] });
    await waitFor(() => {
      const crumbs = document.querySelector('[aria-label="Breadcrumbs"]');
      expect(crumbs?.textContent ?? '').toContain(strings['tab.hooks']);
    }, WAIT);
    // A link back to the list (the crumb before the current one, and the folded "‹ Webhooks" of a narrow page), never
    // the current page's own plain text.
    const back = screen.getAllByRole('link', { name: strings['tab.hooks'] }).filter((a) => a.getAttribute('aria-current') !== 'page' && a.getAttribute('aria-disabled') !== 'true');
    expect(back.length).toBeGreaterThan(0);
    for (const a of back) expect(a.getAttribute('href') ?? '').toContain('/mail/hooks');
    cleanup();
  });

  it('a finished test reads the webhook again (its state may have changed)', async () => {
    const h = hookRow({ target_kind: 'external', url: 'https://hooks.example.test/mail', computer_id: null, port: null, path: null });
    const tid = 'd70000000000000000000003';
    let reads = 0;
    await renderPage(page, {
      path: `/mail/hooks/${h.id}`,
      rules: [reply(routes.hooks, () => answers.ok({ items: [h] })), reply(routes.hook, () => { reads++; return answers.ok(h); }), reply(routes.hookTest, () => answers.ok({ delivery_id: tid })),
        reply(routes.hookDeliveries, () => answers.ok({ items: [{ delivery_id: tid, at: NOW, outcome: 'connect_error', http_status: null, latency_ms: null, decision: null, message_ref: null, attempt: 1, test: true }], next_cursor: null }))],
    });
    const send = await screen.findByRole('button', { name: strings['hook.sendTest'] }, WAIT);
    const before = reads;
    await userEvent.click(send);
    await waitFor(() => expect(seen()).toContain(strings['hook.result.connect_error']), { timeout: 15000 });
    await waitFor(() => expect(reads).toBeGreaterThan(before), WAIT);
    cleanup();
  });

  it('the delivery log leaves the time blank for a call that has none (never "0 ms")', async () => {
    const h = hookRow({ target_kind: 'external', url: 'https://hooks.example.test/mail', computer_id: null, port: null, path: null });
    await renderPage(page, {
      path: `/mail/hooks/${h.id}?tab=deliveries`,
      rules: [...rulesFor(h), reply(routes.hookDeliveries, () => answers.ok({ items: [{ delivery_id: 'd70000000000000000000004', at: NOW, outcome: 'connect_error', http_status: null, latency_ms: null, decision: null, message_ref: null, attempt: 1, test: false }], next_cursor: null }))],
    });
    await waitFor(() => expect(seen()).toContain(strings['hook.result.connect_error']), WAIT);
    expect(seen()).not.toContain(strings['hook.ms'].replace('{{ms}}', '0'));
    cleanup();
  });

  it('a failed test names the HTTP code it got', async () => {
    const h = hookRow({ target_kind: 'external', url: 'https://hooks.example.test/mail', computer_id: null, port: null, path: null });
    const tid = 'd70000000000000000000001';
    await renderPage(page, {
      path: `/mail/hooks/${h.id}`,
      rules: [...rulesFor(h), reply(routes.hookTest, () => answers.ok({ delivery_id: tid })),
        reply(routes.hookDeliveries, () => answers.ok({ items: [{ delivery_id: tid, at: NOW, outcome: 'http_error', http_status: 502, latency_ms: 80, decision: null, message_ref: null, attempt: 1, test: true }], next_cursor: null }))],
    });
    await userEvent.click(await screen.findByRole('button', { name: strings['hook.sendTest'] }, WAIT));
    await waitFor(() => expect(seen()).toContain('(HTTP 502)'), { timeout: 15000 });
    cleanup();
  });

  it('a Before sending webhook says what happens when it does not answer, never the incoming choice', async () => {
    const h = hookRow({ kind: 'presend', target_kind: 'external', url: 'https://hooks.example.test/mail', computer_id: null, port: null, path: null });
    await renderPage(page, { path: `/mail/hooks/${h.id}`, rules: rulesFor(h) });
    await waitFor(() => expect(seen()).toContain(strings['hook.onTimeout.presend']), WAIT);
    expect(seen()).not.toContain(strings['hook.onTimeout.spam']);
    cleanup();
  });

  it('the delivery log words each decision', async () => {
    const h = hookRow({ target_kind: 'external', url: 'https://hooks.example.test/mail', computer_id: null, port: null, path: null });
    await renderPage(page, {
      path: `/mail/hooks/${h.id}?tab=deliveries`,
      rules: [...rulesFor(h), reply(routes.hookDeliveries, () => answers.ok({ items: [{ delivery_id: 'd70000000000000000000002', at: NOW, outcome: 'ok', http_status: 200, latency_ms: 80, decision: 'quarantine', message_ref: null, attempt: 1, test: false }], next_cursor: null }))],
    });
    await waitFor(() => expect(seen()).toContain(strings['verdict.action.quarantine']), WAIT);
    cleanup();
  });

  it('the delivery log words the decisions of Before sending and checked-first webhooks', async () => {
    const h = hookRow({ kind: 'presend', target_kind: 'external', url: 'https://hooks.example.test/mail', computer_id: null, port: null, path: null });
    const row = (n: number, decision: string) => ({ delivery_id: `d7000000000000000000001${n}`, at: NOW - n, outcome: 'ok', http_status: 200, latency_ms: 80, decision, message_ref: null, attempt: 1, test: false });
    await renderPage(page, {
      path: `/mail/hooks/${h.id}?tab=deliveries`,
      rules: [...rulesFor(h), reply(routes.hookDeliveries, () => answers.ok({ items: ['approve', 'block', 'edit', 'accept', 'reject'].map((x, i) => row(i, x)), next_cursor: null }))],
    });
    await waitFor(() => expect(seen()).toContain(strings['verdict.action.approve']), WAIT);
    for (const k of ['block', 'edit', 'accept', 'reject'] as const) expect(seen()).toContain(strings[`verdict.action.${k}`]);
    expect(seen()).not.toContain(strings['verdict.action.other']);
    cleanup();
  });

  it('a webhook in the list opens from its target, a link to its page', async () => {
    const h = hookRow({});
    await renderPage(page, { path: '/mail/hooks', rules: rulesFor(h), shell: ONE_PC });
    await waitFor(() => expect(screen.getAllByRole('link').some((a) => (a.getAttribute('href') ?? '').includes(`/mail/hooks/${h.id}`))).toBe(true), WAIT);
    cleanup();
  });

  // A handful stands as drawn ways, with nothing to search: the search comes with the ninth. One of these goes to atlas.
  const nine = () => [reply(routes.hooks, () => answers.ok({ items: Array.from({ length: 9 }, (_, i) => hookRow({ id: `40000000000000000000001${i}`, ...(i === 0 ? {} : { target_kind: 'external', url: `https://app${i}.example.test/mail`, computer_id: null, port: null, path: null }) })) }))];

  it('searching for nothing there says no webhook matches', async () => {
    await renderPage(page, { path: '/mail/hooks', rules: nine(), shell: ONE_PC });
    await waitFor(() => expect(seen()).toContain('atlas'), WAIT);
    await userEvent.type(screen.getAllByRole('searchbox')[0]!, 'zzzz');
    await waitFor(() => expect(seen()).toContain(strings['hook.noMatchList']), WAIT);
    cleanup();
  });

  it('the list finds a webhook by its computer name', async () => {
    await renderPage(page, { path: '/mail/hooks', rules: nine(), shell: ONE_PC });
    await waitFor(() => expect(seen()).toContain('atlas'), WAIT);
    await userEvent.type(screen.getAllByRole('searchbox')[0]!, 'atlas');
    await waitFor(() => expect(screen.getByRole('searchbox')).toHaveValue('atlas'), WAIT);
    // The others go, the one on atlas stays.
    await waitFor(() => expect(seen()).not.toContain('app1.example.test'), WAIT);
    expect(screen.queryByText(strings['hook.noMatchList'])).toBeNull();
    expect(seen()).toContain('atlas');
    cleanup();
  });
});
