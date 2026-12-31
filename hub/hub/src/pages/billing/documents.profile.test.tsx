// Vitest: Billing > Documents, the billing details (documents/fixtures.ts: Acme Client Ltd, revision 1). The card shows the
// name, the country and the tax ID masked. The editor sends only what changed against the revision it opened on, an emptied
// optional field as null, international text as typed; a missing required field is named and nothing is sent; Save is off
// while nothing changed. A revision that moved meanwhile is a conflict: nothing is overwritten, the comparison shows both
// values, and Keep my changes saves over the new revision with only the fields this person changed; while the details are
// read again Save is off, and a failed re-read compares nothing. Clear asks first and sends a clear alone; refused because
// the details moved, it says so and stays off until they are read again; details moving while it asks close it. A first
// save sends one PATCH against revision 0, and a save reads the documents again. Request replacement asks about the
// details it opened on: details moving while it asks close it with a notice and send nothing.
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, reply, type FixtureRule } from '@core';
import { resetChanges } from '@core/changes';
import { beforeEach, describe, expect, it } from 'vitest';
import { docRoutes } from './documents/data';
import { ADA_PROFILE, DOC_IDS, docRules, docsSent, resetDocsFixture } from './documents/fixtures';
import page from './page';
import s from './strings.en.json';

const T = { timeout: 20000 };
const PATH = '/billing?view=documents';
const saves = () => docsSent.filter((x) => x.route === 'saveProfile').map((x) => x.body as Record<string, unknown>);
/** The form, in place in the card of the billing details. */
const drawer = (name: string) => screen.findByRole('group', { name }, T);
const field = (d: HTMLElement, name: string) => within(d).getByRole('textbox', { name: new RegExp(`^${name}(?! line)`) });

async function openEditor() {
  await screen.findByText('Acme Client Ltd', undefined, T);
  await userEvent.click(await screen.findByRole('button', { name: s['doc.profile.edit'] }, T));
  return drawer(s['doc.edit.title']);
}
async function press(d: HTMLElement, name: string) {
  const b = await within(d).findByRole('button', { name }, T);
  await userEvent.click(b);
}

beforeEach(() => {
  resetChanges();
  resetDocsFixture();
});

