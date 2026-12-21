// The secret gate (scripts/term/secrets.ts): its needle and matching rules. The secret-gate attacks against the real
// gate need child processes (refused in term tests): `NODE_ENV=test bun scripts/term/secrets.attacks.ts`.
import { describe, expect, test } from 'bun:test';
import * as gate from './secrets';
import { blankSecrets, hitOf, pagesForChanged, redactSecrets, revealControls, SECRET_FLOWS, SECRET_KEY, needlesOf, sourceNeedles, type Needle } from './secrets';
import type { SemNode } from '../../src/term/prim/semantics';
import computerStrings from '../../src/pages/computers/strings.en.json';
import fs from 'node:fs';
import path from 'node:path';

const keysOf = (m: Map<string, Needle>) => [...m.values()].map((n) => `${n.key}=${n.value}`).sort();

describe('secret needles', () => {
  test('secret-named keys at any depth, token shapes anywhere, short strings never', () => {
    const m = new Map<string, Needle>();
    needlesOf({ status: 200, body: { data: [{ name: 'ci-deploy', prefix: 'hdy_9e37', token: 'hdy_' + 'f3'.repeat(26) }, { secret: 'fixture-value-0001' }, { note: 'ghp_abcdefghij1234' }, { secret: 'short' }] } }, m);
    expect(keysOf(m)).toEqual([`note=ghp_abcdefghij1234`, 'secret=fixture-value-0001', `token=hdy_${'f3'.repeat(26)}`]);
  });
  test('value counts only as a vault entry or under a secret context', () => {
    const m = new Map<string, Needle>();
    needlesOf({ specs: [{ label: 'CPU', value: 'AMD EPYC 9454P 48 cores' }], vault: { entries: [{ name: 'x', value: 'under-vault-context-1' }] }, row: { value: 'beside-metadata-0001', metadata: null }, env: [{ name: 'A', value: 'env-value-000000001' }] }, m);
    expect(keysOf(m)).toEqual(['value=beside-metadata-0001', 'value=env-value-000000001', 'value=under-vault-context-1']);
  });
  test('2FA setup: the manual key and the one-time codes beside it; error-code lists are not codes', () => {
    const m = new Map<string, Needle>();
    needlesOf({ setup: { data: { manualKey: 'JBSW Y3DP EHPK 3PXP', qr: 'data:x', codes: ['4k7p-9xqa', 'h2mz-83tw'] } }, newCodes: { data: { codes: ['q1ey-7sjf'] } }, errors: { codes: ['NOT_FOUND_ERROR', 'RATE_LIMITED'] } }, m);
    expect(keysOf(m)).toEqual(['codes=4k7p-9xqa', 'codes=h2mz-83tw', 'codes=q1ey-7sjf', 'manualKey=JBSW Y3DP EHPK 3PXP']);
  });
  test('functions and cycles are skipped', () => {
    const a: Record<string, unknown> = { answer: () => ({ token: 'x'.repeat(20) }) };
    a.self = a;
    const m = new Map<string, Needle>();
    needlesOf(a, m);
    expect(m.size).toBe(0);
  });
  test('source literals: key: literal pairs and token-shaped literals; templates with ${} skipped', () => {
    const m = new Map<string, Needle>();
    sourceNeedles(`const a = { 'github-token': { value: 'fixture-token-value-000000000001', metadata: null },\n spec: { value: 'AMD EPYC 9454P 48 cores' }, label: 'A readable label here', password: \`p-\${x}-long-enough\` };\nconst k = "sk-live-Q7v9Zt4Wd2";`, m);
    expect(keysOf(m)).toEqual(['(shape)=sk-live-Q7v9Zt4Wd2', 'value=fixture-token-value-000000000001']);
  });
});

