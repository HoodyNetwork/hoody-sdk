// The search in files names a line of a file that keeps secrets, and covers what stands in it until the person asks for it.
import { beforeAll, beforeEach, expect, it } from 'vitest';
import { renderPage, screen, userEvent } from '@app/testing';
import { answers, reply } from '@core';
import { resetFiles } from './fixtures';
import page from './page';
import { covered } from './ro.pure';
import { textRoutes } from './ro.routes';
import files from './strings.en.json';

const WAIT = { timeout: 20_000 };
beforeAll(async () => { await import('./view'); }, 120_000);
beforeEach(() => resetFiles());

it.each([
  ['.env', 'API_KEY=sample-value', 'API_KEY=••••••'],
  ['app/.env.local', 'export API_KEY = "sample-value"', 'export API_KEY =••••••'],
  ['prod.env', '# old: sample-value', '••••••'],
  ['credentials.json', '  "secret": "sample-value",', '"secret":••••••'],
  ['.npmrc', '//registry.example.com/:_authToken=sample-value', '••••••'],
  ['.netrc', 'machine example.com login ada password sample-value', '••••••'],
  ['ssh/id_ed25519', 'c2FtcGxlLXZhbHVl==', '••••••'],
  ['server.pem', 'c2FtcGxlLXZhbHVl', '••••••'],
  ['credentials', 'c2FtcGxlLXZhbHVl==', '••••••'],
  ['ssh/id_ed25519.pub', 'ssh-ed25519 sample', null],
  ['.env', 'c2FtcGxl="', '••••••'],
  ['.env', 'sample:value"', '••••••'],
  ['.env', 's4mple=value"', '••••••'],
  ['.envrc', 'A=x B=y', 'A=••••••'],
  ['.env', 's4mple=value",', '••••••'],
  ['.env', 'c2FtcGxl=" ', '••••••'],
  ['secrets.yaml', 'token: sample', 'token:••••••'],
  ['credentials.prod.json', '"a": "sample"', '"a":••••••'],
  ['terraform.tfstate', '"a": "sample"', '"a":••••••'],
  ['home/.docker/config.json', '"auth": "sample"', '"auth":••••••'],
  ['config.json', '"a": "b"', null],
  ['env.sh', 'A=x', null],
  ['.env.dist', 'A=x', null],
  ['config.yaml/credentials.yml', 'token: sample', 'token:••••••'],
  ['server.key', 'c2FtcGxl', '••••••'],
  ['my.id_rsa', 'c2FtcGxl', '••••••'],
  ['.env.example', 'API_KEY=yours', null],
  ['id_map.ts', 'a = 1', null],
  ['credentials.ts', 'a = 1', null],
  ['environment.ts', 'const key = 1;', null],
  ['notes.txt', 'API_KEY=sample-value', null],
])('%s: %s', (path, line, shown) => { expect(covered(path, line)).toBe(shown); });

it.each([
  'password.txt', 'passwords.txt', 'passwords.csv', 'passwd', 'htpasswd', '.htpasswd', 'credentials (1).json', 'credentials copy.json', 'secrets (2).yaml',
  'id_rsa.bak', 'id_rsa.old', 'id_rsa (1)', 'server.key.bak', 'private_key.txt', 'api_key.txt', 'apikey.txt', 'token.txt', 'tokens.json', 'github_token', 'service-account.json',
  'serviceAccountKey.json', 'client_secret_1.json', 'prod.auto.tfvars.json', 'terraform.tfstate.backup', 'env.local', '.env copy', 'prod.env.bak', '.git-credentials', '.vault-token',
  'auth (1).json', 'my passwords.md', 'secrets.py', 'secrets.h', 'secrets.sql',
  '.ssh/id_ed25519_github', '.ssh/id_rsa-deploy', '.ssh/identity', '.config/rclone/rclone.conf', '.config/gh/hosts.yml', 'kubeconfig.yaml', '.kube/config.bak', '.npmrc.bak', '.netrc~',
  'auth.yaml', 'accessToken.json', 'authToken.json', 'creds.json', 'db_pass.txt', 'pass.txt', 'passwordList.txt', 'deploy_key', 'recovery_keys.txt', 'backup_codes.txt', 'home.ovpn',
  '.aws/config', 'env.txt', '.env1', 'vault.yml', 'group_vars/prod-vault.yml', 'prod.kubeconfig', 'kubeconfig-prod', 'id_ed25519work', 'mytoken', 'pwds.txt', 'secrets/prod.yaml', 'secrets/db/main', '.secrets/notes.txt',
])('%s keeps secrets: nothing of its line stands open', (path) => {
  for (const line of ['sample-value', 'x "sample-value"', 'key: sample-value']) expect(covered(`home/ada/${path}`, line)).not.toBeNull();
  for (const line of ['sample-value', 'x "sample-value"', 'key: sample-value']) expect(covered(`home/ada/${path}`, line)).not.toContain('sample-value');
});
it('in loose notes what stands before a colon may be the password: the whole line is covered', () => {
  expect(covered('passwords.txt', 'sample-value: my mail')).toBe('••••••');
});
it('long names and long gaps are judged at once', () => {
  const start = performance.now();
  covered(`server.key.${'1'.repeat(200)}a.json`, 'a: b');
  covered(`id_rsa_${'0 1'.repeat(80)}a/`, 'a: b');
  covered('.env', `A=x${' '.repeat(20_000)}y`);
  expect(performance.now() - start).toBeLessThan(500);
});
it.each(['tokenizer.json', 'auth-routes.json', 'compass.txt', 'bypass.txt', 'pass-through.json', 'config.json', 'secretary.txt', 'monkey.txt', 'keyboard.json', 'notes.md', 'app.py', 'schema.sql', 'environment.yml', 'author.json', 'id_rsa.pub', 'secrets.example', 'aws/config', 'vaults.md', 'my-secrets-talk/slides.md', 'secrets/index.ts'])('%s: an ordinary file stays readable', (path) => {
  expect(covered(path, 'a: b')).toBeNull();
});

it('covered in the list, shown on a press, covered again on the next', async () => {
  const hit = answers.ok({ pattern: 'key', path: '/home/ada', total_matches: 2, total_files_matched: 2, total_files_searched: 2, truncated: false, duration_ms: 1, matches: [
    { path: '/home/ada/prod.env', line_number: 3, column_byte: 0, line: 'API_KEY=sample-value' }, { path: '/home/ada/notes.txt', line_number: 1, column_byte: 0, line: 'the key is under the mat' },
  ] });
  await renderPage(page, { path: `/files?a=atlas.00a1&ap=${encodeURIComponent('/home/ada')}&win=files-a-find`, rules: textRoutes.map((r) => reply(r, hit)) });
  await userEvent.click(await screen.findByRole('radio', { name: files['find.text'] }, WAIT));
  await userEvent.type(await screen.findByRole('searchbox', { name: files['find.textField'] }, WAIT), 'key{Enter}');
  expect(await screen.findByText(/Line 1: the key is under the mat/, undefined, WAIT)).toBeInTheDocument();
  expect(document.body.innerHTML).not.toContain('sample-value');
  expect(screen.getByText(/Line 3: API_KEY=••••••/)).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Show line 3 of prod.env' }));
  expect(screen.getByText(/Line 3: API_KEY=sample-value/)).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Hide line 3 of prod.env' }));
  expect(document.body.innerHTML).not.toContain('sample-value');
}, 60_000);
