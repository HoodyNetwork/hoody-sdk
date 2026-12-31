// Vitest: the person's own metadata and the palette's New command. The inspector shows
// metadata values; New may set metadata; Replace keeps it unless "Change metadata" is ticked, which edits or clears
// it. The Hub's own keys (encrypted, write_id) are never the person's to set and are always written by the Hub.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, renderPage, screen, userEvent, waitFor } from '@app/testing';
import { showToast } from '@kit';
import page from './page';
import strings from './strings.en.json';
import { requestLog, resetFixtureVaults } from './fixtures';
import { detailPairs, metadataText, pairsProblem, pairsText, parseMetadata, writeMetadata } from './logic';
import { resetChanges } from '@core/changes';

vi.mock('@kit', async (orig) => ({ ...(await orig<Record<string, unknown>>()), showToast: vi.fn() }));

beforeEach(() => {
  resetChanges();
  resetFixtureVaults();
  requestLog.length = 0;
  vi.stubGlobal('isSecureContext', true);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.mocked(showToast).mockClear();
});

type PutBody = { value: string; metadata: Record<string, unknown> };
const puts = () => requestLog.filter((r) => r.method === 'PUT');
const lastPut = () => puts().at(-1)!.body as PutBody;
const fill = (text: string) => text.replace(/[{[]/g, (c) => c + c); // userEvent.type treats { and [ as keys
// Metadata, "Details" to the person, sits in a closed fold; role queries see only what the fold shows.
const advanced = () => screen.getByRole('button', { name: new RegExp(strings['edit.advancedDesc']) });
const press = (key: 'details.add' | 'details.example' | 'details.asJson' | 'details.asRows' | 'edit.save') => userEvent.click(screen.getByRole('button', { name: strings[key] }));
/** The fields of a row, and the row's own words: "Name of detail 1". */
const cell = (key: 'details.nameN' | 'details.valueN', n: number) => screen.getByRole<HTMLInputElement>('textbox', { name: strings[key].replace('{{n}}', String(n)) });
const rowName = () => screen.queryByRole('textbox', { name: strings['details.nameN'].replace('{{n}}', '1') });
/** The details as JSON, the second way. */
const metaBox = () => {
  const toJson = screen.queryByRole('button', { name: strings['details.asJson'] });
  if (toJson) fireEvent.click(toJson);
  return screen.getByRole<HTMLTextAreaElement>('textbox', { name: strings['details.json'] });
};
const example = { [strings['details.eg1.name']]: strings['details.eg1.value'], [strings['details.eg2.name']]: strings['details.eg2.value'] };
const newEntry = async () => {
  await renderPage(page, { path: '/vault?edit=new' });
  await userEvent.type(await screen.findByLabelText(strings['edit.name']), 'api-key');
  await userEvent.type(screen.getByLabelText(strings['edit.value']), 'fixture-new-value');
  await userEvent.click(advanced());
};

describe('metadata in the inspector', () => {
  it('shows each of the person’s metadata values, not just the names', async () => {
    await renderPage(page, { path: '/vault?sel=deploy.notes' });
    expect(await screen.findByText(strings['detail.metadata'])).toBeInTheDocument();
    expect(screen.getByText('owner')).toBeInTheDocument();
    expect(screen.getByText('ops')).toBeInTheDocument();
  });

  it('never lists the Hub’s own keys as the person’s metadata', async () => {
    await renderPage(page, { path: '/vault?sel=db-password' });
    await screen.findByText(strings['detail.facts']);
    expect(screen.queryByText(strings['detail.metadata'])).toBeNull();
    expect(screen.queryByText('encrypted')).toBeNull();
  });
});

describe('details as rows', () => {
  it('sends the named rows as text, and leaves an empty row out', async () => {
    await newEntry();
    await userEvent.type(cell('details.nameN', 1), 'renew');
    await userEvent.type(cell('details.valueN', 1), '90');
    await press('details.add');
    expect(cell('details.nameN', 2)).toHaveFocus();
    await press('edit.save');
    await waitFor(() => expect(puts()).toHaveLength(1));
    expect(lastPut().metadata).toEqual({ renew: '90', write_id: expect.any(String) });
  });

  it('the example fills two rows, is offered only while nothing is written, and reads the same as JSON and back', async () => {
    await newEntry();
    expect(cell('details.nameN', 1)).toHaveAttribute('placeholder', strings['details.eg1.name']);
    await press('details.example');
    expect(cell('details.valueN', 2)).toHaveValue(strings['details.eg2.value']);
    expect(screen.queryByRole('button', { name: strings['details.example'] })).toBeNull();
    expect(JSON.parse(metaBox().value)).toEqual(example);
    await press('details.asRows');
    expect(cell('details.nameN', 2)).toHaveValue(strings['details.eg2.name']);
    await press('edit.save');
    await waitFor(() => expect(puts()).toHaveLength(1));
    expect(lastPut().metadata).toEqual({ ...example, write_id: expect.any(String) });
  });

  it('a text without a name, or one name twice, is said at Save and nothing is sent; no way to JSON would drop it', async () => {
    await newEntry();
    await userEvent.type(cell('details.valueN', 1), 'lost?');
    expect(screen.queryByText(strings['meta.rowName'])).toBeNull();
    expect(screen.getByRole('button', { name: strings['details.asJson'] })).toBeDisabled();
    await press('edit.save');
    expect(await screen.findByText(strings['meta.rowName'])).toBeVisible();
    await userEvent.type(cell('details.nameN', 1), 'a');
    expect(screen.queryByText(strings['meta.rowName'])).toBeNull();
    await press('details.add');
    await userEvent.type(cell('details.nameN', 2), 'a');
    expect(screen.getByText(strings['meta.rowTwice'])).toBeVisible();
    await press('edit.save');
    expect(puts()).toHaveLength(0);
  });

  it('Discard empties the rows, also a half filled one', async () => {
    await newEntry();
    await userEvent.type(cell('details.valueN', 1), 'half');
    await userEvent.click(screen.getByRole('button', { name: /^Discard/ }));
    await waitFor(() => expect(cell('details.valueN', 1)).toHaveValue(''));
  });

  it('a number, a list or broken JSON never becomes rows', async () => {
    expect(detailPairs('{"a":"b"}')).toEqual([['a', 'b']]);
    expect(detailPairs('')).toEqual([]);
    for (const text of ['{"n":2}', '{"a":["b"]}', '{"a":null}', 'not json', '{"encrypted":"x"}']) expect(detailPairs(text)).toBeNull();
    expect(pairsText([{ key: ' a ', value: 'b' }, { key: '', value: '' }])).toBe('{\n  "a": "b"\n}');
    expect(pairsText([{ key: '', value: '' }])).toBe('');
    expect(Object.keys(JSON.parse(pairsText([{ key: '__proto__', value: 'x' }])) as object)).toEqual(['__proto__']);
    expect(pairsProblem([{ key: 'a', value: '' }, { key: 'a ', value: '' }])).toBe('rowTwice');
    await newEntry();
    fireEvent.change(metaBox(), { target: { value: '{"n": 2}' } });
    expect(screen.queryByRole('button', { name: strings['details.asRows'] })).toBeNull();
  });

  it('what a row would change stays JSON: a line break, an empty name, a name with spaces around it', async () => {
    for (const own of [{ note: 'line 1\nline 2' }, { note: 'a\rb' }, { 'a\nb': 'x' }, { ' a': 'x', b: 'y' }, { 'a ': 'x' }, { '': '' }, { '': 'x' }]) expect(detailPairs(JSON.stringify(own))).toBeNull();
    // Spaces inside a name, and around or inside a text, are kept by rows.
    expect(detailPairs(JSON.stringify({ 'used for': ' x ' }))).toEqual([['used for', ' x ']]);
    await newEntry();
    fireEvent.change(metaBox(), { target: { value: JSON.stringify({ note: 'line 1\nline 2' }) } });
    expect(screen.queryByRole('button', { name: strings['details.asRows'] })).toBeNull();
    await press('edit.save');
    await waitFor(() => expect(puts()).toHaveLength(1));
    expect(lastPut().metadata.note).toBe('line 1\nline 2');
  });

  it('Replace opens the entry’s own details as rows; removing the last one removes them on Save', async () => {
    await renderPage(page, { path: '/vault?sel=deploy.notes&edit=replace:deploy.notes' });
    await userEvent.type(await screen.findByLabelText(strings['edit.value']), 'new-notes');
    await userEvent.click(screen.getByRole('checkbox', { name: new RegExp(strings['edit.changeMeta']) }));
    expect([cell('details.nameN', 1).value, cell('details.valueN', 1).value]).toEqual(['owner', 'ops']);
    await userEvent.click(screen.getByRole('button', { name: strings['details.removeN'].replace('{{n}}', '1') }));
    expect(screen.getByText(strings['edit.advancedRemoves'])).toBeInTheDocument();
    await press('edit.save');
    await waitFor(() => expect(puts()).toHaveLength(1));
    expect(Object.keys(lastPut().metadata)).toEqual(['write_id']);
  });
});

describe('metadata in New', () => {
  it('sends the typed object beside the Hub’s write id', async () => {
    await renderPage(page, { path: '/vault?edit=new' });
    await userEvent.type(await screen.findByLabelText(strings['edit.name']), 'api-key');
    await userEvent.type(screen.getByLabelText(strings['edit.value']), 'fixture-new-value');
    await userEvent.click(advanced());
    await userEvent.type(metaBox(), fill('{"source": "ci", "n": 2}'));
    await userEvent.click(screen.getByRole('button', { name: strings['edit.save'] }));
    await waitFor(() => expect(puts()).toHaveLength(1));
    const body = lastPut();
    expect(body.metadata.source).toBe('ci');
    expect(body.metadata.n).toBe(2);
    expect(typeof body.metadata.write_id).toBe('string');
  });

  it('refuses metadata that is not a JSON object, or that names a Hub key, and sends nothing', async () => {
    await renderPage(page, { path: '/vault?edit=new' });
    await userEvent.type(await screen.findByLabelText(strings['edit.name']), 'api-key');
    await userEvent.type(screen.getByLabelText(strings['edit.value']), 'fixture-new-value');
    await userEvent.click(advanced());
    const field = metaBox();
    await userEvent.type(field, 'not json');
    await userEvent.click(screen.getByRole('button', { name: strings['edit.save'] }));
    expect(await screen.findByText(strings['meta.json'])).toBeInTheDocument();
    await userEvent.clear(field);
    await userEvent.type(field, fill('[1]'));
    expect(await screen.findByText(strings['meta.object'])).toBeInTheDocument();
    await userEvent.clear(field);
    await userEvent.type(field, fill('{"write_id": "mine"}'));
    expect(await screen.findByText(strings['meta.reserved'])).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: strings['edit.save'] }));
    expect(puts()).toHaveLength(0);
  });
});

