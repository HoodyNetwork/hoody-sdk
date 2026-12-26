// Vitest: DNS records and domain endings on an Arabic page. A record is typed into another program as it stands here, so
// its name and value read as they are: "_dmarc" was drawn "dmarc_", "10 5 5060 sip.example.net" in the other order,
// ".com" as "com.". A TXT value in Arabic letters keeps the page's direction, and an English page is as before.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, userEvent, within } from '@app/testing';
import { reply, type FixtureAnswer } from '@core';
import { installLanguage } from '@kit/lang';
import { unisolateShown } from '@kit/strings';
import { resetFixtureServer } from './fixtures';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

afterEach(() => {
  cleanup();
  resetFixtureServer();
  installLanguage('en', null, []);
});

const arabic = () => installLanguage('ar', {}, ['ar']);
const rec = (n: number, type: string, name: string, value: string, more: object = {}) => ({
  id: `d5${n.toString(16).padStart(22, '0')}`, type, name, value, priority: null, weight: null, port: null, ttl: 3600, managed_by: null,
  created_at: '2026-12-01T00:00:00.000Z', updated_at: '2026-12-01T00:00:00.000Z', ...more,
});
const RECORDS: FixtureAnswer = {
  status: 200,
  body: { statusCode: 200, message: 'OK', data: { zone_version: 1, etag: 'zone:v1', items: [
    rec(1, 'SRV', '_sip._tcp', 'sip.example.net', { priority: 10, weight: 5, port: 5060 }),
    rec(2, 'AAAA', 'api', '2001:db8::10'),
    rec(3, 'TXT', '_note', 'مرحبا من atlas'),
    rec(4, 'TXT', '@', 'v=spf1 include:example.net -all'),
    // One that Email keeps: its name stands over a note.
    rec(5, 'TXT', '_dmarc', 'v=DMARC1; p=none', { managed_by: 'mail' }),
  ] } },
};
/** Every place that shows exactly this text (the invisible marks of an Arabic page left out). */
const shown = (text: string) => screen.getAllByText((_, n) => n !== null && [...n.childNodes].some((c) => c.nodeType === 3) && unisolateShown(n.textContent ?? '') === text);
/** Those of them that stand in no element of their own (the page's drawing is left-to-right as a whole). */
const bare = (text: string) => shown(text).filter((n) => n.closest('bdi, span[dir="ltr"], svg[direction="ltr"]') === null).map((n) => n.parentElement?.outerHTML);

describe('a DNS record on an Arabic page', () => {
  it('its name and value stand in an element of their own, whole; a text in Arabic letters keeps the page’s direction', async () => {
    arabic();
    await renderPage(page, { path: '/domains/ada.dev?tab=dns', rules: [reply(routes.records, () => RECORDS)] });
    await screen.findAllByText('_sip._tcp');
    for (const text of ['_sip._tcp', '10 5 5060 sip.example.net', '2001:db8::10', '_note', 'v=spf1 include:example.net -all', '_dmarc', 'v=DMARC1; p=none']) expect(bare(text), text).toEqual([]);
    for (const n of shown('مرحبا من atlas')) expect(n.closest('[dir="ltr"]:not(html)')).toBeNull();  });
  it('a typed name reads from the left', async () => {
    arabic();
    await renderPage(page, { path: '/domains/ada.dev?tab=dns&record=new' });
    const dialog = await screen.findByRole('dialog', { name: strings['dns.addTitle'] });
    const name = within(dialog).getByLabelText(strings['dns.f.name']);
    await userEvent.setup().type(name, '{Control>}a{/Control}_dmarc');
    expect(name).toHaveValue('_dmarc');
    expect(name).toHaveAttribute('dir', 'ltr');
  });
});

it('the endings under an empty search keep their dot in front', async () => {
  arabic();
  await renderPage(page, { path: '/domains/new' });
  await screen.findAllByText('.com');
  expect(bare('.com')).toEqual([]);
});
