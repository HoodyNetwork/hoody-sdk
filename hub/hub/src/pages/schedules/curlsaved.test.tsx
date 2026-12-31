// The program that sends scheduled web requests starts by itself on its first use, so on a new computer it stands still:
// nothing is wrong and nothing is said. Its saved schedules are files in its own folder, read without starting it:
// no folder or none saved = the list is whole; saved ones = they do not run now, said with the way to start them.
import { act, renderHook } from '@app/testing';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, reply, type FixtureRequest } from '@core';
import { describe, expect, it, vi } from 'vitest';
import { type Call, type ReadName, loadSchedules } from './live';
import { model } from './logic';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';
import { pickRuns } from './testRuns';

const ok = (v: unknown) => Promise.resolve(v);
const fail = (status: number, code: string | null = null) => Promise.reject({ status, code });
const ver = () => Promise.resolve({ supported: [] });
const JOB = '3f2b8c1e-0a4d-4c55-9e1a-7b6d5a4c3b2a.json';
const file = (name: string) => ({ name, is_dir: false });

function world(saved: () => Promise<unknown>, asked: ReadName[] = []): Call {
  const base: Partial<Record<ReadName, () => Promise<unknown>>> = {
    overview: () => ok({ programs: [{ name: 'hoody-curl', status: 'stopped', states_known: true }, { name: 'hoody-agent', status: 'stopped', states_known: true }] }),
    health: () => ok({}), info: () => ok({ features: ['entries_all'] }), entries: () => ok({ total: 0, entries: [] }), runs: () => ok({ runs: [] }),
    execList: () => ok({ schedules: [] }), curlSaved: saved,
  };
  return (name) => { asked.push(name); return (base[name] ?? (() => fail(500)))(); };
}

describe('a web request program that stands still', () => {
  it('never used (it has no folder): nothing is missing, and the program is not started to find out', async () => {
    const asked: ReadName[] = [];
    const r = await loadSchedules(world(() => fail(404), asked), ver);
    expect(r.curl).toMatchObject({ state: 'stopped', complete: true, items: [] });
    expect(model(r)).toMatchObject({ atLeast: false, empty: true });
    expect(asked).not.toContain('curlList');
  });

  it('used before, nothing saved: nothing is missing either', async () => {
    const r = await loadSchedules(world(() => ok({ entries: [file('.tmp-1'), { name: 'old', is_dir: true }] })), ver);
    expect(r.curl).toMatchObject({ state: 'stopped', complete: true });
  });

  it('saved ones are counted and the list is not whole', async () => {
    const r = await loadSchedules(world(() => ok({ entries: [file(JOB), file(JOB.replace('3f', '4f')), file('note.json')] })), ver);
    expect(r.curl).toMatchObject({ state: 'stopped', complete: false, saved: 2 });
    expect(model(r).atLeast).toBe(true);
  });

  it('a folder that cannot be read says nothing about what is saved', async () => {
    for (const saved of [() => fail(403), () => fail(500), () => fail(404, 'HOST_NOT_FOUND').catch((e: object) => Promise.reject({ ...e, status: 503 })), () => ok({ nothing: true })]) {
      const r = await loadSchedules(world(saved), ver);
      expect(r.curl).toMatchObject({ state: 'stopped', complete: false });
      expect(r.curl.saved).toBeUndefined();
    }
  });

  it('a stale answer ends the load', async () => {
    await expect(loadSchedules(world(() => Promise.reject({ stale: true })), ver)).rejects.toMatchObject({ stale: true });
  });
});

describe('the page', () => {
  it('on a new computer says that there are no schedules yet, and nothing about a source', async () => {
    await renderPage(page, { state: 'curl-unused' });
    expect(await screen.findByText(strings['empty.title2'].replace('{{name}}', 'atlas'))).toBeInTheDocument();
    for (const k of ['st.incomplete', 'n.curlUnlisted', 'line.curl_stopped', 'empty.title'] as const) expect(screen.queryByText(strings[k])).toBeNull();
  });

  it('says that saved web requests do not run, and offers to start them', async () => {
    await renderPage(page, { state: 'curl-saved' });
    expect(await screen.findByText(strings['line.curl_stopped'])).toBeInTheDocument();
    expect(screen.getByRole('button', { name: strings['n.curlStart'] })).toBeInTheDocument();
    // What is missing is known, so the page never says that something could not be read.
    expect(screen.queryByText(strings['st.incomplete'])).toBeNull();
    expect(screen.queryByText(strings['n.curlUnlisted'])).toBeNull();
  });

  it('offers it beside the line, too, when more than one source has one', async () => {
    await renderPage(page, { state: 'partial' });
    await userEvent.click(await screen.findByRole('button', { name: strings['band.why'] }));
    expect(screen.getByText(strings['line.curl_stopped'])).toBeInTheDocument();
    expect(screen.getByRole('button', { name: strings['n.curlStart'] })).toBeInTheDocument();
  });
});