describe('metadata in Replace', () => {
  it('keeps the entry’s metadata when "Change metadata" is left off', async () => {
    await renderPage(page, { path: '/vault?sel=deploy.notes&edit=replace:deploy.notes' });
    await userEvent.type(await screen.findByLabelText(strings['edit.value']), 'new-notes');
    expect(rowName()).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: strings['edit.save'] }));
    await waitFor(() => expect(puts()).toHaveLength(1));
    expect(lastPut().metadata.owner).toBe('ops');
  });

  it('opens the current metadata as JSON to edit, and sends the edit', async () => {
    await renderPage(page, { path: '/vault?sel=deploy.notes&edit=replace:deploy.notes' });
    await userEvent.type(await screen.findByLabelText(strings['edit.value']), 'new-notes');
    await userEvent.click(screen.getByRole('checkbox', { name: new RegExp(strings['edit.changeMeta']) }));
    const field = metaBox();
    expect(JSON.parse(field.value)).toEqual({ owner: 'ops' });
    await userEvent.clear(field);
    await userEvent.type(field, fill('{"owner": "sre"}'));
    await userEvent.click(screen.getByRole('button', { name: strings['edit.save'] }));
    await waitFor(() => expect(puts()).toHaveLength(1));
    const body = lastPut();
    expect(body.metadata.owner).toBe('sre');
    expect(typeof body.metadata.write_id).toBe('string');
  });

  it('clears the person’s metadata when the field is emptied, keeping the Hub’s keys', async () => {
    await renderPage(page, { path: '/vault?sel=deploy.notes&edit=replace:deploy.notes' });
    await userEvent.type(await screen.findByLabelText(strings['edit.value']), 'new-notes');
    await userEvent.click(screen.getByRole('checkbox', { name: new RegExp(strings['edit.changeMeta']) }));
    await userEvent.clear(metaBox());
    await userEvent.click(screen.getByRole('button', { name: strings['edit.save'] }));
    await waitFor(() => expect(puts()).toHaveLength(1));
    expect(Object.keys(lastPut().metadata)).toEqual(['write_id']);
  });
});