describe('Documents: billing details', { timeout: 90_000 }, () => {
  it('the card shows the name and the tax ID masked, never in full', async () => {
    await renderPage(page, { path: PATH });
    await screen.findByText('Acme Client Ltd', undefined, T);
    await screen.findByText('••••9990', undefined, T);
    expect(screen.queryByText('PT 509 999 990')).toBeNull();
  });

  it('a save sends only the changed fields, an emptied optional one as null, international text as typed', async () => {
    await renderPage(page, { path: PATH });
    const d = await openEditor();
    await userEvent.clear(field(d, s['doc.f.city']));
    await userEvent.type(field(d, s['doc.f.city']), 'Zürich');
    await userEvent.clear(field(d, s['doc.f.attention']));
    await press(d, s['doc.edit.save']);
    await waitFor(() => expect(saves()).toHaveLength(1), T);
    const b = saves()[0]!;
    expect(b).toMatchObject({ expected_version: 1, city: 'Zürich', attention: null });
    expect(String(b.change_ref)).toMatch(/^[0-9a-f]{32}$/);
    expect(Object.keys(b).sort()).toEqual(['attention', 'change_ref', 'city', 'expected_version']);
    await waitFor(() => expect(screen.queryByRole('group', { name: s['doc.edit.title'] })).toBeNull(), T);
    // The card then shows the new details at once, never the old ones again.
    expect(screen.queryByText(/Lisbon/)).toBeNull();
  });

  it('Save is off while nothing changed', async () => {
    await renderPage(page, { path: PATH });
    const d = await openEditor();
    const save = await within(d).findByRole('button', { name: s['doc.edit.save'] }, T);
    expect(save).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(save);
    expect(saves()).toHaveLength(0);
  });

  it('a missing required field is named and nothing is sent', async () => {
    await renderPage(page, { path: PATH });
    const d = await openEditor();
    await userEvent.clear(field(d, s['doc.f.legal_name']));
    await press(d, s['doc.edit.save']);
    await within(d).findAllByText(s['doc.problem.required'], undefined, T);
    expect(saves()).toHaveLength(0);
  });

  it('a revision that moved is a conflict: nothing overwritten, both values compared, Keep my changes saves over the new revision', async () => {
    await renderPage(page, { state: 'documents-conflict', path: PATH });
    const d = await openEditor();
    await userEvent.clear(field(d, s['doc.f.city']));
    await userEvent.type(field(d, s['doc.f.city']), 'Coimbra');
    await press(d, s['doc.edit.save']);
    await within(d).findByText(s['doc.conflict.text'], undefined, T);
    await within(d).findByText('Saved: Porto · Yours: Coimbra', undefined, T);
    expect(saves()).toHaveLength(1);
    await press(d, s['doc.conflict.keepMine']);
    await press(d, s['doc.edit.save']);
    await waitFor(() => expect(saves()).toHaveLength(2), T);
    expect(saves()[1]).toMatchObject({ expected_version: 2, city: 'Coimbra' });
  });

  it('Use saved details drops the draft for the details saved now', async () => {
    await renderPage(page, { state: 'documents-conflict', path: PATH });
    const d = await openEditor();
    await userEvent.clear(field(d, s['doc.f.city']));
    await userEvent.type(field(d, s['doc.f.city']), 'Coimbra');
    await press(d, s['doc.edit.save']);
    await within(d).findByText(s['doc.conflict.text'], undefined, T);
    await press(d, s['doc.conflict.takeSaved']);
    await waitFor(() => expect(field(d, s['doc.f.city'])).toHaveValue('Porto'), T);
    expect(saves()).toHaveLength(1);
  });

  it('Clear asks first, then sends a clear alone; the card then says none are saved', async () => {
    await renderPage(page, { path: PATH });
    await screen.findByText('Acme Client Ltd', undefined, T);
    await userEvent.click(await screen.findByRole('button', { name: s['doc.profile.clear'] }, T));
    const q = await screen.findByRole('alertdialog', { name: s['doc.clear.title'] }, T).catch(() => screen.findByRole('dialog', { name: s['doc.clear.title'] }, T));
    expect(saves()).toHaveLength(0);
    await press(q, s['doc.clear.confirm']);
    await waitFor(() => expect(saves()).toHaveLength(1), T);
    expect(saves()[0]).toMatchObject({ expected_version: 1, clear: true });
    expect(Object.keys(saves()[0]!).sort()).toEqual(['change_ref', 'clear', 'expected_version']);
    await screen.findByText(s['doc.profile.none'], undefined, T);
  });

  it('with none saved, Add billing details opens an empty editor; a missing country is named and nothing is sent', async () => {
    await renderPage(page, { state: 'documents-none', path: PATH });
    await screen.findByText(s['doc.profile.none'], undefined, T);
    await userEvent.click(await screen.findByRole('button', { name: s['doc.profile.add'] }, T));
    const d = await drawer(s['doc.edit.titleNew']);
    await userEvent.type(field(d, s['doc.f.legal_name']), 'Acme Client Ltd');
    await userEvent.type(field(d, s['doc.f.address_line1']), '12 Harbour Street');
    await userEvent.type(field(d, s['doc.f.city']), 'Lisbon');
    await press(d, s['doc.edit.save']);
    // No country yet: named, nothing sent.
    await within(d).findAllByText(s['doc.problem.required'], undefined, T);
    expect(saves()).toHaveLength(0);
  });

  for (const buyer of ['company', 'individual'] as const) {
    it(`the first save (${buyer}) sends one PATCH against revision 0 with every filled field and nothing else`, async () => {
      await renderPage(page, { state: 'documents-none', path: PATH });
      await userEvent.click(await screen.findByRole('button', { name: s['doc.profile.add'] }, T));
      const d = await drawer(s['doc.edit.titleNew']);
      if (buyer === 'individual') await userEvent.click(within(d).getByRole('radio', { name: s['doc.buyer.individual'] }));
      await userEvent.type(field(d, s[buyer === 'company' ? 'doc.f.legal_name' : 'doc.f.full_name']), 'Ada Lovelace');
      await userEvent.type(field(d, s['doc.f.address_line1']), '12 Harbour Street');
      await userEvent.type(field(d, s['doc.f.city']), 'Lisbon');
      await userEvent.type(field(d, s['doc.f.tax_id']), 'PT 509 999 990');
      await userEvent.click(within(d).getByRole('button', { name: new RegExp(s['doc.f.country_code']) }));
      await userEvent.click(await screen.findByRole('option', { name: /\(PT\)/ }, T));
      await press(d, s['doc.edit.save']);
      await waitFor(() => expect(saves()).toHaveLength(1), T);
      const b = saves()[0]!;
      expect(b).toMatchObject({ expected_version: 0, buyer_type: buyer, legal_name: 'Ada Lovelace', address_line1: '12 Harbour Street', city: 'Lisbon', country_code: 'PT', tax_id: 'PT 509 999 990' });
      expect(Object.keys(b).sort()).toEqual(['address_line1', 'buyer_type', 'change_ref', 'city', 'country_code', 'expected_version', 'legal_name', 'tax_id']);
      await screen.findByText('Ada Lovelace', undefined, T);
      expect(saves()).toHaveLength(1);
    });
  }
});

