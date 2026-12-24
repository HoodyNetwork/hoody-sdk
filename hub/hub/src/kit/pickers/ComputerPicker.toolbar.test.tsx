// The trigger in a toolbar (Logs, Files): the realm is not drawn while the top bar names that very realm. Its tooltip,
// its spoken name and the list it opens always say it, and a computer of another realm keeps it in sight.
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ShellDataProvider, type ShellData } from '../../shell/context';
import { ComputerPicker, type ComputerChoice } from './ComputerPicker';

const HOME = { name: 'Personal', color: 'teal' } as const;
const WORK = { name: 'Work', color: 'purple' } as const;
const ROWS: ComputerChoice[] = [
  { id: 'a', name: 'atlas', realm: HOME, running: true, state: 'Running' },
  { id: 'b', name: 'borealis', realm: WORK, running: true, state: 'Running' },
  { id: 'c', name: 'cedar', realm: { name: 'Personal', color: 'purple' }, running: true, state: 'Running' },
];
let width = 1440;
beforeEach(() => {
  width = 1440;
  vi.stubGlobal('matchMedia', (q: string) => {
    const least = /width >= (\d+)px/.exec(q);
    return { matches: least !== null && width >= Number(least[1]), media: q, addEventListener() {}, removeEventListener() {} };
  });
});
afterEach(() => vi.unstubAllGlobals());

function draw(value: string, o: { realmId?: string; size?: 'md' | 'toolbar' } = {}) {
  const shell = { realms: [{ id: 'r1', ...HOME }, { id: 'r2', ...WORK }], realmId: o.realmId ?? 'r1', computers: [], computerId: undefined } as unknown as ShellData;
  render(
    <ShellDataProvider value={shell}>
      <ComputerPicker label="Computer" size={o.size ?? 'toolbar'} computers={ROWS} value={value} onChange={() => {}} />
    </ShellDataProvider>,
  );
  const button = screen.getByRole('button', { name: / Computer$/ });
  return { button, chip: () => button.querySelector('[class*="realmName"]') };
}

it('the realm the top bar names: not drawn, in the tooltip, in the spoken name and in the list', async () => {
  const { button, chip } = draw('a');
  expect(chip()).toBeNull();
  expect(button).not.toHaveAttribute('data-tail');
  expect(button.querySelector('[title]')).toHaveAttribute('title', 'atlas · Personal');
  // On an Arabic page too a long name is cut at its end: it keeps its own direction.
  expect(screen.getByText('atlas')).toHaveAttribute('dir', 'auto');
  expect(button).toHaveAccessibleName('atlas Personal Running Computer');
  await userEvent.click(button);
  expect((await screen.findByRole('dialog')).textContent).toContain('Personal');
});

it.each([
  ['a computer of another realm', 'b', {}, 'Work'],
  ['a realm of the same name with another colour', 'c', {}, 'Personal'],
  ['All realms at the top', 'a', { realmId: 'all' }, 'Personal'],
  ['a form field, not a toolbar', 'a', { size: 'md' as const }, 'Personal'],
])('%s: the realm stays drawn', (_, value, o, realm) => {
  const { button, chip } = draw(value, o);
  expect(chip()).toHaveTextContent(realm);
  // A bar gives the button more room then (ComputerPicker.module.css .givesWay).
  expect(button).toHaveAttribute('data-tail');
  expect(button.getAttribute('aria-labelledby')).toBeTruthy();
});

it('givesWay marks the button for a bar that wraps; without it the button keeps its plain width', () => {
  render(<ComputerPicker label="Gives" size="toolbar" givesWay computers={ROWS} value="a" onChange={() => {}} />);
  render(<ComputerPicker label="Keeps" size="toolbar" computers={ROWS} value="a" onChange={() => {}} />);
  expect(screen.getByRole('button', { name: / Gives$/ }).className).toContain('givesWay');
  expect(screen.getByRole('button', { name: / Keeps$/ }).className).not.toContain('givesWay');
});

it('a narrow window, where the top bar may not name the realm: it stays drawn', () => {
  width = 900;
  expect(draw('a').chip()).toHaveTextContent('Personal');
});
