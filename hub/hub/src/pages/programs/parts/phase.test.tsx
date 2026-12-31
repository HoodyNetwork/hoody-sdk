// Vitest: what a started Docker image is said to do while its container doesn't run yet: from its log and from Docker, on the
// list and opened.
import { beforeEach, describe, expect, it } from 'vitest';
import { resetChanges } from '@core/changes';
import { renderPage, screen, waitFor, within } from '@app/testing';
import { DOWNLOADING, errorLogs, logReads, resetFixtureServer } from '../fixtures';
import page from '../page';
import { keptOf, readKept, RETRY_LINE, START_LINE, EMPTY_DOCKER } from '../runwin/docker/docker.pure';
import { dockerWorld } from '../runwin/docker/fixtures';
import strings from '../strings.en.json';
import { phaseOf, refusalOf } from './phase';

const SLOW = { timeout: 15000 };
const START = 'Docker starts postgres.\n';
const PULLED = `${DOWNLOADING}Status: Downloaded newer image for postgres:17\n`;
const WAITS = strings['why.waits.image'];
const UNSURE = strings['why.waits.unsure'];
/** The list's card and the opened program both say it. */
const says = (text: string) => screen.findAllByText(text, undefined, { timeout: 30000 });

describe('what the log says of the newest start', () => {
  it.each<[string, string, ReturnType<typeof phaseOf>]>([
    ['nothing', '', null],
    ['another program', 'listening on 3000\nUnable to find image \'x\' locally\n', null],
    ['only the start', START, 'silent'],
    ['a download', DOWNLOADING, 'downloading'],
    ['a download that is done', PULLED, 'silent'],
    ['a download that is done, and the program writes', `${PULLED}LOG: ready\n`, 'wrote'],
    ['a download that is done, and Docker refuses the start', `${PULLED}docker: Error response from daemon: port is already allocated\n`, 'starting'],
    ['a download that is always asked for', `${START}17: Pulling from library/postgres\n`, 'downloading'],
    ['a program that writes', `${START}LOG: ready to accept connections\n`, 'wrote'],
    ['a program that quotes Docker', `${START}hello\nUnable to find image 'x' locally\n`, 'wrote'],
    ['a failed download', `${DOWNLOADING}docker: Error response from daemon: no space left on device\n`, 'starting'],
    ['a start that waits', `${START}docker: Error response from daemon: x\n${RETRY_LINE}\n`, 'starting'],
    ['the start after the wait', `${START}docker: x\n${RETRY_LINE}\n${START}`, 'silent'],
    ['an old download, stopped, then an image that is here', `${DOWNLOADING}${START}LOG: ready\n`, 'wrote'],
  ])('%s', (_name, log, says) => {
    expect(phaseOf(log)).toBe(says);
  });

  it('gives Docker’s reason for the last refused start, while its next try is announced', () => {
    expect(refusalOf(`${START}docker: a\n${RETRY_LINE}\n${START}docker: Error response from daemon: pull access denied for x\n${RETRY_LINE}\n`)).toBe('pull access denied for x');
    expect(refusalOf(`${START}${RETRY_LINE}\n`)).toBe('');
    expect(refusalOf(`${START}docker: x\n`)).toBeUndefined();
    expect(refusalOf(`${START}docker: ${'y'.repeat(300)}\n${RETRY_LINE}\n`)).toHaveLength(201);
  });

  it('never gives an older start’s reason, a line of the program itself, or what signs a link', () => {
    expect(refusalOf(`${START}docker: port is already allocated\n${RETRY_LINE}\n${START}LOG: ready\n${RETRY_LINE}\n`)).toBe('');
    expect(refusalOf(`${START}LOG: ready\ndocker: login token=FAKE\n${RETRY_LINE}\n`)).toBe('');
    expect(refusalOf(`${PULLED}LOG: ready\ndocker: login token=FAKE\n${RETRY_LINE}\n`)).toBe('');
    expect(refusalOf(`${DOWNLOADING}docker: failed: Get "https://cdn.example/blob?sig=FAKE&x=1": EOF\n${RETRY_LINE}\n`)).toBe('failed: Get "https://cdn.example/blob": EOF');
  });

  it('Edit keeps what was typed into the free field', () => {
    const extra = '-i --stop-timeout 30 -v ./data:/data -e A=b --env FROM_HERE';
    const line = keptOf({ ...EMPTY_DOCKER, image: 'postgres:17', name: 'db', ports: [], folders: [], extra }, ['TZ']);
    const back = readKept(line, ['TZ']);
    expect(back?.env).toEqual(['TZ']);
    expect(back?.form.folders).toEqual([]);
    expect(back?.form.stop).toBe('');
    for (const part of ['-i', '--stop-timeout 30', '-v ./data:/data', '-e A=b', '--env FROM_HERE']) expect(back?.form.extra).toContain(part);
  });

  it('is written by the kept line, and Edit still reads that line', () => {
    const line = keptOf({ ...EMPTY_DOCKER, image: 'postgres:17', name: 'my.db-1', ports: [], folders: [] }, []);
    expect(line).toContain('echo "Docker starts $0." >&2; docker rm ');
    expect(line).toContain('--label hoody.program=$0 ');
    expect(line).toContain(`echo "${RETRY_LINE}" >&2`);
    expect(START_LINE.exec('Docker starts my.db-1.')?.[1]).toBe('my.db-1');
    expect(readKept(line)?.form.name).toBe('my.db-1');
  });
});