describe('editing a web request', () => {
  it('names the next run the list names until something changes, and says why its name is locked', async () => {
    await renderPage(page, { path: '/schedules?edit=curl%3Ac1' });
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('list', { name: strings['pv.runs'] })).toHaveTextContent('in 5 minutes');
    expect(within(dialog).queryByText(strings['e.checkedOnSave'])).toBeNull();
    expect(within(dialog).getByLabelText(strings['e.name'])).toHaveAccessibleDescription(strings['ed.nameFixed']);
    await pickRuns('weekdays');
    expect(within(dialog).getByText(strings['e.checkedOnSave'])).toBeInTheDocument();
  });
});

describe('Start them', () => {
  it('asks the program for its list (its first request starts it), and shows a refusal', async () => {
    const seen: FixtureRequest[] = [];
    let answer = answers.ok({ items: [] });
    await renderPage(page, { state: 'curl-saved', rules: [reply(routes.curlList, (r) => { seen.push(r); return answer; })] });
    await userEvent.click(await screen.findByRole('button', { name: strings['n.curlStart'] }));
    await waitFor(() => expect(seen).toHaveLength(1));
    expect(seen[0]!.method).toBe('GET');
    answer = { status: 503, body: { error: 'BUSY' } };
    await userEvent.click(await screen.findByRole('button', { name: strings['n.curlStart'] }));
    expect(await screen.findByText(strings['n.curlFailed'])).toBeInTheDocument();
  });
});

describe('the folder is read once while the program stands still', () => {
  it('a poll does not read it again; the program running in between does, and so does a Refresh', async () => {
    vi.resetModules();
    const asked: string[] = [];
    let curl = 'stopped';
    // The page's own 30 s poll, run by hand.
    const every = vi.spyOn(globalThis, 'setInterval');
    vi.doMock('@core', async (orig) => ({
      ...(await orig<Record<string, unknown>>()),
      hostEnv: () => ({ visible: () => true }),
      fixtureModeActive: () => false,
      useCore: () => ({ gen: 1, account: 'u1', realm: 'all' }),
      useCurrentComputer: () => ({ container: { id: 'A' } }),
      capture: () => ({ computer: 'A' }),
      version: async () => ({ supported: [] }),
      api: async (route: unknown) => {
        const { routes: r } = await import('./routes');
        const name = (Object.keys(r) as (keyof typeof r)[]).find((k) => r[k] === route) ?? '?';
        asked.push(name);
        if (name === 'overview') return { programs: [{ name: 'hoody-curl', status: curl, states_known: true }] };
        if (name === 'curlSaved') throw Object.assign(new Error('x'), { status: 404 });
        if (name === 'curlList') return { items: [] };
        return {};
      },
    }));
    const { useSchedules } = await import('./data');
    const { result } = renderHook(() => useSchedules());
    const reads = () => asked.filter((x) => x === 'curlSaved').length;
    await waitFor(() => expect(result.current.data).toBeDefined());
    expect(reads()).toBe(1);
    const tick = every.mock.calls.find(([, ms]) => ms === 30000)![0] as () => void;
    // One poll, until what it read is shown.
    const poll = async () => {
      const before = result.current.data;
      act(() => tick());
      await waitFor(() => expect(result.current.data).not.toBe(before));
    };
    await poll();
    expect(reads()).toBe(1);
    curl = 'running';
    await poll();
    curl = 'stopped';
    await poll();
    expect(reads()).toBe(2);
    await poll();
    expect(reads()).toBe(2);
    // The person asks for it (Refresh, Try again): what was saved elsewhere meanwhile is read too.
    await act(async () => { await result.current.refetch(); });
    expect(reads()).toBe(3);
    every.mockRestore();
    vi.doUnmock('@core');
  });
});
