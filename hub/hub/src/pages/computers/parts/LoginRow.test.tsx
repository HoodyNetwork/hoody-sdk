// LoginRow.tsx: Overview's Access row for the login the Hub uses for a computer's programs. No row while none is asked for,
// Sign in while one is, then who it is and how long it is kept, with Change (the form) and Forget (the next read asks again).
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { api, defineRoute, loginShown, loginWanted, type HubError } from '@core';
import { cryptReady } from '@core/cryptStore';
import { closeLogin, signInToComputer, useLoginPrompt } from '@core/shell';
import { boot, onFetch, R1, TARGET } from '@core/test/env';
import type { Computer } from '../types';
import { LoginRow } from './LoginRow';

const version = defineRoute({ method: 'GET', path: '/version', scope: 'agent' });
const RIGHT = 'Basic ' + btoa('ada:navy');
const ATLAS = { id: 'c1', name: 'atlas', project_id: 'p1', server_name: 'sv1' } as unknown as Computer;
const PLACE = { target: TARGET, program: 'agent-1' };
const read = () => api(version, {}).then(() => null, (e: HubError) => e);

/** What the shell's form would show. */
function Form() {
  const p = useLoginPrompt();
  return p.place ? <output>{`form for ${p.place.target.container.id}: ${p.user}`}</output> : null;
}
const draw = (computer = ATLAS) => render(<><dl><LoginRow computer={computer} /></dl><Form /></>);
const press = (name: string) => act(async () => { fireEvent.click(screen.getByRole('button', { name })); });

beforeEach(async () => {
  boot({ realm: R1 });
  await cryptReady();
  onFetch((c) => (c.headers.authorization === RIGHT ? { status: 200, body: {} }
    : { status: 401, body: {}, headers: { 'x-hoody-error-code': 'AUTH_REQUIRED' } }));
});
afterEach(() => { cleanup(); act(() => closeLogin()); });

describe('Login on this device', () => {
  it('no row while the computer asked for nothing, or while its server is not known', async () => {
    draw();
    expect(screen.queryByText('Login on this device')).toBeNull();
    cleanup();
    await read();
    draw({ id: 'c1', name: 'atlas', project_id: 'p1' } as unknown as Computer);
    expect(screen.queryByText('Login on this device')).toBeNull();
  });
  it('asked and not given: Sign in opens the form', async () => {
    await read();
    draw();
    expect(screen.getByText('Its programs ask for a user name and password.')).toBeInTheDocument();
    await press('Sign in');
    expect(screen.getByText('form for c1:')).toBeInTheDocument();
  });
  it('kept, and another program asks for its own: Sign in for that one, and the kept login can still be changed or forgotten', async () => {
    await signInToComputer(PLACE, { user: 'ada', password: 'navy' }, { remember: true, project: false });
    onFetch(() => ({ status: 401, body: {}, headers: { 'x-hoody-error-code': 'AUTH_REQUIRED' } }));
    await api(defineRoute({ method: 'GET', path: '/api/v1/files/list', scope: 'kit', kit: 'files', index: 1 }), {}).catch(() => null);
    expect(loginWanted('c1')?.program).toBe('files-1');
    draw();
    for (const name of ['Sign in', 'Change', 'Forget']) expect(screen.getByRole('button', { name })).toBeInTheDocument();
  });
  it('given: the user name, Change with that name in the form, and Forget, after which the computer asks again', async () => {
    await read();
    expect(await signInToComputer(PLACE, { user: 'ada', password: 'navy' }, { remember: true, project: false })).toBe('ok');
    draw();
    expect(screen.getByText('ada, remembered')).toBeInTheDocument();
    expect(document.body.textContent).not.toContain('navy');
    await press('Change');
    expect(screen.getByText('form for c1: ada')).toBeInTheDocument();
    await press('Forget');
    expect(loginShown(TARGET)).toBeNull();
    expect(screen.queryByText('ada, remembered')).toBeNull();
    await act(async () => { expect(await read()).toMatchObject({ code: 'COMPUTER_LOGIN' }); });
    expect(loginWanted('c1')).not.toBeNull();
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeInTheDocument();
  });
  it('kept for the project, for this page only: both are said', async () => {
    await read();
    await signInToComputer(PLACE, { user: 'ada', password: 'navy' }, { remember: false, project: true });
    draw();
    expect(screen.getByText('ada, for the whole project until you close the Hub')).toBeInTheDocument();
  });
});
