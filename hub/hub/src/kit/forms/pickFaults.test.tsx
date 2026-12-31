// What the first run of the old form tests found wrong in the new parts: long lists held back, a typed day lost, a nameless group.
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type ComponentProps, useState } from 'react';
import { beforeEach, describe, expect, it } from 'vitest';
import { boot } from '@core/test/env';
import { ModelPick } from '../pick/ModelPick';
import { ColorPicker } from './ColorPicker';
import { DateField } from './DateField';
import { DateTimeField } from './DateTimeField';
import { Form, type Option, Select } from './more';
import { TimeField } from './TimeField';

beforeEach(() => {
  boot();
});

const many = (n: number): Option[] => Array.from({ length: n }, (_, i) => ({ value: `C${i}`, label: `Country ${String(i).padStart(3, '0')}` }));

function List({ n, maxRows, start }: { n: number; maxRows?: number; start?: string }) {
  const [v, setV] = useState<string | undefined>(start);
  return <Select label="Land" options={many(n)} value={v} onChange={setV} maxRows={maxRows} />;
}
function Day({ seen }: { seen: string[] }) {
  const [v, setV] = useState('2026-10-23');
  return <><DateField label="Ends on" value={v} onChange={(x) => { seen.push(x); setV(x); }} /><button type="button">Elsewhere</button></>;
}
function Clock({ seen }: { seen: string[] }) {
  const [v, setV] = useState('09:00');
  return <TimeField label="At" value={v} onChange={(x) => { seen.push(x); setV(x); }} />;
}

describe('long lists', () => {
  it('draws every row where the field asks for it', async () => {
    const user = userEvent.setup();
    render(<List n={249} maxRows={249} />);
    await user.click(screen.getByRole('button', { name: /Land/ }));
    const list = await screen.findByRole('listbox');
    expect(within(list).getAllByRole('option')).toHaveLength(249);
    await user.click(within(list).getByRole('option', { name: /Country 248/ }));
    expect(screen.getByRole('button', { name: /Land/ })).toHaveTextContent('Country 248');
  });

  it('shows the chosen row though it stands past the cut', async () => {
    const user = userEvent.setup();
    render(<List n={249} start="C240" />);
    await user.click(screen.getByRole('button', { name: /Land/ }));
    const list = await screen.findByRole('listbox');
    expect(within(list).getAllByRole('option')).toHaveLength(201);
    expect(within(list).getByRole('option', { name: /Country 240/ })).toHaveAttribute('aria-selected', 'true');
  });

  it('is no group without a name', async () => {
    const user = userEvent.setup();
    render(<List n={5} />);
    await user.click(screen.getByRole('button', { name: /Land/ }));
    await screen.findByRole('listbox');
    expect(screen.queryAllByRole('group')).toHaveLength(0);
  });
});

describe('a typed day or time', () => {
  it('counts when the box is left', async () => {
    const user = userEvent.setup(), seen: string[] = [];
    render(<Day seen={seen} />);
    await user.click(screen.getByRole('button', { name: /Ends on/ }));
    const box = await screen.findByRole('textbox');
    await user.clear(box);
    await user.type(box, '2026-3-5');
    await user.tab();
    expect(seen).toEqual(['2026-03-05']);
  });

  it('is dropped with Escape', async () => {
    const user = userEvent.setup(), seen: string[] = [];
    render(<Day seen={seen} />);
    await user.click(screen.getByRole('button', { name: /Ends on/ }));
    const box = await screen.findByRole('textbox');
    await user.clear(box);
    await user.type(box, '2026-3-5');
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(seen).toEqual([]);
  });

  it('counts for a time too', async () => {
    const user = userEvent.setup(), seen: string[] = [];
    render(<Clock seen={seen} />);
    await user.click(screen.getByRole('button', { name: /At/ }));
    const box = await screen.findByRole('textbox');
    await user.clear(box);
    await user.type(box, '10:30');
    await user.tab();
    expect(seen).toEqual(['10:30']);
  });

  it('replaces the time that stands, though the box already had the focus when it was pressed', async () => {
    const user = userEvent.setup(), seen: string[] = [];
    render(<Clock seen={seen} />);
    await user.click(screen.getByRole('button', { name: /At/ }));
    const box = await screen.findByRole<HTMLInputElement>('textbox');
    box.focus();
    await user.click(box);
    await user.keyboard('0930{Enter}');
    expect(seen).toEqual(['09:30']);
  });
});

