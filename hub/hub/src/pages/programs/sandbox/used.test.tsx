// A ready-made limit answers where it is pressed (at 390 px too): its card is marked while the form holds what it sets, and
// the folded row below says the new value. Several can hold at once; one taken away leaves the others.
import { beforeEach, describe, expect, it } from 'vitest';
import { bootFixtureCore, queryClient } from '@core';
import { resetChanges } from '@core/changes';
import { render, screen, userEvent, within } from '@app/testing';
import { makeT } from '@kit';
// eslint-disable-next-line no-restricted-imports -- a test harness (fixture core render, query provider), not page code
import { QueryClientProvider } from '@tanstack/react-query';
import type { Row as ProgramRow } from '../logic';
import { sandboxRulesFor, type SandboxWorld } from './fixtures';
import { limitField, openRow } from './limitField.testkit';
import { statusSamples } from './samples';
import { SandboxPanel, resetSandboxNotesForTests } from './SandboxPanel';
import strings from './strings.en.json';

const t = makeT(strings);
const rowOf = (): ProgramRow => ({ key: 'prog:7', id: '7', scope: 'yours', name: 'web', kit: null, state: 'running', exitCode: null, enabled: true, lazy: false, boot: true, policy: null, up: 60, port: 8000, range: null, parts: [], partsUp: 0, stop: null, ends: null, known: true, attention: false, bucket: 0, can: {} as ProgramRow['can'] });
const panel = (w: SandboxWorld) => {
  bootFixtureCore({ rules: sandboxRulesFor(w) });
  queryClient.clear();
  return render(
    <QueryClientProvider client={queryClient}>
      <SandboxPanel row={rowOf()} />
    </QueryClientProvider>,
  );
};
const open = async () => {
  panel({ status: { '7': statusSamples.none }, sent: [] });
  await userEvent.click(await screen.findByRole('button', { name: t('sb.add') }));
  return screen.findByRole('dialog');
};
const card = (d: HTMLElement, preset: 'limits' | 'readOnly') => within(d).getByRole('checkbox', { name: new RegExp(`^${t(`sb.card.${preset}`)}`) });
const line = (d: HTMLElement, row: 'files' | 'network' | 'resources') => within(d).getByRole('button', { name: new RegExp(`^${t(`sb.ed.${row}`)} `) });

beforeEach(() => {
  resetChanges();
  resetSandboxNotesForTests();
});

describe('a ready-made limit answers where it was pressed', () => {
  it('marks its card and says the new value on the folded row; two hold at once, one taken away leaves the other', async () => {
    const d = await open();
    for (const row of ['files', 'network', 'resources'] as const) {
      expect(line(d, row)).toHaveAttribute('aria-expanded', 'false');
      expect(line(d, row)).toHaveTextContent(t('sb.ed.noLimit'));
    }
    await userEvent.click(card(d, 'limits'));
    await userEvent.click(card(d, 'readOnly'));
    expect(card(d, 'limits')).toBeChecked();
    expect(card(d, 'readOnly')).toBeChecked();
    expect(line(d, 'resources')).toHaveTextContent(t('sb.w.memory', { v: '512 MB' }));
    expect(line(d, 'files')).toHaveTextContent(t('sb.w.roAll'));
    await userEvent.click(card(d, 'readOnly'));
    expect(card(d, 'readOnly')).not.toBeChecked();
    expect(line(d, 'files')).toHaveTextContent(t('sb.ed.noLimit'));
    expect(card(d, 'limits')).toBeChecked();
  });

  it('follows the fields: the card is marked by what the form holds, not by the press', async () => {
    const d = await open();
    await userEvent.click(card(d, 'limits'));
    // Any limit left keeps the card marked: without the mark it would say that nothing is limited.
    await userEvent.clear(await limitField(d));
    expect(card(d, 'limits')).toBeChecked();
    await userEvent.clear(await limitField(d, 'maxPids'));
    await userEvent.click(within(d).getByRole('checkbox', { name: t('sb.ed.privateTmp') }));
    expect(card(d, 'limits')).not.toBeChecked();
    await openRow(d, 'files');
    await userEvent.click(within(d).getByRole('checkbox', { name: t('sb.ed.readOnlyRoot') }));
    expect(card(d, 'readOnly')).toBeChecked();
  });
});
