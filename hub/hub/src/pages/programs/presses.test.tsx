// Vitest: a press is never answered with silence. Start says "Starting", then the new state; a program just added is "being
// added" until the list has it, never "no longer on the computer"; a name with a version is looked for as a Docker image.
import { beforeEach, describe, expect, it } from 'vitest';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { resetFixtureServer } from './fixtures';
import page from './page';
import { opsStore } from './parts/ops';
import { usePart } from './sandbox/data';
import { noteAdded, LATE_MS } from './run/soon';
import { waysOf } from './run/ways';
import { renderHook } from '@testing-library/react';
import strings from './strings.en.json';

const SLOW = { timeout: 10000 };
const row = async (name: string) => (await screen.findByRole('row', { name: new RegExp(`^${name}\\b`) }, SLOW));

describe('Programs: every press says what came of it', () => {
  beforeEach(() => {
    opsStore.reset();
    resetFixtureServer();
  });

  it('Start on a program that does not work: Starting, then Running', async () => {
    await renderPage(page, { state: 'many' });
    const worker = await row('worker');
    expect(worker).toHaveTextContent(strings['state.fatal']);
    await userEvent.click(within(worker).getByRole('button', { name: 'Start worker' }));
    await waitFor(async () => expect(await row('worker')).toHaveTextContent(strings['state.starting']), SLOW);
    await waitFor(async () => expect(await row('worker')).toHaveTextContent(strings['state.running']), SLOW);
  }, 30000);

  it('a program just added is being added until the list has it; one nobody added is no longer there', async () => {
    await renderPage(page, { state: 'many', path: '/programs?sel=prog%3A999' });
    expect(await screen.findByText(strings['detail.notFound'], undefined, SLOW)).toBeInTheDocument();
    const part = renderHook(() => usePart()).result.current;
    act(() => noteAdded(part, 'prog:998'));
    await renderPage(page, { state: 'many', path: '/programs?sel=prog%3A998' });
    expect(await screen.findByText(strings['detail.adding'], undefined, SLOW)).toBeInTheDocument();
    expect(LATE_MS).toBeGreaterThan(5000);
  }, 30000);

  it('a name with a version is an image first, by its form alone', () => {
    expect(waysOf('redis:7').ways).toEqual([{ kind: 'image', q: 'redis:7' }, { kind: 'find', q: 'redis' }]);
    expect(waysOf('ghcr.io/acme/api:1.2').ways[0]).toEqual({ kind: 'image', q: 'ghcr.io/acme/api:1.2' });
    expect(waysOf('redis').ways[0]).toEqual({ kind: 'find', q: 'redis' });
    expect(waysOf('npm run dev').ways[0]).toEqual({ kind: 'command', command: 'npm run dev' });
    // A whole docker run line is an image with its options, not a command to keep.
    expect(waysOf('docker run -p 80:80 nginx:1').ways[0]).toEqual({ kind: 'image', q: 'nginx:1', line: 'docker run -p 80:80 nginx:1' });
  });
});