describe('a day with a time', () => {
  const at = (h: number, m: number, sec = 0) => new Date(2026, 9, 23, h, m, sec).getTime();
  const start = async (value: number) => {
    const user = userEvent.setup(), seen: Array<number | null> = [];
    const Both = () => {
      const [v, setV] = useState<number | null>(value);
      return <DateTimeField label="Around" value={v} onChange={(x) => { seen.push(x); setV(x); }} />;
    };
    render(<Both />);
    await user.click(screen.getByRole('button', { name: /Around/ }));
    return { user, seen, box: await screen.findByRole('textbox', { name: 'Time' }) };
  };
  const gone = () => waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

  it('counts once when the window is left by a press elsewhere', async () => {
    const { user, seen, box } = await start(at(9, 5));
    await user.clear(box);
    await user.type(box, '14:30');
    await user.click(document.body);
    await gone();
    expect(seen).toEqual([at(14, 30)]);
  });

  it('is dropped with Escape', async () => {
    const { user, seen, box } = await start(at(9, 5));
    await user.clear(box);
    await user.type(box, '14:30{Escape}');
    await gone();
    expect(seen).toEqual([]);
  });

  it('counts once with Enter', async () => {
    const { user, seen, box } = await start(at(9, 5));
    await user.clear(box);
    await user.type(box, '14:30{Enter}');
    await gone();
    expect(seen).toEqual([at(14, 30)]);
  });

  it.each(['0930', '09:30'])('typed as %s into the filled box replaces the time: the press that enters it selects all', async (typed) => {
    const { user, seen, box } = await start(at(9, 0));
    await user.click(box);
    await user.keyboard(`${typed}{Enter}`);
    await gone();
    expect(seen).toEqual([at(9, 30)]);
  });

  it('a second press into the box sets the cursor and selects nothing', async () => {
    const { user, box } = await start(at(9, 0));
    const input = box as HTMLInputElement;
    await user.click(input);
    expect([input.selectionStart, input.selectionEnd]).toEqual([0, 5]);
    await user.click(input);
    expect(input.selectionStart).toBe(input.selectionEnd);
  });

  it('is untouched by only looking, its seconds too', async () => {
    const { user, seen } = await start(at(9, 5, 42));
    await user.click(document.body);
    await gone();
    expect(seen).toEqual([]);
  });

  it('that does not read is not passed on', async () => {
    const { user, seen, box } = await start(at(9, 5));
    await user.clear(box);
    await user.type(box, '99');
    await user.click(document.body);
    await gone();
    expect(seen).toEqual([]);
  });
});

describe('a typed color', () => {
  const start = async (accepts?: (text: string) => boolean) => {
    const user = userEvent.setup(), seen: string[] = [];
    const Color = () => {
      const [v, setV] = useState('#4ECDC4');
      return <ColorPicker label="Ink" value={v} onChange={(x) => { seen.push(x); setV(x); }} {...(accepts ? { accepts } : {})} />;
    };
    render(<Color />);
    await user.click(screen.getByRole('button', { name: /Any color/ }));
    const box = await screen.findByRole('textbox');
    await user.clear(box);
    return { user, seen, box };
  };

  it('counts when the box is left, three digits too', async () => {
    const { user, seen, box } = await start();
    await user.type(box, '#123');
    await user.tab();
    expect(seen).toEqual(['#112233']);
  });

  it('counts as a word where the page takes it', async () => {
    const { user, seen, box } = await start((x) => x === 'black');
    await user.type(box, 'black');
    await user.tab();
    expect(seen).toEqual(['black']);
  });

  it('is not passed on where it is no color, and Enter says so', async () => {
    const { user, seen, box } = await start();
    await user.type(box, 'zz{Enter}');
    expect(screen.getByRole('alert')).toBeInTheDocument();
    await user.tab();
    expect(seen).toEqual([]);
  });
});

// The provider's mark stands beside the name, so the name leaves the provider out (ModelPick shortModelName).
it('the small model field says the thinking level beside the model, "Default" too, and none for a model passed without levels', () => {
  const models = (levels?: string[]) => [{ spec: 'anthropic/claude-opus-5-6', label: 'Claude Opus 5.6', providerId: 'anthropic', providerLabel: 'Claude', source: 'agent', ready: 'ready', ...(levels ? { levels } : {}) }] as unknown as ComponentProps<typeof ModelPick>['models'];
  const field = (level: '' | 'high', levels: string[] | undefined = ['low', 'high']) => <ModelPick size="toolbar" label="Model" models={models(levels)} value="anthropic/claude-opus-5-6" level={level} onChange={() => undefined} />;
  const { rerender } = render(field('high'));
  expect(screen.getByRole('button', { name: /Model/ })).toHaveTextContent(/^Opus 5\.6\s*High\b/);
  rerender(field(''));
  expect(screen.getByRole('button', { name: /Model/ })).toHaveTextContent(/^Opus 5\.6\s*Default\b/);
  rerender(field('high', []));
  expect(screen.getByRole('button', { name: /Model/ })).toHaveTextContent(/^Opus 5\.6/);
  expect(screen.getByRole('button', { name: /Model/ })).not.toHaveTextContent('High');
  rerender(<ModelPick size="toolbar" label="Model" models={models()} value="anthropic/claude-opus-5-6" level="high" onChange={() => undefined} />);
  expect(screen.getByRole('button', { name: /Model/ })).not.toHaveTextContent('High');
});

it('a font is drawn in itself, in the list and in the closed field, and other rows stay as they are', async () => {
  const user = userEvent.setup();
  render(<Select label="Font" value="fira" onChange={() => undefined} options={[{ value: 'usual', label: 'Usual' }, { value: 'fira', label: 'Fira Code', sample: { fontFamily: 'Fira Code, monospace' } }]} />);
  const field = screen.getByRole('button', { name: /Font/ });
  expect(within(field).getByText('Fira Code').style.fontFamily).toMatch(/Fira Code/);
  await user.click(field);
  const list = await screen.findByRole('listbox');
  expect(within(within(list).getByRole('option', { name: /Fira Code/ })).getByText('Fira Code').style.fontFamily).toMatch(/Fira Code/);
  expect(within(within(list).getByRole('option', { name: /Usual/ })).getByText('Usual').style.fontFamily).toBe('');
});

it('a locked form locks the new fields', () => {
  render(<Form locked onSubmit={() => undefined}><Day seen={[]} /><Clock seen={[]} /><List n={3} /></Form>);
  for (const name of [/Ends on/, /At$/, /Land/]) expect(screen.getByRole('button', { name })).toBeDisabled();
});