describe('on the page', () => {
  beforeEach(() => {
    resetFixtureServer();
    resetChanges();
  });
  const pane = async (name = 'postgres') => {
    const p = await screen.findByRole('region', { name: 'Details' }, SLOW);
    await within(p).findAllByText(name, undefined, SLOW);
    // Its head says its state; further down the computer's own stands too.
    return p.querySelector('header') as HTMLElement;
  };
  const openPostgres = async () => {
    await renderPage(page, { path: '/programs?sel=prog%3A50', state: 'docker-downloading' });
    return pane();
  };

  it('says Downloading while the image downloads, then Running, by itself', async () => {
    const p = await openPostgres();
    expect(await within(p).findByText('Downloading', undefined, SLOW)).toBeInTheDocument();
    expect(within(p).queryByText('Running')).toBeNull();
    errorLogs.set('50', PULLED);
    expect(await within(p).findByText('Running', undefined, SLOW)).toBeInTheDocument();
    expect(within(p).queryByText('Downloading')).toBeNull();
  }, 60000);

  it('a read of the log that fails changes nothing: it goes on saying Downloading', async () => {
    const p = await openPostgres();
    await within(p).findByText('Downloading', undefined, SLOW);
    const before = logReads.n;
    logReads.fail = true;
    await waitFor(() => expect(logReads.n).toBeGreaterThan(before), SLOW);
    await new Promise((r) => { setTimeout(r, 500); });
    expect(within(p).getByText('Downloading')).toBeInTheDocument();
    logReads.fail = false;
    errorLogs.set('50', PULLED);
    // A log that can't be read is asked for again after half a minute.
    expect(await within(p).findByText('Running', undefined, { timeout: 45000 })).toBeInTheDocument();
  }, 90000);

  it('a quiet download: Starting, and what it waits for, until Docker says that the container runs', async () => {
    errorLogs.set('50', START);
    dockerWorld.runs = false;
    const p = await openPostgres();
    await says(WAITS);
    expect(within(p).getByText('Starting')).toBeInTheDocument();
    // Docker does not answer: nobody knows whether it runs, and the page says so.
    dockerWorld.runs = null;
    await says(UNSURE);
    expect(screen.queryByText(WAITS)).toBeNull();
    expect(within(p).getByText('Starting')).toBeInTheDocument();
    dockerWorld.runs = true;
    expect(await within(p).findByText('Running', undefined, { timeout: 30000 })).toBeInTheDocument();
    expect(screen.queryByText(UNSURE)).toBeNull();
  }, 90000);

  it('a refused start gives Docker’s reason and needs a look; the next try is not Running before it runs', async () => {
    errorLogs.set('50', `${START}docker: Error response from daemon: x\n${RETRY_LINE}\n`);
    const p = await openPostgres();
    expect(await within(p).findByText('Starting', undefined, SLOW)).toBeInTheDocument();
    expect(await screen.findByText('Docker could not start postgres. It tries again every minute. Docker says: x', undefined, SLOW)).toBeInTheDocument();
    dockerWorld.runs = false;
    errorLogs.set('50', `${START}docker: x\n${RETRY_LINE}\n${START}`);
    await says(WAITS);
    expect(within(p).getByText('Starting')).toBeInTheDocument();
    dockerWorld.runs = true;
    expect(await within(p).findByText('Running', undefined, SLOW)).toBeInTheDocument();
  }, 90000);

  it('Only this once: the same, from its own log', async () => {
    errorLogs.set('quick_1760000000_1', DOWNLOADING);
    await renderPage(page, { path: '/programs?sel=temp%3Aquick_1760000000_1' });
    const p = await pane('http-server');
    expect(await within(p).findByText('Downloading', undefined, SLOW)).toBeInTheDocument();
    errorLogs.set('quick_1760000000_1', START);
    dockerWorld.runs = false;
    await says(WAITS);
    dockerWorld.runs = true;
    expect(await within(p).findByText('Running', undefined, SLOW)).toBeInTheDocument();
  }, 60000);

  it('says it on the list too, and Running for every other program', async () => {
    await renderPage(page, { path: '/programs', state: 'docker-downloading' });
    await waitFor(() => expect(document.body.textContent).toContain('Downloading'), SLOW);
    expect(document.body.textContent?.match(/Downloading/g)).toHaveLength(1);
    expect(document.body.textContent).toContain('Running');
  }, 60000);
});