const SAVED_AT = '2026-12-01T10:00:00.000Z';

describe('Documents: what a save reads again', { timeout: 90_000 }, () => {
  it('after the first save, a document read before it shows Request replacement at once (its detail is read again)', async () => {
    await renderPage(page, { state: 'documents-none', path: `${PATH}&docsel=${DOC_IDS.noBuyer}` });
    const doc = await screen.findByRole('dialog', { name: 'Invoice INV-20261214-000002' }, T);
    await within(doc).findAllByText('$20.00', undefined, T);
    expect(within(doc).queryByRole('button', { name: s['doc.reissue.action'] })).toBeNull();
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog', { name: /^Invoice / })).toBeNull(), T);
    await userEvent.click(await screen.findByRole('button', { name: s['doc.profile.add'] }, T));
    const d = await drawer(s['doc.edit.titleNew']);
    await userEvent.type(field(d, s['doc.f.legal_name']), 'Acme Client Ltd');
    await userEvent.type(field(d, s['doc.f.address_line1']), '12 Harbour Street');
    await userEvent.type(field(d, s['doc.f.city']), 'Lisbon');
    await userEvent.click(within(d).getByRole('button', { name: new RegExp(s['doc.f.country_code']) }));
    await userEvent.click(await screen.findByRole('option', { name: /\(PT\)/ }, T));
    const lists = () => docsSent.filter((x) => x.route === 'list').length;
    const before = lists();
    await press(d, s['doc.edit.save']);
    await waitFor(() => expect(screen.queryByRole('group', { name: s['doc.edit.titleNew'] })).toBeNull(), T);
    // The list (whether each document may be replaced now) is read again by the save itself.
    await waitFor(() => expect(lists()).toBeGreaterThan(before), T);
    await userEvent.click(await screen.findByText('INV-20261214-000002', undefined, T));
    const again = await screen.findByRole('dialog', { name: 'Invoice INV-20261214-000002' }, T);
    await within(again).findByRole('button', { name: s['doc.reissue.action'] }, T);
  });
});

/** A billing-details server of the test's own: another writer moves it (`st`), its GET can be held or fail, and every
 *  GET and PATCH is counted. */
function profileServer() {
  const st = {
    version: 1,
    profile: { ...ADA_PROFILE } as Record<string, unknown>,
    ref: 'a'.repeat(32),
    gets: 0,
    failGet: false,
    hold: null as Promise<void> | null,
    patches: [] as Record<string, unknown>[],
  };
  const rules = [
    reply(docRoutes.profile, async () => {
      st.gets += 1;
      if (st.hold) await st.hold;
      if (st.failGet) return answers.refused(500, 'INTERNAL_ERROR');
      return answers.ok({ statusCode: 200, data: { version: st.version, profile: st.profile, updated_at: SAVED_AT, change_ref: st.ref } });
    }),
    reply(docRoutes.saveProfile, (req) => {
      const b = { ...(req.body as Record<string, unknown>) };
      st.patches.push(b);
      if (b.expected_version !== st.version) return { status: 409, body: { error: 'BILLING_PROFILE_CHANGED', data: { current_version: st.version } } };
      const { expected_version: _v, change_ref: ref, ...fields } = b;
      st.profile = { ...st.profile, ...fields };
      st.version += 1;
      st.ref = String(ref);
      return answers.ok({ statusCode: 200, data: { version: st.version, profile: st.profile, updated_at: SAVED_AT, change_ref: st.ref } });
    }),
  ];
  /** Another tab saves: a new revision with these fields. */
  const other = (fields: Record<string, unknown>) => {
    st.version += 1;
    st.profile = { ...st.profile, ...fields };
    st.ref = 'b'.repeat(32);
  };
  return { st, rules, other };
}