describe('secret matching', () => {
  test('secret-named keys: client_secret, camelCase, *_token, *_password', () => {
    for (const k of ['client_secret', 'clientSecret', 'webhook_secret', 'refresh_token', 'idToken', 'new_password', 'newPassword', 'passphrase', 'api_key', 'apiKey', 'plaintext']) expect(SECRET_KEY.test(k)).toBe(true);
    for (const k of ['name', 'label', 'tokens', 'max_tokens', 'secretless_count', 'value', 'codes']) expect(SECRET_KEY.test(k)).toBe(false);
  });
  test('whole, spaced, split, prefix after the scheme, 12-char window; short needles whole only', () => {
    const v = 'fakePassphraseSierraTango';
    expect(hitOf(v, `x ${v} y`)).toBe('exact');
    expect(hitOf(v, v.split('').join(' '))).toBe('spaced');
    expect(hitOf(v, `${v.slice(0, 10)}\n   ${v.slice(10)}`)).toBe('spaced');
    expect(hitOf(v, v.slice(0, 8) + '…')).toBe('prefix');
    expect(hitOf(v, '…' + v.slice(6, 18) + '…')).toBe('window');
    expect(hitOf(v, 'Passphrase')).toBeNull();
    // A token's scheme is not secret: the 8 characters must come after it.
    expect(hitOf('hdy_f3f3a1b2c3d4e5f6a7b8', 'key hdy_f3f3…')).toBeNull();
    expect(hitOf('hdy_f3f3a1b2c3d4e5f6a7b8', 'key hdy_f3f3a1b2…')).toBe('prefix');
    expect(hitOf('4k7p-9xqa', 'codes 4k7p-9xqa')).toBe('exact');
    expect(hitOf('4k7p-9xqa', 'codes 4k7p-9x')).toBeNull();
    expect(hitOf('493817', 'code 4 9 3 8 1 7')).toBe('spaced');
  });
  test('a composite value (curl) is matched by its secret parts, never its boilerplate', () => {
    const curl = `curl -sS -H "Authorization: Bearer hbk_Q7v9Zt4Wd2Lm8Np3Rx" https://ab12.bots.example.test/v1/messages`;
    expect(hitOf(curl, 'curl -sS -H "Authorization: Bearer hbk_…" https://ab12.bots.example.test/v1/messages')).toBeNull();
    expect(hitOf(curl, 'Bearer hbk_Q7v9Zt4W…')).toBe('prefix');
    expect(hitOf(curl, curl)).toBe('exact');
    expect(redactSecrets(`ran ${curl}`, [curl])).not.toContain('hbk_Q7v9');
  });
  test('redaction leaves no window of the needle', () => {
    const v = 'fakePassphraseSierraTango';
    const out = redactSecrets(`login failed: ${v} and again ${v.slice(0, 14)} and ${v.slice(3, 16)}`, [v]);
    expect(hitOf(v, out)).toBeNull();
    expect(out).toContain('«secret ');
  });
  test('a revealed frame is searched with the secret nodes blanked', () => {
    const node = (role: string, name: string, box: [number, number, number, number], states: Record<string, unknown> = {}, children: SemNode[] = []): SemNode => ({ ref: name, role: role as never, name, states: states as never, actions: ['focus', 'press'] as never, box, children });
    const tree = [node('group', 'Key', [0, 1, 20, 1], { secret: true }, [node('button', 'Show', [14, 1, 4, 1])]), node('button', 'Show', [0, 3, 4, 1]), node('button', 'Show list', [0, 4, 9, 1])];
    expect(blankSecrets('title\nSECRETVALUE123  Show\n\nShow', tree)).toBe('title\n                    \n\nShow');
    // Kit names anywhere; "Show …" only inside a secret node.
    expect(revealControls(tree).map((n) => `${n.name}@${n.box[1]}`)).toEqual(['Show@1', 'Show@3']);
    const inSecret = [node('group', 'Value', [0, 0, 20, 2], { secret: true }, [node('button', 'Show value', [0, 1, 10, 1]), node('button', 'Hide', [11, 1, 4, 1], { pressed: true })])];
    expect(revealControls(inSecret).map((n) => n.name)).toEqual(['Show value']);
  });
  test('--changed: a page file reaches its page; shared source every page; tests and docs none', () => {
    const all = ['keys', 'vault', 'demo'];
    expect(pagesForChanged(['hub/src/pages/keys/view.tsx', 'src/pages/vault/fixtures.ts'], all)).toEqual(['keys', 'vault']);
    expect(pagesForChanged(['src/kit/forms/Secret.term.tsx'], all)).toEqual(all);
    expect(pagesForChanged(['src/kit/forms/Secret.scenario.ts', 'src/pages/keys/page.test.ts', 'src/term/docs/forms.md'], all)).toEqual([]);
    expect(pagesForChanged(['scripts/term/secrets.ts'], all)).toEqual(all);
  });
});

