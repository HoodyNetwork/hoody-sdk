// Vitest: an owner's name and address in Latin letters, measured as the API measures them. A name, organisation or
// address text with a character above U+00FF (after NFC, with typographic punctuation written as the plain marks) is
// refused, and its length is counted on that same text; an email address that is not plain ASCII has its own sentence.
// The form says so at the field before Save, and nothing is sent. Latin-1 letters (é, ü, ñ, ß, ø, æ), an accent typed
// as a separate mark, and curly quotes, primes or dashes are fine.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, userEvent, within } from '@app/testing';
import { reply, type FixtureAnswer, type FixtureRequest } from '@core';
import { CONTACT_MAX, contactLimits } from './contactChecks';
import { resetFixtureServer } from './fixtures';
import { EMPTY_CONTACT } from './logic';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

afterEach(() => {
  cleanup();
  resetFixtureServer();
});

const ok = (data: unknown, status = 200): FixtureAnswer => ({ status, body: { statusCode: status, message: 'OK', data } });
const BASE = {
  ...EMPTY_CONTACT, label: 'Studio', firstName: 'Ada', lastName: 'Example', organization: 'Example Ltd', email: 'ada@example.com',
  phone: '+45.33123456', address1: '1 Example Road', address2: 'Floor 2', city: 'Copenhagen', state: 'Capital', postalCode: '1050', country: 'DK',
};
const LATIN1 = ['firstName', 'lastName', 'organization', 'address1', 'address2', 'city', 'state', 'postalCode'] as const;
const NOT_LATIN = { key: 'contact.problem.notLatin' };

describe('contact text the registry receives is Latin-1 only', () => {
  it('Chinese, Japanese or Korean text, a letter such as Ł, a symbol or an emoji is named at its field, in every name and address field', () => {
    for (const k of LATIN1) {
      for (const value of ['王小明', '陳', 'Łukasz', 'Ada 🚀', 'さくら', '김민준', 'O’Brien Łukasz', '1 Main St ☃', 'Paris•Nord']) {
        expect(contactLimits({ ...BASE, [k]: value })[k], `${k}: ${value}`).toEqual(NOT_LATIN);
      }
    }
    expect(contactLimits({ ...BASE, lastName: 'Wałęsa', city: 'Kraków' })).toEqual({ lastName: NOT_LATIN });
  });

  it('Latin-1 letters, an accent typed as a separate mark, and typographic punctuation are fine', () => {
    for (const value of [
      'Zoë', 'Søborg', 'Straße', 'Zoë', 'Ærø', 'François', 'Muñoz', 'Kraków', 'O’Brien', 'Rue de l’Église 3–5', 'Smith–Jones',
      '“Hoody” Ltd…', 'Oʼ Neil', 'Haʼaheo', 'Smith―Jones', 'A − B', 'Block 3−5', 'Unit 7―A',
    ]) {
      expect(contactLimits({ ...BASE, firstName: value, address1: value }), value).toEqual({});
    }
  });

  it('the length is counted on the text the API keeps: after NFC and the punctuation', () => {
    const max = CONTACT_MAX.firstName;
    // An ellipsis is three dots once written plain: one character over.
    expect(contactLimits({ ...BASE, firstName: `${'a'.repeat(max - 2)}…` }).firstName).toEqual({ key: 'contact.problem.tooLong', vars: { max } });
    // Accents typed as separate marks are one letter each after NFC: within the limit.
    expect(contactLimits({ ...BASE, firstName: 'é'.repeat(max) }).firstName).toBeUndefined();
  });

  it('an email address with a letter beyond plain ASCII has its own sentence; a malformed plain one keeps the shape sentence', () => {
    for (const email of ['josé@example.com', 'josé@exämple.com', 'zoë@example.com', 'łukasz@example.com', '王@example.com']) {
      expect(contactLimits({ ...BASE, email }).email, email).toEqual({ key: 'contact.problem.emailNotAscii' });
    }
    expect(contactLimits({ ...BASE, email: 'not-an-email' }).email).toEqual({ key: 'contact.problem.email' });
    expect(contactLimits({ ...BASE, email: 'zoe.oneil@example.com' })).toEqual({});
  });

  it('the label is the account\'s own: any text stays fine there', () => {
    expect(contactLimits({ ...BASE, label: '王小明の会社' })).toEqual({});
  });

  it('the form says it at the field before Save, and nothing is sent', async () => {
    const bodies: unknown[] = [];
    await renderPage(page, { path: '/domains/contacts?contact=personal-0001', rules: [reply(routes.contactSet, (req: FixtureRequest) => { bodies.push(req.body); return ok({}); })] });
    const user = userEvent.setup();
    const dialog = await screen.findByRole('dialog', { name: strings['contact.editTitle'].replace('{{label}}', 'Personal') });
    const first = within(dialog).getByLabelText(strings['contact.f.firstName']) as HTMLInputElement;
    await user.type(first, '{Control>}a{/Control}Łukasz');
    await user.click(within(dialog).getByRole('button', { name: strings['contact.save'] }));
    expect(await within(dialog).findByText(strings['contact.problem.notLatin'])).toBeTruthy();
    expect(bodies).toEqual([]);
  });
});