describe('Documents: billing details after a refused save', { timeout: 90_000 }, () => {
  async function refusedSave(rules: readonly FixtureRule[], before: () => void) {
    await renderPage(page, { path: PATH, rules });
    const d = await openEditor();
    await userEvent.clear(field(d, s['doc.f.city']));
    await userEvent.type(field(d, s['doc.f.city']), 'Coimbra');
    before();
    await press(d, s['doc.edit.save']);
    return d;
  }

  it('while the details are read again after a conflict, Save is off and a press sends nothing', async () => {
    const srv = profileServer();
    let release!: () => void;
    const d = await refusedSave(srv.rules, () => {
      srv.other({ tax_id: 'PT 111 222 333' });
      srv.st.hold = new Promise<void>((r) => (release = r));
    });
    await waitFor(() => expect(srv.st.patches).toHaveLength(1), T);
    const save = await within(d).findByRole('button', { name: s['doc.edit.save'] }, T);
    await waitFor(() => expect(save).toHaveAttribute('aria-disabled', 'true'), T);
    await userEvent.click(save);
    await new Promise((r) => setTimeout(r, 200));
    expect(srv.st.patches).toHaveLength(1);
    srv.st.hold = null;
    release();
    await within(d).findByText(s['doc.conflict.text'], undefined, T);
    expect(srv.st.patches).toHaveLength(1);
  });

  it('a re-read that fails compares nothing and sends nothing; Try again only reads, then compares', async () => {
    const srv = profileServer();
    const d = await refusedSave(srv.rules, () => {
      srv.other({ city: 'Porto' });
      srv.st.failGet = true;
    });
    await waitFor(() => expect(srv.st.patches).toHaveLength(1), T);
    await within(d).findAllByText(s['doc.profile.failed'], undefined, T);
    const again = await within(d).findByRole('button', { name: s['action.tryAgain'] }, T);
    expect(within(d).queryByText(s['doc.conflict.text'])).toBeNull();
    expect(within(d).queryByText(/^Saved: /)).toBeNull();
    const save = within(d).getByRole('button', { name: s['doc.edit.save'] });
    expect(save).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(save);
    expect(srv.st.patches).toHaveLength(1);
    srv.st.failGet = false;
    const gets = srv.st.gets;
    await userEvent.click(again);
    await within(d).findByText('Saved: Porto · Yours: Coimbra', undefined, T);
    expect(srv.st.gets).toBeGreaterThan(gets);
    expect(srv.st.patches).toHaveLength(1);
  });

  it('Keep my changes keeps only the fields this person changed: another writer\'s tax ID is never undone', async () => {
    const srv = profileServer();
    const d = await refusedSave(srv.rules, () => srv.other({ tax_id: 'PT 111 222 333' }));
    await within(d).findByText(s['doc.conflict.text'], undefined, T);
    await press(d, s['doc.conflict.keepMine']);
    await press(d, s['doc.edit.save']);
    await waitFor(() => expect(srv.st.patches).toHaveLength(2), T);
    const b = srv.st.patches[1]!;
    expect(b).toMatchObject({ expected_version: 2, city: 'Coimbra' });
    expect(b).not.toHaveProperty('tax_id');
    expect(Object.keys(b).sort()).toEqual(['change_ref', 'city', 'expected_version']);
  });

  it('Clear refused because the details moved says so, stays off until they are read again, then clears and the notice goes', async () => {
    await renderPage(page, { path: PATH, rules: docRules({ save: 'conflict' }) });
    await screen.findByText('Acme Client Ltd', undefined, T);
    const clearOnce = async () => {
      await userEvent.click(await screen.findByRole('button', { name: s['doc.profile.clear'] }, T));
      const q = await screen.findByRole('alertdialog', { name: s['doc.clear.title'] }, T).catch(() => screen.findByRole('dialog', { name: s['doc.clear.title'] }, T));
      await press(q, s['doc.clear.confirm']);
    };
    await clearOnce();
    await screen.findByText(s['doc.gen.changed'], undefined, T);
    expect(screen.queryByText(s['doc.profile.clearFailed'])).toBeNull();
    // The details were read again (revision 2): Clear is open again and sends that revision.
    await waitFor(() => expect(screen.getByRole('button', { name: s['doc.profile.clear'] })).not.toHaveAttribute('aria-disabled', 'true'), T);
    await clearOnce();
    await waitFor(() => expect(saves()).toHaveLength(2), T);
    expect(saves()[1]).toMatchObject({ expected_version: 2, clear: true });
    await screen.findByText(s['doc.profile.none'], undefined, T);
    expect(screen.queryByText(s['doc.gen.changed'])).toBeNull();
  });

  it('the details moving while Clear asks close the dialog and say so; nothing is sent', async () => {
    const srv = profileServer();
    const r = await renderPage(page, { path: PATH, rules: srv.rules });
    await screen.findByText('Acme Client Ltd', undefined, T);
    await userEvent.click(await screen.findByRole('button', { name: s['doc.profile.clear'] }, T));
    await screen.findByRole('alertdialog', { name: s['doc.clear.title'] }, T).catch(() => screen.findByRole('dialog', { name: s['doc.clear.title'] }, T));
    srv.other({ legal_name: 'Acme Holdings Ltd' });
    await act(() => r.queryClient.invalidateQueries());
    await waitFor(() => expect(screen.queryByRole('alertdialog', { name: s['doc.clear.title'] }) ?? screen.queryByRole('dialog', { name: s['doc.clear.title'] })).toBeNull(), T);
    await screen.findByText(s['doc.gen.changed'], undefined, T);
    expect(srv.st.patches).toHaveLength(0);
  });
});

