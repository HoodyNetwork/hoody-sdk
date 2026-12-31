// Vitest: every step of Add a tile draws, and says where one is by the step's own name. The head leaves steps out of the way it
// shows, so nothing may count along it by place: the list of a step once took its name that way, and Agent, the extensions and
// the notebooks broke the window. NAMES has every step (its type asks for each), so a new one cannot be forgotten here.
import { bootFixtureCore, CoreQueryProvider } from '@core';
import { act, cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BoardComputer } from '../computers';
import '../../notes/fixtures';
import strings from '../strings.en.json';
import { Picker, type PickerStep } from './Picker';

vi.mock('../../apps/links', async (orig) => ({ ...(await orig<object>()), loadLauncher: () => new Promise<never>(() => {}) }));

const S = strings as Record<string, string>;
const NAMES: Record<PickerStep, string> = {
  computer: S['picker.computer']!,
  program: 'atlas',
  session: S['picker.session']!,
  name: S['picker.byNumber']!,
  browser: S['picker.browserStep']!,
  link: S['picker.web']!,
  ssh: S['picker.ssh']!,
  notes: S['program.notes']!,
  notebook: S['picker.notebook']!,
  page: S['picker.pageStep']!,
  notesLink: S['picker.notes.link']!,
  notesNew: S['picker.notes.new']!,
  app: S['picker.app']!,
  extension: S['picker.extensionStep']!,
  extensionId: S['picker.extensionIdLabel']!,
  vm: S['picker.vm']!,
  conv: S['program.agent']!,
};
/** These start from the list of computers, or are it. */
const FROM_ALL: readonly PickerStep[] = ['computer', 'link', 'ssh'];
const programOf = (step: PickerStep) => (['notes', 'notebook', 'page', 'notesLink', 'notesNew'].includes(step) ? 'notes' as const : step === 'browser' ? 'browser' as const : 'terminal' as const);
const atlas = { id: 'c1', name: 'atlas', project_id: 'p1', server_name: 'n12', status: 'running' } as BoardComputer;

beforeEach(() => { bootFixtureCore({ rules: [] }); });
afterEach(() => { cleanup(); });

describe('Add a tile: each step by its name', () => {
  it.each(Object.keys(NAMES) as PickerStep[])('%s', async (step) => {
    render(
      <CoreQueryProvider>
        <Picker computers={[atlas]} failed={false} onRetry={() => {}} recents={[]} known={[]} onBoard={[]} realmName="Personal" onComputers={null} onPick={() => {}} start={step === 'computer' ? { step } : { step, computer: 'c1', program: programOf(step) }} />
      </CoreQueryProvider>,
    );
    await act(async () => { await new Promise((done) => setTimeout(done, 50)); });
    const here = document.querySelectorAll('[aria-current="step"]');
    expect(here).toHaveLength(1);
    expect(here[0]).toHaveTextContent(new RegExp(`^${NAMES[step].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`));
    // The list of a step has the step's own name.
    for (const list of screen.queryAllByRole('listbox')) expect(list).toHaveAccessibleName(NAMES[step]);
    // Past a computer's own step the way begins at that computer, not at all of them.
    if (step !== 'program' && !FROM_ALL.includes(step)) expect(within(screen.getByRole('navigation', { name: S['picker.title'] })).getAllByRole('button')[0]).toHaveTextContent(/^atlas/);
  });
});