describe('metadata logic', () => {
  it('parses empty text as none and keeps the Hub keys out', () => {
    expect(parseMetadata('  ')).toEqual({ ok: true, value: null });
    expect(parseMetadata('{"a":1}')).toEqual({ ok: true, value: { a: 1 } });
    expect(parseMetadata('null')).toEqual({ ok: false, why: 'object' });
    expect(parseMetadata('{"encrypted":false}')).toEqual({ ok: false, why: 'reserved' });
    expect(metadataText({ encrypted: true, write_id: 'w', a: 'b' })).toBe('{\n  "a": "b"\n}');
    expect(metadataText({ encrypted: true })).toBe('');
  });

  it('writes the form’s metadata over the prior one, and the prior one when the form set none', () => {
    expect(writeMetadata({ a: 1, write_id: 'old' }, 'w', 'v')).toEqual({ a: 1, write_id: 'w' });
    expect(writeMetadata({ a: 1 }, 'w', 'v', { b: 2 })).toEqual({ b: 2, write_id: 'w' });
    expect(writeMetadata({ a: 1 }, 'w', 'v', null)).toEqual({ write_id: 'w' });
  });
});

describe('the palette', () => {
  it('"New entry" opens the New form, not just the list', () => {
    const cmd = page.commands?.find((c) => c.id === 'new');
    expect(cmd?.to).toBe('/vault?edit=new');
  });
});

