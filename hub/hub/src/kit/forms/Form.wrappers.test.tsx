import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type ReactElement, useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { boot } from '@core/test/env';
import { ColorPicker } from './ColorPicker';
import { DateField } from './DateField';
import { DateTimeField } from './DateTimeField';
import { Form } from './more';

// A date, a time and a hex code are typed inside the window of their field. What does not read is refused there, with the field's OWN
// format hint ("Use a date such as ..."): it never reaches the page, so a Save can only ever send the last whole value. The PAGE's
// errorMessage (an old refusal still showing) does not block the next Save.
beforeEach(() => boot());

interface Wrapper {
  name: string;
  /** The field with the page's error (or none); every value it gives the page goes to `given`. */
  field: (page: string | undefined, given: (v: unknown) => void) => ReactElement;
  /** The field's own button, and the box in its window. */
  opens: RegExp;
  box: string;
  /** Text the field's own check refuses. */
  bad: string;
  hint: string;
  /** What the field says before and after. */
  shows: string;
}

interface HostProps { page: string | undefined; given: (v: unknown) => void }

function DateFieldHost({ page, given }: HostProps) {
  const [v, setV] = useState('2026-10-23');
  return <DateField label="Ends on" value={v} onChange={(x) => { given(x); setV(x); }} errorMessage={page} />;
}
function DateTimeHost({ page, given }: HostProps) {
  const [v, setV] = useState<number | null>(new Date(2026, 9, 23, 9, 30).getTime());
  return <DateTimeField label="Around a time" value={v} onChange={(x) => { given(x); setV(x); }} errorMessage={page} />;
}
function ColorHost({ page, given }: HostProps) {
  const [v, setV] = useState('#123456');
  return <ColorPicker label="Colour" value={v} onChange={(x) => { given(x); setV(x); }} errorMessage={page} />;
}

const WRAPPERS: Wrapper[] = [
  {
    name: 'DateField',
    field: (page, given) => <DateFieldHost page={page} given={given} />,
    opens: /Ends on/, box: 'Date', bad: '2026-13-45', hint: 'Use a date such as 2026-10-23.', shows: 'Oct 23, 2026',
  },
  {
    name: 'DateTimeField',
    field: (page, given) => <DateTimeHost page={page} given={given} />,
    opens: /Around a time/, box: 'Time', bad: '99:99', hint: 'Use a 24-hour time such as 09:30.', shows: '09:30',
  },
  {
    name: 'ColorPicker',
    field: (page, given) => <ColorHost page={page} given={given} />,
    opens: /Any color/, box: 'Hex code', bad: '#12345', hint: 'Use a hex code such as #4ECDC4 or #4CC.', shows: '#123456',
  },
];

function Page({ w, page, onSubmit, given = () => undefined }: { w: Wrapper; page?: string; onSubmit: () => void; given?: (v: unknown) => void }) {
  return (
    <Form onSubmit={onSubmit}>
      {w.field(page, given)}
      <button type="submit">Save</button>
    </Form>
  );
}

describe('a wrapper refuses in its own window what does not read', () => {
  for (const w of WRAPPERS) {
    it(`${w.name}: an unfinished value shows its hint, and neither the page nor the form gets it, also when the window is left`, async () => {
      const onSubmit = vi.fn();
      const given = vi.fn();
      const user = userEvent.setup();
      render(<Page w={w} onSubmit={onSubmit} given={given} />);
      await user.click(screen.getByRole('button', { name: w.opens }));
      const box = await screen.findByRole('textbox', { name: w.box });
      await user.clear(box);
      await user.type(box, `${w.bad}{Enter}`);
      if (!screen.queryByText(w.hint)) await user.tab(); // a time beside a day says it once it is left
      expect(await screen.findByText(w.hint)).toBeInTheDocument();
      expect(screen.getByRole('dialog')).toBeInTheDocument();
      expect(box).toBeInvalid();
      await user.click(document.body);
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
      expect(given).not.toHaveBeenCalled();
      expect(onSubmit).not.toHaveBeenCalled();
      expect(screen.getByRole('button', { name: w.opens })).toHaveTextContent(w.shows);
    });
  }
});

describe('a wrapper whose PAGE error is still showing does not block the next Save', () => {
  for (const w of WRAPPERS) {
    it(`${w.name}: a right value saves although the page error is still on screen`, async () => {
      const onSubmit = vi.fn();
      render(<Page w={w} page="The server said no" onSubmit={onSubmit} />);
      expect(screen.getByText('The server said no')).toBeInTheDocument();
      await userEvent.click(screen.getByRole('button', { name: 'Save' }));
      expect(onSubmit).toHaveBeenCalledTimes(1);
    });
  }
});
