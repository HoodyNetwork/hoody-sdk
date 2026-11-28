// The no-server limits' two refusals, sent over the real api() and shared.js: a 400 PROJECT_LIMIT_REACHED from
// projectCreate and a 403 SERVER_REQUIRED from projectRulesSet (a secret route, which keeps only the codes it lists)
// each keep their code and read as their own approved sentence, never the general 400 / 403 words.
import { describe, expect, it } from 'vitest';
import { api, errorInfo, type HubError } from '@core';
import { boot, onFetch, R1 } from '../core/test/env';
import { routes as computers } from '../pages/computers/routes';
import { errorWords } from '../kit/states/errorWords';
import strings from '../kit/states/strings.en.json';

const PID = '64f0c0ffee00000000000001';
const refusalOf = (p: Promise<unknown>) => p.then(() => { throw new Error('expected a refusal'); }, (e: HubError) => e);
const sentence = (e: HubError) => {
  const w = errorWords(errorInfo(e, { page: 'computers', now: new Date('2026-11-19T12:00:00Z') }));
  return { key: w.key, text: (strings as Record<string, string>)[w.key] };
};

describe('the no-server limit refusals read as their own sentences', () => {
  it('projectCreate: 400 PROJECT_LIMIT_REACHED', async () => {
    boot({ realm: R1 });
    onFetch(() => ({ status: 400, body: { statusCode: 400, error: 'PROJECT_LIMIT_REACHED', message: 'Accounts without a server can have up to 3 projects. Delete a project, or get a server.', data: { max: 3, used: 3 } } }));
    const e = await refusalOf(api(computers.projectCreate, { body: { alias: 'four', color: '' } }));
    expect(e).toMatchObject({ code: 'PROJECT_LIMIT_REACHED', status: 400 });
    expect(sentence(e)).toEqual({ key: 'err.projectLimit', text: 'Accounts without a server can have a few projects. Delete one, or get a server.' });
  });

  it('projectRulesSet (secret): 403 SERVER_REQUIRED', async () => {
    boot({ realm: R1 });
    onFetch(() => ({ status: 403, body: { statusCode: 403, error: 'SERVER_REQUIRED', message: 'Access rules for this project can be set once its owner has a server.' } }));
    const e = await refusalOf(api(computers.projectRulesSet, {
      params: { pid: PID }, ifMatch: 'file:v0',
      body: { project: PID, groups: {}, permissions: {}, default: 'deny', enable_proxy: true },
    }));
    expect(e).toMatchObject({ code: 'SERVER_REQUIRED', status: 403 });
    expect(sentence(e)).toEqual({ key: 'err.serverRequired', text: 'Access rules for this project can be set once its owner has a server.' });
  });
});