describe('metadata under a closed "Advanced" fold', () => {
  it('New: closed by default, the metadata field not shown; opening it shows the field', async () => {
    await renderPage(page, { path: '/vault?edit=new' });
    await screen.findByLabelText(strings['edit.name']);
    expect(advanced().getAttribute('aria-expanded')).toBe('false');
    expect(rowName()).toBeNull();
    await userEvent.click(advanced());
    expect(advanced().getAttribute('aria-expanded')).toBe('true');
    expect(rowName()).toBeVisible();
  });

  it('Replace: one tick, no fold around it, for an entry with metadata and for one without; the field comes with the tick', async () => {
    for (const name of ['deploy.notes', 'db-password']) {
      await renderPage(page, { path: `/vault?sel=${name}&edit=replace:${name}` });
      await screen.findByLabelText(strings['edit.value']);
      const tick = () => screen.getByRole('checkbox', { name: new RegExp(strings['edit.changeMeta']) });
      await waitFor(() => expect(tick()).not.toBeDisabled());
      expect(screen.queryByRole('button', { name: new RegExp(strings['edit.advancedDesc']) })).toBeNull();
      expect(rowName()).toBeNull();
      await userEvent.click(tick());
      expect(rowName()).toBeVisible();
      cleanup();
    }
  });

  it('a save blocked by the metadata opens the fold with the error; nothing is sent', async () => {
    await renderPage(page, { path: '/vault?edit=new' });
    await userEvent.type(await screen.findByLabelText(strings['edit.name']), 'api-key');
    await userEvent.type(screen.getByLabelText(strings['edit.value']), 'fixture-new-value');
    await userEvent.click(advanced());
    await userEvent.type(metaBox(), 'not json');
    await userEvent.click(advanced());
    expect(screen.queryByRole('textbox', { name: strings['details.json'] })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: strings['edit.save'] }));
    expect(await screen.findByText(strings['meta.json'])).toBeVisible();
    expect(advanced().getAttribute('aria-expanded')).toBe('true');
    expect(puts()).toHaveLength(0);
  });
});