describe('secret flows and reach', () => {
  test('the computers env flows press the create drawer\'s "More options" fold by its current words', () => {
    // The fold is drawn from these two keys (title, then description), and its pressable line is named by both.
    const drawer = fs.readFileSync(path.join(import.meta.dir, '../../src/pages/computers/parts/CreateDrawer.tsx'), 'utf8');
    expect(drawer).toMatch(/<Disclosure title=\{t\('create\.more'\)\} description=\{.*t\('create\.optionsHelp'\)/);
    const fold = `press|${computerStrings['create.more']} ${computerStrings['create.optionsHelp']}`;
    const flows = SECRET_FLOWS.computers ?? [];
    expect(flows.map((f) => f.name).sort()).toEqual(['env-cancel', 'env-create', 'env-create-leave']);
    for (const f of flows) expect(f.steps, f.name).toContain(fold);
  });
  test('a secret input that took the focus in no state makes the page blind; one reached once does not', () => {
    const blindInputs = (gate as Record<string, unknown>).blindInputs as ((m: Map<string, { reached: number; missed: string[] }>) => string | null) | undefined;
    expect(typeof blindInputs).toBe('function');
    const said = blindInputs!(new Map([['textbox "Invite code"', { reached: 0, missed: ['shot-eligible-get', 'shot-eligible-servers'] }], ['textbox "Password"', { reached: 1, missed: ['shot-a'] }]]));
    expect(said).toBe('secret inputs no case or flow got a value into (blind there): textbox "Invite code" (missed in 2 state(s), first shot-eligible-get)');
    expect(blindInputs!(new Map([['textbox "Password"', { reached: 2, missed: [] }]]))).toBeNull();
  });
  test('the fold step fails the computers flows, not the import, when its words cannot be read', () => {
    const foldStep = (gate as Record<string, unknown>).foldStep as ((w: Record<string, unknown> | null) => string) | undefined;
    expect(typeof foldStep).toBe('function');
    expect(foldStep!({ 'create.more': 'More options', 'create.optionsHelp': 'Software and notes' })).toBe('press|More options Software and notes');
    for (const w of [null, {}, { 'create.more': 'More options' }, { 'create.more': '', 'create.optionsHelp': 'x' }]) expect(foldStep!(w)).toStartWith('unreadable|');
  });
});

describe('which secret field holds the keys', () => {
  const node = (role: string, name: string, states: Record<string, unknown> = {}, children: SemNode[] = []): SemNode => ({ ref: `${role} "${name}"`, role: role as never, name, states: states as never, actions: ['focus', 'type'] as never, box: [0, 0, 1, 1], children });
  const same = (a: SemNode, b: SemNode): boolean => a === b;
  test('two fields with one name in two drawers are two places; one field drawn by two cases is one place', () => {
    const fieldPlace = (gate as Record<string, unknown>).fieldPlace as ((t: SemNode[], n: SemNode) => string | null) | undefined;
    expect(typeof fieldPlace).toBe('function');
    const inPassword = node('textbox', 'Current password', { secret: true });
    const inSetup = node('textbox', 'Current password', { secret: true });
    const a = [node('dialog', 'Change password', { modal: true }, [node('text', 'Change password'), inPassword])];
    const b = [node('region', 'Two-factor', {}, [node('dialog', 'Turn on two-factor', { modal: true }, [inSetup])])];
    expect(fieldPlace!(a, inPassword)).toBe('dialog "Change password" > textbox "Current password"');
    expect(fieldPlace!(b, inSetup)).toBe('region "Two-factor" > dialog "Turn on two-factor" > textbox "Current password"');
    expect(fieldPlace!(a, inPassword)).not.toBe(fieldPlace!(b, inSetup));
    const invite1 = node('textbox', 'Invite code', { secret: true });
    const invite2 = node('textbox', 'Invite code', { secret: true });
    expect(fieldPlace!([node('heading', 'Computers'), invite1], invite1)).toBe(fieldPlace!([invite2, node('dialog', 'Get a computer', { modal: true }, [node('textbox', 'Name', { focused: true })])], invite2));
    expect(fieldPlace!(a, inSetup)).toBeNull();
  });
  test('keys reach a field only when it is the focus holder and sits in the topmost modal', () => {
    const takesKeys = (gate as Record<string, unknown>).takesKeys as ((t: SemNode[], n: SemNode, s: (a: SemNode, b: SemNode) => boolean) => boolean) | undefined;
    expect(typeof takesKeys).toBe('function');
    // No layer: the focused field holds the keys; an unfocused one does not.
    const alone = node('textbox', 'Password', { secret: true, focused: true });
    expect(takesKeys!([alone], alone, same)).toBe(true);
    const idle = node('textbox', 'Password', { secret: true });
    expect(takesKeys!([idle, node('textbox', 'Name', { focused: true })], idle, same)).toBe(false);
    // Under a modal: the page's field is not the holder.
    const invite = node('textbox', 'Invite code', { secret: true });
    expect(takesKeys!([invite, node('dialog', 'Get a computer', { modal: true }, [node('textbox', 'Name', { focused: true })])], invite, same)).toBe(false);
    // Stacked layers: the lower drawer's field still reads focused, the top confirm holds the keys.
    const lower = node('textbox', 'Value', { secret: true, focused: true });
    const stacked = [node('dialog', 'Edit entry', { modal: true }, [lower]), node('dialog', 'Discard changes?', { modal: true }, [node('button', 'Keep editing', { focused: true })])];
    expect(takesKeys!(stacked, lower, same)).toBe(false);
    // The lower field focused and the top layer with nothing focused: still not inside the topmost modal.
    expect(takesKeys!([node('dialog', 'Edit entry', { modal: true }, [lower]), node('dialog', 'Discard changes?', { modal: true }, [node('button', 'Keep editing')])], lower, same)).toBe(false);
    // Inside the topmost modal and focused: it holds them. A namesake elsewhere is not it.
    const top = node('textbox', 'Value', { secret: true, focused: true });
    expect(takesKeys!([node('dialog', 'Edit entry', { modal: true }, [node('textbox', 'Value', { secret: true })]), node('dialog', 'Confirm', { modal: true }, [top])], top, same)).toBe(true);
    const namesake = node('textbox', 'Value', { secret: true });
    expect(takesKeys!([node('dialog', 'Confirm', { modal: true }, [top])], namesake, same)).toBe(false);
  });
});