describe('Documents: Request replacement asks about the details it opened on', { timeout: 90_000 }, () => {
  it('details moving while it asks close it with a notice, and nothing is sent', async () => {
    const srv = profileServer();
    const r = await renderPage(page, { path: `${PATH}&docsel=${DOC_IDS.noBuyer}`, rules: srv.rules });
    const d = await screen.findByRole('dialog', { name: 'Invoice INV-20261214-000002' }, T);
    await userEvent.click(await within(d).findByRole('button', { name: s['doc.reissue.action'] }, T));
    const name = 'Replace INV-20261214-000002?';
    await screen.findByRole('alertdialog', { name }, T).catch(() => screen.findByRole('dialog', { name }, T));
    srv.other({ legal_name: 'Acme Holdings Ltd' });
    await act(() => r.queryClient.invalidateQueries());
    await waitFor(() => expect(screen.queryByRole('alertdialog', { name }) ?? screen.queryByRole('dialog', { name })).toBeNull(), T);
    await within(d).findByText(s['doc.reissue.changed'], undefined, T);
    expect(docsSent.filter((x) => x.route === 'reissue')).toHaveLength(0);
  });

  // The revision sent is the one it opened on: a new revision with the same details (another tab saved nothing new)
  // closes it too, so Replace can never send a revision it did not show.
  it('a new revision with the same details closes it too; reopened, it sends the new revision', async () => {
    const srv = profileServer();
    const r = await renderPage(page, { path: `${PATH}&docsel=${DOC_IDS.noBuyer}`, rules: srv.rules });
    const d = await screen.findByRole('dialog', { name: 'Invoice INV-20261214-000002' }, T);
    const name = 'Replace INV-20261214-000002?';
    const ask = async () => {
      await userEvent.click(await within(d).findByRole('button', { name: s['doc.reissue.action'] }, T));
      return screen.findByRole('alertdialog', { name }, T).catch(() => screen.findByRole('dialog', { name }, T));
    };
    await ask();
    srv.other({});
    await act(() => r.queryClient.invalidateQueries());
    await waitFor(() => expect(screen.queryByRole('alertdialog', { name }) ?? screen.queryByRole('dialog', { name })).toBeNull(), T);
    await within(d).findByText(s['doc.reissue.changed'], undefined, T);
    expect(docsSent.filter((x) => x.route === 'reissue')).toHaveLength(0);
    const q = await ask();
    await userEvent.click(within(q).getByRole('button', { name: s['doc.reissue.confirm'] }));
    await waitFor(() => expect(docsSent.filter((x) => x.route === 'reissue')).toHaveLength(1), T);
    expect(docsSent.filter((x) => x.route === 'reissue')[0]!.body).toEqual({ expected_profile_version: 2 });
  });
});
