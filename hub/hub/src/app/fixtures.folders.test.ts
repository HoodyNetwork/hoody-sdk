// The whole-Hub sample: Bots, Files and the AI chats each hold folders of the same computers. A file one page does not have is found in
// the next one's, so a chat's file opens beside the talk; one that no page has is still not there.
import { beforeAll, expect, it } from 'vitest';
import type { FixtureRequest, FixtureRule } from '@core';
import { folderRoute } from '../pages/files/fixtures.links';
import SAMPLE_FILES from '../pages/ai/beside/sampleFiles.json';
import { loadCoreRules, loadFixtures } from './fixtures';

let rules: FixtureRule[] = [];
beforeAll(async () => {
  await Promise.all(['bots', 'files', 'ai'].map((id) => loadFixtures(id)));
  rules = await loadCoreRules(['bots', 'files', 'ai'], null);
}, 120_000);

const read = async (path: string) => {
  const req = { path: `/api/v1/files${path.split('/').map(encodeURIComponent).join('/')}`, query: {}, target: { project: { id: 'p' }, container: { id: 'c0a7150000000000000000a1' } } } as unknown as FixtureRequest;
  const rule = rules.find((r) => r.route === folderRoute && (!r.when || r.when(req)));
  const said = rule?.answer;
  return typeof said === 'function' ? said(req) : said;
};

it('every sample file of a chat can be read', async () => {
  for (const [path, text] of Object.entries(SAMPLE_FILES as Record<string, string>)) expect(await read(path), path).toMatchObject({ status: 200, body: text });
});
it('a file no page has is not there', async () => {
  expect(await read('/home/ada/none/of/them.txt')).toMatchObject({ status: 404 });
});
